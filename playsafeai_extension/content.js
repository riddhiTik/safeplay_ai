// SafePlayAI Extension - Working Version
console.log('[SafePlayAI] Content script loaded');

let pagesScanned = 0;
let incidentsToday = 0;
let isGamePage = false;
let lastScannedUrl = ''; // Track last scanned URL to avoid duplicates

// Game detection patterns
const GAME_PATTERNS = [
  /skribbl\.io/i,
  /roblox\.com/i,
  /minecraft\.net/i,
  /fortnite\.com/i,
  /twitch\.tv/i,
  /discord\.com/i
];

function detectGamePage() {
  const url = window.location.href;
  const title = document.title.toLowerCase();
  
  console.log('[SafePlayAI] Checking if page is game:', url);
  
  // Check URL patterns
  for (const pattern of GAME_PATTERNS) {
    if (pattern.test(url)) {
      console.log('[SafePlayAI] Game detected via URL pattern:', pattern);
      return true;
    }
  }
  
  // Check for game-like elements
  const gameElements = document.querySelectorAll('canvas, .game, .play, [class*="game"], [id*="game"]');
  if (gameElements.length > 0) {
    console.log('[SafePlayAI] Game detected via DOM elements:', gameElements.length);
    return true;
  }
  
  console.log('[SafePlayAI] Not a game page');
  return false;
}

function extractVisibleText() {
  let text = '';
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentNode && 
        getComputedStyle(node.parentNode).visibility !== 'hidden' && 
        getComputedStyle(node.parentNode).display !== 'none') {
      text += node.textContent + ' ';
    }
  }
  return text.trim();
}

function ruleBasedDetect(text) {
  const toxicWords = [
    'bitch', 'fuck', 'shit', 'ass', 'dick', 'pussy', 'whore', 'slut',
    'kill yourself', 'kill urself', 'kys', 'stfu', 'gtfo', 'fuck you',
    'you suck', 'youre ugly', 'kill yourself', 'i hate you'
  ];
  
  const results = [];
  for (const word of toxicWords) {
    if (text.toLowerCase().includes(word.toLowerCase())) {
      results.push({ label: 'toxic', match: word });
    }
  }
  return results;
}

async function reportToParentApp(incidentType, detectedText, confidence) {
  try {
    const response = await fetch('https://safeplayai-backend-v83k.onrender.com/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: incidentType,
        text: detectedText,
        confidence: confidence,
        source: 'web_extension',
        timestamp: new Date().toISOString(),
        url: window.location.href,
        window_title: document.title
      })
    });
    
    if (response.ok) {
      console.log('[SafePlayAI] ✓ Incident reported to parent backend');
      incidentsToday++;
      updatePopupStats();
    }
  } catch (err) {
    console.log('[SafePlayAI] Failed to report incident:', err);
  }
}

function updatePopupStats() {
  try {
    chrome.runtime.sendMessage({
      type: 'UPDATE_STATS',
      data: {
        pagesScanned: pagesScanned,
        incidentsToday: incidentsToday,
        isGamePage: isGamePage
      }
    });
    console.log('[SafePlayAI] Stats updated:', { pagesScanned, incidentsToday, isGamePage });
  } catch (err) {
    console.log('[SafePlayAI] Failed to update stats:', err);
  }
}

function scanPage() {
  const currentUrl = window.location.href;
  
  // Only scan if URL has changed or it's been more than 10 seconds
  if (currentUrl === lastScannedUrl) {
    console.log('[SafePlayAI] URL already scanned, skipping...');
    return;
  }
  
  console.log('[SafePlayAI] Scanning page...');
  
  // Update game page detection
  isGamePage = detectGamePage();
  
  if (isGamePage) {
    console.log('[SafePlayAI] Game page detected, scanning for toxic content');
    
    // Extract text from page
    const pageText = extractVisibleText();
    console.log('[SafePlayAI] Extracted text length:', pageText.length);
    
    if (pageText.length > 10) { // Only scan if there's meaningful text
      // Detect toxic content
      const toxicResults = ruleBasedDetect(pageText);
      
      if (toxicResults.length > 0) {
        console.log('[SafePlayAI] Toxic content detected:', toxicResults);
        
        // Report each incident
        for (const result of toxicResults) {
          reportToParentApp('toxic', result.match, 0.9);
        }
      }
    }
    
    pagesScanned++;
    lastScannedUrl = currentUrl;
  } else {
    console.log('[SafePlayAI] Not a game page, skipping scan');
  }
  
  // Always update popup stats
  updatePopupStats();
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[SafePlayAI] Received message:', message);
  
  if (message.type === 'GET_STATS') {
    // Force update game page detection and stats
    isGamePage = detectGamePage();
    updatePopupStats();
    
    // Send immediate response
    sendResponse({
      data: {
        pagesScanned: pagesScanned,
        incidentsToday: incidentsToday,
        isGamePage: isGamePage
      }
    });
    return true; // Keep message channel open for async response
  }
});

// Listen for page changes (SPA navigation)
let currentUrl = window.location.href;
function checkForPageChange() {
  if (window.location.href !== currentUrl) {
    console.log('[SafePlayAI] Page changed, re-scanning...');
    currentUrl = window.location.href;
    lastScannedUrl = ''; // Reset last scanned URL to allow new scan
    scanPage();
  }
}

// Initial scan
console.log('[SafePlayAI] Starting initial scan...');
scanPage();

// Set up periodic scanning and page change detection (reduced frequency)
setInterval(() => {
  checkForPageChange();
  // Only scan if it's a game page and we haven't scanned this URL recently
  if (isGamePage && window.location.href !== lastScannedUrl) {
    scanPage();
  }
}, 10000); // Check every 10 seconds instead of 5

// Also listen for popstate (back/forward navigation)
window.addEventListener('popstate', () => {
  console.log('[SafePlayAI] Navigation detected, re-scanning...');
  setTimeout(() => {
    lastScannedUrl = ''; // Reset to allow new scan
    scanPage();
  }, 100); // Small delay to let page load
});

console.log('[SafePlayAI] Extension initialized and running'); 