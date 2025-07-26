import * as tf from '@tensorflow/tfjs';
import * as toxicity from '@tensorflow-models/toxicity';

// Extension loaded

let lastNotified = '';
let lastAnalyzedText = '';
let flaggedSubstrings = new Set();
let flaggedCooldown = {};
const COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

function extractVisibleText() {
  let text = '';
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentNode && getComputedStyle(node.parentNode).visibility !== 'hidden' && getComputedStyle(node.parentNode).display !== 'none') {
      text += node.textContent + ' ';
    }
  }
  return text.trim();
}

// OCR extraction from visible canvas elements using Tesseract.js
async function extractCanvasText() {
  if (!window.Tesseract) return '';
  const canvases = Array.from(document.getElementsByTagName('canvas'));
  let ocrText = '';
  for (const canvas of canvases) {
    try {
      // Only analyze visible canvases
      const style = getComputedStyle(canvas);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const dataUrl = canvas.toDataURL();
      const result = await window.Tesseract.recognize(dataUrl, 'eng');
      if (result && result.data && result.data.text) {
        ocrText += result.data.text + ' ';
      }
    } catch (e) {
      // OCR error - continue silently
    }
  }
  return ocrText.trim();
}

function showBanner(message) {
      const banner = document.createElement('div');
  banner.textContent = message;
      banner.style.position = 'fixed';
      banner.style.top = '0';
      banner.style.left = '0';
      banner.style.width = '100%';
      banner.style.backgroundColor = '#d32f2f';
      banner.style.color = 'white';
      banner.style.fontSize = '18px';
      banner.style.fontWeight = 'bold';
      banner.style.textAlign = 'center';
      banner.style.zIndex = '99999';
      banner.style.padding = '12px 0';
      banner.style.boxShadow = '0 2px 8px rgba(0,0,0,0.2)';
      banner.id = 'playsafeai-banner';
      // Remove any existing banner first
      const oldBanner = document.getElementById('playsafeai-banner');
      if (oldBanner) oldBanner.remove();
      document.body.appendChild(banner);
      setTimeout(() => {
        banner.remove();
      }, 6000);
}

function sendNotification(text) {
      chrome.runtime.sendMessage({
        type: 'TOXICITY_ALERT',
    text
  });
}

async function reportToParentApp(incidentType, detectedText, confidence, source = "web_extension") {
  try {
    const response = await fetch('http://localhost:5001/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: incidentType,
        text: detectedText,
        confidence: confidence,
        source: source,
        timestamp: new Date().toISOString(),
        url: window.location.href,
        window_title: document.title,
        method: 'extension_detection',
        severity: confidence > 0.8 ? 'high' : confidence > 0.5 ? 'medium' : 'low'
      })
    });
    
    if (response.ok) {
      const result = await response.json();
      console.log('✓ Incident reported to parent backend:', result.message);
      return true;
    } else {
      console.error('✗ Failed to report incident:', response.status);
      return false;
    }
  } catch (err) {
    console.error('✗ Failed to report to parent backend:', err);
    return false;
  }
}

function ruleBasedDetect(text) {
  const rules = [
    { label: 'predatory', pattern: /\b(how old are you|where do you live|phone number|address|can we meet|send.*(number|address|location))\b/gi },
    { label: 'sexual', pattern: /\b(sexy|hot|nude|naked|sex|porn|boobs|dick|pussy|cock|kiss|rape|molest|pedo|strip|underwear)\b/gi },
    { label: 'manipulative', pattern: /\b(if you really cared|if you loved me|nobody else would|everyone else thinks|you dont understand)\b/gi },
    { label: 'privacy-fishing', pattern: /\bwhat'?s? your (name|age|address|phone|email)\b/gi },
    { label: 'toxic', pattern: /\b(fuck|shit|bitch|asshole|dickhead|motherfucker|kill yourself|die|suicide|stupid|idiot|moron|retard|hate you|screw you|trash|garbage|worthless)\b/gi }
  ];
  const flagged = [];
  for (const rule of rules) {
    let match;
    while ((match = rule.pattern.exec(text)) !== null) {
      flagged.push({ label: rule.label, match: match[0] });
    }
  }
  return flagged;
}

async function analyzeWithHuggingFace(text) {
  const url = 'https://api-inference.huggingface.co/models/unitary/toxic-bert';
  const HF_API_KEY = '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';
  const headers = { 'Content-Type': 'application/json' };
  if (HF_API_KEY) headers['Authorization'] = `Bearer ${HF_API_KEY}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ inputs: text })
    });
    if (!response.ok) throw new Error('HuggingFace API error');
    const data = await response.json();
    return data;
  } catch (err) {
    console.error('HuggingFace API call failed:', err);
    return null;
  }
}

async function analyzePage(model) {
  let text = extractVisibleText();
  const ocrText = await extractCanvasText();
  if (ocrText) text += ' ' + ocrText;
  text = text.trim();
  if (!text || text === lastAnalyzedText) return;
  lastAnalyzedText = text;
  try {
    const predictions = await model.classify([text]);
    const tfFlagged = predictions.filter(p => p.results[0].match).map(p => p.label);
    const ruleFlagged = ruleBasedDetect(text);
    const ruleFlaggedLabels = ruleFlagged.map(f => `Rule-based: ${f.label} ("${f.match}")`);
    let matchSummary = '';
    if (ruleFlagged.length > 0) {
      matchSummary = '\nMatched: ' + ruleFlagged.map(f => `"${f.match}"`).join(', ');
    }
    let hfFlagged = [];
    const hfData = await analyzeWithHuggingFace(text);
    if (Array.isArray(hfData) && hfData[0] && hfData[0].label) {
      hfFlagged = hfData.filter(item => item.score > 0.7 && item.label === 'toxic').map(item => item.label);
    }
    const allFlagged = [
      ...tfFlagged.map(l => `TensorFlow.js: ${l}`),
      ...ruleFlaggedLabels,
      ...hfFlagged.map(l => `HuggingFace: ${l}`)
    ];
    // Smarter deduplication for flagged substrings
    let newFlag = false;
    const now = Date.now();
    for (const f of ruleFlagged) {
      const key = f.match.toLowerCase();
      if (!flaggedSubstrings.has(key) || (flaggedCooldown[key] && now - flaggedCooldown[key] > COOLDOWN_MS)) {
        flaggedSubstrings.add(key);
        flaggedCooldown[key] = now;
        newFlag = true;
      }
    }
    if (allFlagged.length > 0 && (newFlag || ruleFlagged.length === 0)) {
      const alertMsg = `PlaySafeAI: Flagged by ${allFlagged.join(', ')}${matchSummary}`;
      if (lastNotified !== alertMsg) {
        // SILENT MODE: Don't show banner or notification to child
        // showBanner(alertMsg);
        // sendNotification(alertMsg);
        lastNotified = alertMsg;
        
        // Report to parent backend silently
        for (const flagged of ruleFlagged) {
          await reportToParentApp(flagged.label, flagged.match, 0.8);
        }
        for (const flagged of tfFlagged) {
          await reportToParentApp('toxic', text, 0.7);
        }
        for (const flagged of hfFlagged) {
          await reportToParentApp('toxic', text, 0.7);
        }
      }
    } else if (allFlagged.length === 0) {
      lastNotified = '';
    }
  } catch (e) {
    console.error('[PlaySafeAI] Error during classification:', e);
  }
}

(async () => {
  try {
    // Load Tesseract.js for OCR
    if (!window.Tesseract) {
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('libs/tesseract.min.js');
      script.onload = () => {};
      document.head.appendChild(script);
      await new Promise(resolve => { script.onload = resolve; });
    }
    const model = await toxicity.load(0.5);
    window.toxicityModel = model;
    analyzePage(model);
    setInterval(() => {
      analyzePage(model);
    }, 5000);
  } catch (e) {
    console.error('[PlaySafeAI] Failed to load toxicity model:', e);
  }
})(); 