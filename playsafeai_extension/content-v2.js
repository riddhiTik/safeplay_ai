// ============================================================================
// SafePlayAI - AI-Powered Gaming Chat Toxicity Detector v6
// 
// LOGIC:
// 1. Every 10 seconds, scan DOM for input elements
// 2. If inputs changed → re-find chat containers using AI
// 3. If same → just scan messages in existing containers
// 4. AI ONLY for chat detection (no heuristics fallback)
// ============================================================================

(function () {
  "use strict";

  console.log("[SafePlayAI] 🎮 Starting Chat Toxicity Monitor v6...");

  // ============================================================================
  // STATE
  // ============================================================================
  
  let chatContainers = [];
  let toxicTexts = new Set();
  let checkedTexts = new Set();
  let lastInputSignature = '';  // Track input elements
  let lastURL = '';
  let isScanning = false;
  let currentScanAbortController = null;  // For cancelling ongoing scans
  let pagesScanned = 0;
  let incidentsToday = 0;
  const SCAN_INTERVAL = 2000;  // 2 seconds for rapid detection

  // ============================================================================
  // AI API
  // ============================================================================

  async function askAI(prompt, maxTokens = 50) {
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.sendMessage) {
          console.error("[SafePlayAI] ❌ Chrome runtime not available");
          resolve(null);
          return;
        }
        
        chrome.runtime.sendMessage(
          { type: 'GROQ_API_CALL', prompt, maxTokens },
          (response) => {
            if (chrome.runtime.lastError) {
              console.error("[SafePlayAI] ❌ Runtime error:", chrome.runtime.lastError.message);
              resolve(null);
              return;
            }
            
            if (response?.success && response?.result) {
              console.log("[SafePlayAI] ✅ AI Response:", response.result.substring(0, 80));
              resolve(response.result);
            } else {
              console.log("[SafePlayAI] ⚠️ AI failed");
              resolve(null);
            }
          }
        );
      } catch (e) {
        console.error("[SafePlayAI] ❌ Exception:", e);
        resolve(null);
      }
    });
  }

  // ============================================================================
  // FIND INPUT ELEMENTS
  // ============================================================================

  function findAllInputElements() {
    console.log("[SafePlayAI] 📝 Finding input elements...");
    const inputs = [];
    
    function isVisible(el) {
      try {
        if (window.getComputedStyle(el).display === 'none') return false;
        if (window.getComputedStyle(el).visibility === 'hidden') return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 30 && rect.height > 10;
      } catch (e) {
        return false;
      }
    }
    
    function getPriority(el, type) {
      let priority = 0;
      const placeholder = (el.placeholder || el.getAttribute('placeholder') || '').toLowerCase();
      const className = (el.className || '').toLowerCase();
      const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
      
      const chatKeywords = ['message', 'chat', 'send', 'type', 'say', 'write'];
      if (chatKeywords.some(k => placeholder.includes(k) || className.includes(k) || ariaLabel.includes(k))) {
        priority += 10;
      }
      
      if (type === 'contenteditable') priority += 5;
      else if (type === 'textarea') priority += 4;
      else if (type === 'role-textbox') priority += 3;
      else if (type === 'input') priority += 2;
      
      return priority;
    }

    // Contenteditable
    document.querySelectorAll('[contenteditable="true"]').forEach(el => {
      if (isVisible(el)) {
        inputs.push({ element: el, type: 'contenteditable', priority: getPriority(el, 'contenteditable') });
      }
    });
    
    // Textarea
    document.querySelectorAll('textarea').forEach(el => {
      if (isVisible(el)) {
        inputs.push({ element: el, type: 'textarea', priority: getPriority(el, 'textarea') });
      }
    });
    
    // Role textbox
    document.querySelectorAll('[role="textbox"]').forEach(el => {
      if (isVisible(el) && !inputs.some(i => i.element === el)) {
        inputs.push({ element: el, type: 'role-textbox', priority: getPriority(el, 'role-textbox') });
      }
    });
    
    // Input text
    document.querySelectorAll('input[type="text"], input:not([type])').forEach(el => {
      if (isVisible(el)) {
        inputs.push({ element: el, type: 'input', priority: getPriority(el, 'input') });
      }
    });
    
    inputs.sort((a, b) => b.priority - a.priority);
    
    inputs.forEach((inp, i) => {
      console.log(`[SafePlayAI]   ${i+1}. [P${inp.priority}] ${inp.type}: ${inp.element.placeholder || inp.element.className?.substring(0, 30) || '(no info)'}`);
    });
    
    console.log("[SafePlayAI] 📝 Total inputs:", inputs.length);
    return inputs;
  }

  // Get signature of current inputs (to detect changes)
  function getInputSignature() {
    const inputs = document.querySelectorAll('input, textarea, [contenteditable="true"], [role="textbox"]');
    const sig = Array.from(inputs).map(el => {
      return `${el.tagName}-${el.className?.substring(0, 20) || ''}-${el.placeholder?.substring(0, 10) || ''}`;
    }).join('|');
    return sig;
  }

  // ============================================================================
  // FIND CHAT CONTAINER FROM INPUT
  // ============================================================================

  function findContainerFromInput(inputEl) {
    let parent = inputEl.parentElement;
    let bestContainer = null;
    let maxScore = 0;
    
    for (let i = 0; i < 15 && parent; i++) {
      const rect = parent.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 80) {
        parent = parent.parentElement;
        continue;
      }
      
      let score = 0;
      const childCount = parent.children.length;
      if (childCount >= 5) score += 4;
      else if (childCount >= 3) score += 2;
      
      const textLength = parent.textContent?.length || 0;
      if (textLength > 100) score += 2;
      if (textLength > 300) score += 2;
      
      const className = (parent.className || '').toLowerCase();
      const id = (parent.id || '').toLowerCase();
      if (className.includes('chat') || id.includes('chat')) score += 6;
      if (className.includes('message') || id.includes('message')) score += 6;
      if (className.includes('conversation')) score += 5;
      
      if (rect.height > 150) score += 2;
      
      if (score > maxScore) {
        maxScore = score;
        bestContainer = parent;
      }
      
      parent = parent.parentElement;
    }
    
    return { container: bestContainer, score: maxScore };
  }

  // ============================================================================
  // AI: CONFIRM CHAT CONTAINER
  // ============================================================================

  // Get FULL DOM tree for AI analysis - comprehensive snapshot
  function getDOMSnapshot() {
    const snapshot = {
      inputs: [],
      containers: [],
      fullDOM: []
    };
    
    console.log("[SafePlayAI] 📸 Creating FULL DOM snapshot...");
    
    // Get ALL input-like elements (including disabled)
    document.querySelectorAll('input, textarea, [contenteditable="true"], [role="textbox"]').forEach(el => {
      try {
        const rect = el.getBoundingClientRect();
        // Include even small/hidden inputs for context
        snapshot.inputs.push({
          tag: el.tagName,
          type: el.type || el.getAttribute('contenteditable') || el.getAttribute('role'),
          placeholder: el.placeholder || el.getAttribute('aria-label') || el.getAttribute('data-placeholder') || '',
          class: (el.className || '').toString().substring(0, 80),
          id: el.id || '',
          disabled: el.disabled || el.getAttribute('disabled') !== null,
          visible: rect.width > 10 && rect.height > 10,
          parent: el.parentElement?.className?.substring(0, 40) || ''
        });
      } catch (e) {}
    });
    
    // Get ALL div/section elements - no filtering
    document.querySelectorAll('div, section, aside, main, article, ul, ol, nav, form').forEach(el => {
      try {
        const rect = el.getBoundingClientRect();
        if (rect.width < 50 || rect.height < 30) return;
        if (rect.top > window.innerHeight * 3) return; // Skip far off-screen
        
        const className = (el.className || '').toString();
        const id = el.id || '';
        const childCount = el.children.length;
        const textContent = el.textContent || '';
        
        snapshot.containers.push({
          tag: el.tagName,
          class: className.substring(0, 100),
          id: id,
          children: childCount,
          hasInput: el.querySelector('input, textarea, [contenteditable], [role="textbox"]') !== null,
          textLength: textContent.length,
          textPreview: textContent.substring(0, 200).replace(/\s+/g, ' ').trim()
        });
      } catch (e) {}
    });
    
    // Create a simplified DOM tree structure for AI
    function getElementInfo(el, depth = 0) {
      if (depth > 4) return null; // Limit depth
      
      const tag = el.tagName?.toLowerCase();
      if (!tag || ['script', 'style', 'svg', 'path', 'noscript', 'meta', 'link'].includes(tag)) return null;
      
      const className = (el.className || '').toString().substring(0, 50);
      const id = el.id || '';
      const role = el.getAttribute('role') || '';
      
      return {
        tag,
        class: className,
        id,
        role,
        children: el.children.length
      };
    }
    
    // Get top-level structure
    const body = document.body;
    if (body) {
      Array.from(body.children).slice(0, 30).forEach(child => {
        const info = getElementInfo(child, 0);
        if (info) {
          snapshot.fullDOM.push(info);
        }
      });
    }
    
    console.log("[SafePlayAI] 📸 Snapshot: " + snapshot.inputs.length + " inputs, " + snapshot.containers.length + " containers, " + snapshot.fullDOM.length + " top-level elements");
    
    return snapshot;
  }

  // ============================================================================
  // FIND ALL CHAT CONTAINERS - SINGLE AI CALL (FAST)
  // ============================================================================

  async function findChatContainers() {
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    console.log("[SafePlayAI] 🔍 FAST CHAT DETECTION (SINGLE AI CALL)");
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    
    const inputs = findAllInputElements();
    
    if (inputs.length === 0) {
      console.log("[SafePlayAI] ❌ No input elements found on page");
      return [];
    }
    
    // Get full DOM snapshot
    const domSnapshot = getDOMSnapshot();
    
    // Log inputs for debugging
    console.log("[SafePlayAI] 📝 ALL INPUT ELEMENTS:");
    domSnapshot.inputs.forEach((inp, i) => {
      console.log(`[SafePlayAI]   ${i+1}. ${inp.tag} type="${inp.type}" placeholder="${inp.placeholder}" class="${inp.class}"`);
    });
    
    // Find candidate containers from inputs (local, no AI)
    const candidateMap = new Map();
    
    for (const { element, type } of inputs) {
      const { container, score } = findContainerFromInput(element);
      if (container) {
        const existing = candidateMap.get(container);
        if (!existing || score > existing.score) {
          candidateMap.set(container, { score, inputType: type });
        }
      }
    }
    
    const candidates = Array.from(candidateMap.entries())
      .map(([container, data], index) => ({
        index: index + 1,
        container,
        ...data,
        className: (container.className || '').toString().substring(0, 100),
        id: container.id || '',
        tag: container.tagName,
        childCount: container.children.length,
        hasInput: true,
        textPreview: (container.textContent || '').substring(0, 200).replace(/\s+/g, ' ')
      }))
      .slice(0, 10); // Max 10 candidates
    
    if (candidates.length === 0) {
      console.log("[SafePlayAI] ❌ No candidate containers found");
      return [];
    }
    
    console.log("[SafePlayAI] 📦 CANDIDATE CONTAINERS:", candidates.length);
    candidates.forEach(c => {
      console.log(`[SafePlayAI]   ${c.index}. ${c.tag} class="${c.className.substring(0, 50)}" children=${c.childCount}`);
    });
    
    // Create numbered list for AI
    const candidateList = candidates.map(c => 
      `${c.index}. Tag: ${c.tag}, Class: "${c.className}", ID: "${c.id}", Children: ${c.childCount}, Text: "${c.textPreview.substring(0, 100)}"`
    ).join('\n');
    
    // SINGLE AI CALL - Ask AI to identify which candidates are chat areas
    console.log("[SafePlayAI] 🤖 Asking AI to identify chat containers (SINGLE CALL)...");
    
    const prompt = `Analyze these webpage containers and identify which ones are CHAT/MESSAGE areas.

=== PAGE INPUTS ===
${JSON.stringify(domSnapshot.inputs.slice(0, 8), null, 1)}

=== CANDIDATE CONTAINERS ===
${candidateList}

=== CRITERIA FOR CHAT ===
A chat area has:
- Multiple user messages displayed
- Input field to type messages
- Class/ID with: chat, message, conversation, thread, comment

=== RESPONSE FORMAT ===
List the NUMBER(s) of containers that ARE chat areas.
Format: CHAT: 1, 3
If none are chat: NONE

Answer with numbers only, no explanation.`;

    const response = await askAI(prompt, 50);
    
    const confirmed = [];
    
    if (response && !response.toUpperCase().includes('NONE')) {
      console.log("[SafePlayAI] 🤖 AI RESPONSE:", response);
      
      // Extract numbers from response
      const numbers = response.match(/\d+/g) || [];
      
      for (const numStr of numbers) {
        const num = parseInt(numStr);
        const candidate = candidates.find(c => c.index === num);
        if (candidate && !confirmed.includes(candidate.container)) {
          confirmed.push(candidate.container);
          console.log("[SafePlayAI] ✅ CONFIRMED #" + num + ":", candidate.className.substring(0, 40));
        }
      }
    } else {
      console.log("[SafePlayAI] 🤖 AI found no chat containers");
      
      // Fallback: use highest scoring candidate with input
      if (candidates.length > 0) {
        const best = candidates[0];
        if (best.childCount >= 3) {
          confirmed.push(best.container);
          console.log("[SafePlayAI] 📦 Fallback: using best candidate:", best.className.substring(0, 40));
        }
      }
    }
    
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    console.log("[SafePlayAI] 🎯 CONFIRMED CHAT CONTAINERS:", confirmed.length);
    confirmed.forEach((c, i) => {
      console.log(`[SafePlayAI]   Chat #${i+1}: ${c.tagName} - ${c.className?.substring(0, 60)}`);
    });
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    
    return confirmed;
  }

  // ============================================================================
  // TEXT NORMALIZATION - Handle typos, leet speak, abbreviations
  // ============================================================================

  // Expand common abbreviations and short forms
  function expandAbbreviations(text) {
    const abbreviations = {
      'kys': 'kill yourself',
      'stfu': 'shut the fuck up',
      'gtfo': 'get the fuck out',
      'wtf': 'what the fuck',
      'omfg': 'oh my fucking god',
      'fml': 'fuck my life',
      'idgaf': "i don't give a fuck",
      'lmfao': 'laughing my fucking ass off'
    };
    
    let normalized = text.toLowerCase();
    for (const [abbr, full] of Object.entries(abbreviations)) {
      // Replace abbreviation with full form (word boundaries)
      const regex = new RegExp(`\\b${abbr}\\b`, 'gi');
      normalized = normalized.replace(regex, full);
    }
    return normalized;
  }

  // Normalize text - handle typos, leet speak, repeated characters
  function normalizeText(text) {
    if (!text) return '';
    
    let normalized = text.toLowerCase();
    
    // Expand abbreviations first
    normalized = expandAbbreviations(normalized);
    
    // Handle leet speak (numbers to letters)
    const leetMap = {
      '0': 'o',
      '1': 'i',
      '3': 'e',
      '4': 'a',
      '5': 's',
      '7': 't',
      '@': 'a',
      '!': 'i',
      '$': 's'
    };
    
    for (const [leet, letter] of Object.entries(leetMap)) {
      normalized = normalized.replace(new RegExp(leet, 'g'), letter);
    }
    
    // Remove excessive repeated characters (e.g., "fuuuuck" -> "fuck")
    normalized = normalized.replace(/(.)\1{2,}/g, '$1$1');
    
    // Remove special characters used to bypass filters (keep spaces)
    normalized = normalized.replace(/[^\w\s]/g, '');
    
    return normalized.trim();
  }

  // Check if text contains toxic words (with typo tolerance)
  function containsToxicWords(text, normalizedText = null) {
    const toxicWords = [
      'fuck', 'fucking', 'fucked', 'fucker', 'motherfucker', 'motherfucking',
      'shit', 'shitting', 'shitty', 'bullshit',
      'bitch', 'bitches', 'bitching',
      'cunt', 'cunts',
      'dick', 'dicks', 'dickhead',
      'pussy', 'pussies',
      'whore', 'whores',
      'slut', 'sluts',
      'nigger', 'niggers', 'nigga', 'niggas',
      'fag', 'fags', 'faggot', 'faggots',
      'retard', 'retarded', 'retards',
      'asshole', 'assholes', 'bastard', 'bastards',
      'damn', 'hell', 'damned',
      'kill yourself', 'kill urself', 'kys',
      'go die', 'you suck', 'youre trash', "you're trash",
      'hate you', 'i hate', 'stupid', 'idiot', 'idiots', 'dumb',
      'worthless', 'useless', 'pathetic', 'loser', 'losers',
      'shut up', 'stfu', 'get out', 'gtfo',
      'what the fuck', 'wtf', 'what the hell',
      'how old are you', 'where do you live', 'whats your address',
      'can we meet', 'send me your', 'give me your number'
    ];
    
    const checkText = normalizedText || normalizeText(text);
    
    // Check for exact matches
    for (const word of toxicWords) {
      if (checkText.includes(word)) {
        return true;
      }
    }
    
    // Check for word variations with typos (fuzzy matching)
    const fuzzyPatterns = [
      /f+u+c+k+/i,  // f*ck, fuuck, etc.
      /m+o+t+h+e+r+f+u+c+k+/i, // motherf*cker variations
      /s+h+i+t+/i,  // sh*t, shiit, etc.
      /b+i+t+c+h+/i, // bi*ch, biitch, etc.
      /d+i+c+k+/i,  // di*ck, diick, etc.
      /p+u+s+s+y+/i, // pu*ssy, puussy, etc.
      /n+i+g+(e|a)+r+/i, // n*gger variations
      /r+e+t+a+r+d+/i, // ret*rd variations
      /k+i+l+l+\s+(y+o+u+r+s+e+l+f|u+r+s+e+l+f)/i, // kill yourself variations
      /w+h+a+t+\s+t+h+e+\s+f+u+c+k/i, // what the f*ck variations
      /w+t+f/i, // wtf
    ];
    
    for (const pattern of fuzzyPatterns) {
      if (pattern.test(text) || pattern.test(checkText)) {
        return true;
      }
    }
    
    return false;
  }

  // ============================================================================
  // CHECK TOXICITY - BATCH MODE (send multiple messages in one AI call)
  // ============================================================================

  // Check multiple messages at once - returns array of {text, isToxic}
  // OPTIMIZED: Fast local check first, then AI for edge cases
  async function checkToxicityBatch(messages, abortSignal = null) {
    if (!messages || messages.length === 0) return [];
    
    // Check if cancelled
    if (abortSignal?.aborted) {
      console.log("[SafePlayAI] ⏹️ Batch cancelled (page changed)");
      return [];
    }
    
    // FAST PATH: Pre-check all messages locally first (much faster than AI)
    const results = messages.map(msg => {
      const normalized = normalizeText(msg.text);
      const isToxic = containsToxicWords(msg.text, normalized);
      return { ...msg, isToxic };
    });
    
    // Count how many were detected locally
    const localToxicCount = results.filter(r => r.isToxic).length;
    if (localToxicCount > 0) {
      console.log(`[SafePlayAI] ⚡ FAST DETECTION: Found ${localToxicCount} toxic items locally (skipping AI for these)`);
    }
    
    // Only use AI for messages that passed local check (to catch edge cases)
    const needsAICheck = results.filter(r => !r.isToxic);
    
    if (needsAICheck.length === 0) {
      // All detected locally - return immediately (FAST PATH)
      return results;
    }
    
    console.log(`[SafePlayAI] 🧪 AI checking ${needsAICheck.length} messages (${messages.length - needsAICheck.length} already detected locally)...`);
    
    // Create numbered list of messages for AI (only for messages that need checking)
    const messageList = needsAICheck.map((msg, i) => `${i + 1}. "${msg.text.substring(0, 150)}"`).join('\n');
    
    const prompt = `Check each message for toxicity (offensive, inappropriate, hateful content).
    
IMPORTANT: Also check for:
- Typos and misspellings (e.g., "f*ck", "sh*t", "bi*ch")
- Abbreviations (e.g., "kys" = kill yourself, "stfu" = shut the fuck up)
- Leet speak (e.g., "f0ck", "sh1t")
- Repeated characters (e.g., "fuuuuck", "shiiit")

MESSAGES:
${messageList}

For EACH message, respond with the number and YES (toxic) or NO (safe).
Format your response EXACTLY like this:
1: YES
2: NO
3: YES
(one line per message)`;

    const response = await askAI(prompt, needsAICheck.length * 10);
    
    // Check if cancelled after AI call
    if (abortSignal?.aborted) {
      console.log("[SafePlayAI] ⏹️ Batch cancelled after AI call (page changed)");
      return results; // Return what we have so far
    }
    
    // Update results with AI findings
    if (response) {
      console.log("[SafePlayAI] 🤖 AI response received");
      
      // Parse each line like "1: YES" or "2: NO"
      const lines = response.split('\n');
      for (const line of lines) {
        const match = line.match(/(\d+)\s*[:\-\.]\s*(YES|NO)/i);
        if (match) {
          const index = parseInt(match[1]) - 1;
          const isToxic = match[2].toUpperCase() === 'YES';
          if (index >= 0 && index < needsAICheck.length) {
            // Find the corresponding result in the full results array
            const originalIndex = messages.findIndex(m => m.textKey === needsAICheck[index].textKey);
            if (originalIndex >= 0) {
              results[originalIndex].isToxic = isToxic;
              if (isToxic) {
                console.log("[SafePlayAI] ⚠️ TOXIC (AI):", results[originalIndex].text.substring(0, 40));
              }
            }
          }
        }
      }
    }
    // If AI fails, we already have local results, so no fallback needed
    
    const toxicCount = results.filter(r => r.isToxic).length;
    console.log("[SafePlayAI] 🧪 Batch result:", toxicCount, "toxic out of", messages.length);
    
    return results;
  }

  // Single message check (fallback)
  async function checkToxicity(text) {
    if (!text || text.length < 2 || text.length > 500) return false;
    
    const skipWords = ['send', 'type', 'enter', 'click', 'button', 'submit'];
    if (skipWords.includes(text.toLowerCase().trim())) return false;
    
    // Quick local check first (with typo tolerance)
    const normalized = normalizeText(text);
    if (containsToxicWords(text, normalized)) {
      return true; // Fast path - detected locally
    }
    
    // If local check passes, use AI for edge cases
    const results = await checkToxicityBatch([{ text, element: null }]);
    return results[0]?.isToxic || false;
  }

  // ============================================================================
  // REPORT TOXIC MESSAGE TO SUPABASE
  // ============================================================================

  function reportToxicMessage(result) {
    try {
      // Increment incidents counter
      incidentsToday++;
      updateStats();
      
      // Detect game/site from URL
      let gameName = 'Web Page';
      const url = window.location.href.toLowerCase();
      const hostname = window.location.hostname.toLowerCase();
      
      if (url.includes('skribbl.io')) gameName = 'skribbl.io';
      else if (url.includes('gartic.io')) gameName = 'Gartic.io';
      else if (url.includes('roblox.com')) gameName = 'Roblox';
      else if (url.includes('discord.com')) gameName = 'Discord';
      else if (url.includes('search.brave.com')) gameName = 'Brave Search';
      else if (url.includes('google.com/search')) gameName = 'Google Search';
      else if (url.includes('bing.com/search')) gameName = 'Bing Search';
      else if (url.includes('wiktionary.org')) gameName = 'Wiktionary';
      else {
        // Use hostname as game name
        gameName = hostname.replace('www.', '').split('.')[0] || 'Web Page';
        gameName = gameName.charAt(0).toUpperCase() + gameName.slice(1);
      }
      
      // Extract username if possible (try to find it near the message)
      let username = 'Unknown';
      if (result.element) {
        const parent = result.element.parentElement;
        if (parent) {
          const usernameEl = parent.querySelector('strong, b, [class*="user"], [class*="name"]');
          if (usernameEl) {
            username = usernameEl.textContent.trim() || 'Unknown';
          }
        }
      }
      
      const toxicMessageData = {
        message_content: result.text || '',
        detected_word: 'AI-detected',
        confidence: 0.85,
        detection_method: 'ai-powered',
        game: gameName,
        source_url: window.location.href,
        username: username,
        created_at: new Date().toISOString()
      };
      
      // Send to background script to save to Supabase
      if (chrome?.runtime?.sendMessage) {
        chrome.runtime.sendMessage({
          type: 'SAVE_TOXIC_MESSAGE',
          data: toxicMessageData
        }).catch(e => console.error('[SafePlayAI] Error reporting toxic message:', e));
      }
    } catch (error) {
      console.error('[SafePlayAI] Error in reportToxicMessage:', error);
    }
  }

  // ============================================================================
  // ADD TOXIC BADGE
  // ============================================================================

  function addToxicBadge(element) {
    if (!element) return;
    if (element.querySelector('.safeplay-toxic')) return;
    
    const badge = document.createElement('span');
    badge.className = 'safeplay-toxic';
    badge.textContent = ' ⚠️ TOXIC';
    badge.style.cssText = `
      color: #ff0000 !important;
      font-size: 10px !important;
      font-weight: bold !important;
      background: rgba(255,0,0,0.15) !important;
      padding: 1px 4px !important;
      border-radius: 3px !important;
      margin-left: 4px !important;
      display: inline !important;
    `;
    
    element.appendChild(badge);
    console.log("[SafePlayAI] 🏷️ Added TOXIC badge");
  }

  // ============================================================================
  // SCAN MESSAGES IN CONTAINER - Collect messages only (no AI call)
  // ============================================================================

  function collectMessagesFromContainer(container) {
    if (!container || !document.body.contains(container)) return [];
    
    console.log("[SafePlayAI] 📖 Collecting from:", container.tagName, container.className?.substring(0, 40));
    
    const allElements = container.querySelectorAll('*');
    const newMessages = [];
    let reapplied = 0;
    
    for (const el of allElements) {
      if (['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA', 'BUTTON', 'SVG', 'IMG'].includes(el.tagName)) continue;
      if (el.classList.contains('safeplay-toxic')) continue;
      if (el.querySelector('.safeplay-toxic')) continue;
      
      // Get direct text only
      let text = '';
      for (const node of el.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          text += node.textContent;
        }
      }
      text = text.trim();
      
      if (!text || text.length < 2 || text.length > 500) continue;
      if (el.children.length > 3) continue;
      
      // Skip common UI text
      const skipWords = ['send', 'type', 'enter', 'click', 'button', 'submit', 'cancel', 'ok', 'close'];
      if (skipWords.includes(text.toLowerCase().trim())) continue;
      
      const textKey = text.toLowerCase();
      
      // Re-apply badge if known toxic
      if (toxicTexts.has(textKey)) {
        addToxicBadge(el);
        reapplied++;
        continue;
      }
      
      // Skip if already checked (and was safe)
      if (checkedTexts.has(textKey)) continue;
      
      // Add to list for AI check
      newMessages.push({ text, element: el, textKey });
    }
    
    if (reapplied > 0) {
      console.log("[SafePlayAI]   ↳ Reapplied", reapplied, "badges");
    }
    
    return newMessages;
  }

  // Update stats and send to popup
  function updateStats() {
    // Save to storage
    chrome.storage.local.set({
      safeplayai_stats: {
        pagesScanned: pagesScanned,
        incidentsToday: incidentsToday
      }
    });
    
    // Send to popup
    chrome.runtime.sendMessage({
      type: 'UPDATE_STATS',
      data: {
        pagesScanned: pagesScanned,
        incidentsToday: incidentsToday,
        isGamePage: true
      }
    }).catch(e => console.error('[SafePlayAI] Error updating stats:', e));
  }

  // Scan page text content for toxic words - GENERIC PAGE SCANNER
  async function scanPageText(abortSignal = null) {
    try {
      // Check if cancelled before starting
      if (abortSignal?.aborted) {
        console.log("[SafePlayAI] ⏹️ Page scan cancelled (page changed)");
        return;
      }
      
      console.log("[SafePlayAI] 🔍 Scanning entire page for toxic content...");
      
      // Increment pages scanned
      pagesScanned++;
      updateStats();
      
      // FAST: Use querySelectorAll for visible text elements (much faster than TreeWalker)
      // Get all elements that might contain text
      const allElements = document.querySelectorAll('p, div, span, h1, h2, h3, h4, h5, h6, li, td, th, label, a, button, strong, em, b, i');
      const textElements = [];
      const processedTexts = new Set();
      const skipWordsSet = new Set(['send', 'type', 'enter', 'click', 'button', 'submit', 'cancel', 'ok', 'close', 'search', 'menu', 'home', 'about', 'loading', 'please wait']);
      
      // Fast iteration with early exits
      for (const el of allElements) {
        // Quick skip checks
        if (el.classList.contains('safeplay-toxic')) continue;
        if (el.querySelector('.safeplay-toxic')) continue;
        if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK'].includes(el.tagName)) continue;
        
        // Get direct text (faster than textContent for large elements)
        let text = '';
        for (const node of el.childNodes) {
          if (node.nodeType === Node.TEXT_NODE) {
            text += node.textContent;
          }
        }
        text = text.trim();
        
        // Fast length check
        if (text.length < 3 || text.length > 500) continue;
        
        // Fast skip word check
        const lowerText = text.toLowerCase();
        if (skipWordsSet.has(lowerText)) continue;
        
        // Skip if already processed
        if (processedTexts.has(lowerText) || checkedTexts.has(lowerText)) continue;
        
        processedTexts.add(lowerText);
        textElements.push({ 
          text: text, 
          element: el, 
          textKey: lowerText 
        });
      }
      
      console.log(`[SafePlayAI] 📊 Found ${textElements.length} text elements to check`);
      
      // Check for toxic content in batches with PARALLELISM - OPTIMIZED FOR SPEED
      if (textElements.length > 0) {
        const batchSize = 1000; // Large batches for efficiency
        const maxParallelBatches = 10; // INCREASED to 10 parallel batches for faster processing
        let toxicCount = 0;
        const totalBatches = Math.ceil(textElements.length / batchSize);
        
        console.log(`[SafePlayAI] 🚀 RAPID SCAN: Processing ${totalBatches} batches (${maxParallelBatches} parallel, ${batchSize} items per batch)`);
        
        // Process batches in parallel chunks
        for (let i = 0; i < textElements.length; i += batchSize * maxParallelBatches) {
          // Check if cancelled before processing next chunk
          if (abortSignal?.aborted) {
            console.log("[SafePlayAI] ⏹️ Page scan cancelled mid-processing (page changed)");
            return;
          }
          
          // Create a chunk of parallel batches
          const parallelBatches = [];
          for (let j = 0; j < maxParallelBatches && (i + j * batchSize) < textElements.length; j++) {
            const batchStart = i + j * batchSize;
            const batch = textElements.slice(batchStart, batchStart + batchSize);
            if (batch.length > 0) {
              const batchNum = Math.floor(batchStart / batchSize) + 1;
              parallelBatches.push({
                batch,
                batchNum,
                batchStart
              });
            }
          }
          
          // Process all batches in this chunk in parallel
          const batchPromises = parallelBatches.map(({ batch, batchNum }) => {
            console.log(`[SafePlayAI] 🧪 Starting batch ${batchNum}/${totalBatches} (${batch.length} items)`);
            return checkToxicityBatch(batch, abortSignal).then(batchResults => ({
              results: batchResults,
              batchNum
            })).catch(err => {
              if (abortSignal?.aborted) {
                console.log(`[SafePlayAI] ⏹️ Batch ${batchNum} cancelled`);
                return { results: [], batchNum };
              }
              throw err;
            });
          });
          
          // Wait for all batches in this chunk to complete (with cancellation check)
          let batchResults;
          try {
            batchResults = await Promise.all(batchPromises);
          } catch (err) {
            if (abortSignal?.aborted) {
              console.log("[SafePlayAI] ⏹️ Batch processing cancelled");
              return;
            }
            throw err;
          }
          
          // Check if cancelled before processing results
          if (abortSignal?.aborted) {
            console.log("[SafePlayAI] ⏹️ Cancelled before processing results");
            return;
          }
          
          // Process results from all parallel batches
          for (const batchResult of batchResults) {
            if (abortSignal?.aborted) break; // Stop if cancelled
            
            const batchResultsArray = batchResult.results || [];
            const batchNum = batchResult.batchNum;
            
            for (const result of batchResultsArray) {
              if (result.isToxic && !checkedTexts.has(result.textKey)) {
                checkedTexts.add(result.textKey);
                toxicTexts.add(result.textKey);
                addToxicBadge(result.element);
                reportToxicMessage(result); // This already increments incidentsToday
                toxicCount++;
              }
            }
            console.log(`[SafePlayAI] ✅ Completed batch ${batchNum}/${totalBatches}`);
          }
        }
        
        if (toxicCount > 0) {
          console.log(`[SafePlayAI] ⚠️ Found ${toxicCount} toxic content items on page`);
        } else {
          console.log(`[SafePlayAI] ✅ No toxic content found in this scan`);
        }
      } else {
        console.log(`[SafePlayAI] ℹ️ No text elements to check`);
      }
    } catch (error) {
      console.error("[SafePlayAI] Error scanning page text:", error);
    }
  }

  // Scan ALL containers - PARALLEL collection, SINGLE batch AI call
  async function scanAllContainers(abortSignal = null) {
    // Check if cancelled
    if (abortSignal?.aborted) {
      console.log("[SafePlayAI] ⏹️ Scan cancelled before starting");
      return;
    }
    
    // ALWAYS scan entire page for toxic content (primary method)
    // This works on ANY page, not just pages with chat containers
    await scanPageText(abortSignal);
    
    // Check if cancelled after page scan
    if (abortSignal?.aborted) {
      console.log("[SafePlayAI] ⏹️ Scan cancelled after page text scan");
      return;
    }
    
    // Also scan chat containers if they exist (secondary method for specialized chat monitoring)
    if (chatContainers.length === 0) {
      console.log("[SafePlayAI] ℹ️ No chat containers found, but full page scanning is active");
      return;
    }
    
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    console.log("[SafePlayAI] 🔍 SCANNING ALL", chatContainers.length, "CHAT CONTAINER(S) IN PARALLEL");
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    
    // STEP 1: Collect messages from ALL containers in parallel (no AI calls yet)
    const allNewMessages = [];
    
    for (let i = 0; i < chatContainers.length; i++) {
      const container = chatContainers[i];
      console.log("[SafePlayAI] 📦 Container", (i + 1) + "/" + chatContainers.length);
      const messages = collectMessagesFromContainer(container);
      allNewMessages.push(...messages);
    }
    
    console.log("[SafePlayAI] 📊 Total new messages from all containers:", allNewMessages.length);
    
    // STEP 2: Send ALL messages to AI in parallel batches of 1000 - OPTIMIZED FOR SPEED
    if (allNewMessages.length > 0) {
      const batchSize = 1000; // Large batches for efficiency
        const maxParallelBatches = 10; // INCREASED to 10 parallel batches for faster processing
        const totalBatches = Math.ceil(allNewMessages.length / batchSize);
        
        console.log(`[SafePlayAI] 🚀 RAPID SCAN: Processing ${totalBatches} chat message batches (${maxParallelBatches} parallel, ${batchSize} items per batch)`);
      
      // Process batches in parallel chunks
      for (let i = 0; i < allNewMessages.length; i += batchSize * maxParallelBatches) {
        // Check if cancelled before processing next chunk
        if (abortSignal?.aborted) {
          console.log("[SafePlayAI] ⏹️ Chat scan cancelled mid-processing (page changed)");
          return;
        }
        
        // Create a chunk of parallel batches
        const parallelBatches = [];
        for (let j = 0; j < maxParallelBatches && (i + j * batchSize) < allNewMessages.length; j++) {
          const batchStart = i + j * batchSize;
          const batch = allNewMessages.slice(batchStart, batchStart + batchSize);
          if (batch.length > 0) {
            const batchNum = Math.floor(batchStart / batchSize) + 1;
            parallelBatches.push({
              batch,
              batchNum
            });
          }
        }
        
        // Process all batches in this chunk in parallel
        const batchPromises = parallelBatches.map(({ batch, batchNum }) => {
          console.log(`[SafePlayAI] 🧪 AI Batch ${batchNum}/${totalBatches} (${batch.length} messages)`);
          return checkToxicityBatch(batch, abortSignal).then(batchResults => ({
            results: batchResults,
            batchNum
          })).catch(err => {
            if (abortSignal?.aborted) {
              console.log(`[SafePlayAI] ⏹️ Chat batch ${batchNum} cancelled`);
              return { results: [], batchNum };
            }
            throw err;
          });
        });
        
        // Wait for all batches in this chunk to complete (with cancellation check)
        let batchResultsArray;
        try {
          batchResultsArray = await Promise.all(batchPromises);
        } catch (err) {
          if (abortSignal?.aborted) {
            console.log("[SafePlayAI] ⏹️ Chat batch processing cancelled");
            return;
          }
          throw err;
        }
        
        // Check if cancelled before processing results
        if (abortSignal?.aborted) {
          console.log("[SafePlayAI] ⏹️ Cancelled before processing chat results");
          return;
        }
        
        // Apply results from all parallel batches
        for (const batchResult of batchResultsArray) {
          if (abortSignal?.aborted) break; // Stop if cancelled
          
          const results = batchResult.results || [];
          const batchNum = batchResult.batchNum;
          
        for (const result of results) {
          checkedTexts.add(result.textKey);
          
          if (result.isToxic) {
            toxicTexts.add(result.textKey);
            addToxicBadge(result.element);
            // Report to Supabase (this already increments incidentsToday)
            reportToxicMessage(result);
          }
        }
          console.log(`[SafePlayAI] ✅ Completed chat batch ${batchNum}/${totalBatches}`);
        }
      }
    }
    
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    console.log("[SafePlayAI] ✅ Finished scanning all containers");
    console.log("[SafePlayAI] 📊 Total toxic texts found:", toxicTexts.size);
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
  }

  // ============================================================================
  // MAIN SCAN LOOP
  // ============================================================================

  async function mainScan() {
    const currentURL = window.location.href;
    const currentInputSig = getInputSignature();
    
    // Check if URL changed - cancel ongoing scan and start fresh
    if (currentURL !== lastURL) {
      console.log("[SafePlayAI] 🔄 URL CHANGED! Cancelling ongoing scan and resetting...");
      
      // Cancel any ongoing scan
      if (currentScanAbortController) {
        currentScanAbortController.abort();
        console.log("[SafePlayAI] ⏹️ Cancelled previous page scan");
      }
      
      // Create new abort controller for this page
      currentScanAbortController = new AbortController();
      
      // Reset state
      chatContainers = [];
      checkedTexts = new Set();
      toxicTexts = new Set();
      lastURL = currentURL;
      lastInputSignature = '';
      isScanning = false; // Reset scanning flag
      
      // Remove all existing toxic badges from previous page
      document.querySelectorAll('.safeplay-toxic').forEach(el => el.remove());
      
      // Update stats after URL change
      updateStats();
    }
    
    if (isScanning) {
      console.log("[SafePlayAI] ⏳ Already scanning, skipping...");
      return;
    }
    
    // Create abort controller if not exists
    if (!currentScanAbortController) {
      currentScanAbortController = new AbortController();
    }
    
    isScanning = true;
    const abortSignal = currentScanAbortController.signal;
    
    console.log("[SafePlayAI] ───────────────────────────────────────────────────");
    console.log("[SafePlayAI] 🔄 PERIODIC SCAN");
    console.log("[SafePlayAI] URL:", currentURL);
    console.log("[SafePlayAI] Current containers:", chatContainers.length);
    
    // Always scan the entire page (primary method)
    // Chat container detection is optional/auxiliary
    await scanAllContainers();
    
    // Optionally try to find chat containers for specialized monitoring
    const inputsChanged = currentInputSig !== lastInputSignature;
    if (inputsChanged) {
      console.log("[SafePlayAI] 🔄 Input elements changed! Re-finding chat containers...");
      lastInputSignature = currentInputSig;
      
      // Check if existing containers still valid
      const validContainers = chatContainers.filter(c => document.body.contains(c));
      if (validContainers.length !== chatContainers.length) {
        console.log("[SafePlayAI] 📦 Some containers removed from DOM");
        chatContainers = validContainers;
      }
      
      // Find new containers (optional - page scanning is primary)
      const newContainers = await findChatContainers();
      
      // Add new containers (avoid duplicates)
      for (const container of newContainers) {
        if (!chatContainers.includes(container)) {
          chatContainers.push(container);
          console.log("[SafePlayAI] 📦 Added new chat container");
        }
      }
    }
    
    console.log("[SafePlayAI] ───────────────────────────────────────────────────");
    isScanning = false;
  }

  // ============================================================================
  // DEBUG API
  // ============================================================================

  window.SafePlayAI = {
    test: async (text) => {
      const result = await checkToxicity(text);
      console.log(`"${text}" → ${result ? '⚠️ TOXIC' : '✅ Safe'}`);
      return result;
    },
    
    scan: () => mainScan(),
    
    status: () => {
      console.log("Chat containers:", chatContainers.length);
      console.log("Toxic texts:", [...toxicTexts]);
      console.log("Checked:", checkedTexts.size);
      console.log("Last URL:", lastURL);
      chatContainers.forEach((c, i) => {
        console.log(`Container ${i+1}:`, c.tagName, c.className?.substring(0, 50));
        console.log("  Element:", c);
      });
    },
    
    reset: () => {
      chatContainers = [];
      toxicTexts = new Set();
      checkedTexts = new Set();
      lastInputSignature = '';
      lastURL = '';
      document.querySelectorAll('.safeplay-toxic').forEach(el => el.remove());
      console.log("[SafePlayAI] 🔄 Reset complete");
      mainScan();
    },
    
    containers: () => chatContainers
  };

  // ============================================================================
  // START
  // ============================================================================

  console.log("[SafePlayAI] 🚀 Starting immediately...");
  console.log("[SafePlayAI] 💡 Commands: SafePlayAI.scan(), SafePlayAI.status(), SafePlayAI.reset(), SafePlayAI.test('text')");
  
  // Initialize immediately
  lastURL = window.location.href;
  currentScanAbortController = new AbortController();
  
  // Load stats from storage
  chrome.storage.local.get(['safeplayai_stats', 'safeplayai_last_date'], function(result) {
    if (result.safeplayai_stats) {
      pagesScanned = result.safeplayai_stats.pagesScanned || 0;
      incidentsToday = result.safeplayai_stats.incidentsToday || 0;
    }
    
    // Reset daily stats if new day
    const today = new Date().toDateString();
    if (result.safeplayai_last_date !== today) {
      incidentsToday = 0;
      pagesScanned = 0;
      chrome.storage.local.set({
        safeplayai_last_date: today,
        safeplayai_stats: { pagesScanned: 0, incidentsToday: 0 }
      });
    }
    
    updateStats();
  });
  
  // Start initial scan immediately
  mainScan();
  
  // Monitor for URL changes (for SPA navigation) - FASTER CHECKING
  let urlCheckInterval = setInterval(() => {
    const currentURL = window.location.href;
    if (currentURL !== lastURL && lastURL !== '') {
      console.log("[SafePlayAI] 🔄 URL change detected via interval check");
      // Cancel ongoing scan
      if (currentScanAbortController) {
        currentScanAbortController.abort();
      }
      // Reset and trigger new scan
      lastURL = currentURL;
      isScanning = false;
      mainScan();
    }
  }, 500); // Check every 500ms for faster URL change detection
  
  // Then scan every 10 seconds
  setInterval(() => {
    // Only scan if URL hasn't changed (mainScan will handle URL changes)
    if (window.location.href === lastURL && !isScanning) {
      mainScan();
    }
  }, SCAN_INTERVAL);
  console.log("[SafePlayAI] ⚡ RAPID MODE: Scanning every", SCAN_INTERVAL/1000, "seconds");

})();
