// SafePlayAI Extension - Real-time Chat Monitor for skribbl.io
console.log('[SafePlayAI] Real-time chat monitor loaded');

let incidentsToday = 0;
let pagesScanned = 0;
let isGamePage = false;
let chatObserver = null;
let processedMessages = new Set(); // Track processed messages to avoid duplicates
let lastMessageHash = '';

// Load stats from storage
async function loadStats() {
  try {
    const result = await chrome.storage.local.get(['incidentsToday', 'pagesScanned']);
    incidentsToday = result.incidentsToday || 0;
    pagesScanned = result.pagesScanned || 0;
    console.log('[SafePlayAI] Loaded stats:', { incidentsToday, pagesScanned });
  } catch (err) {
    console.log('[SafePlayAI] Failed to load stats:', err);
  }
}

// Save stats to storage
async function saveStats() {
  try {
    await chrome.storage.local.set({
      incidentsToday: incidentsToday,
      pagesScanned: pagesScanned
    });
    console.log('[SafePlayAI] Saved stats:', { incidentsToday, pagesScanned });
  } catch (err) {
    console.log('[SafePlayAI] Failed to save stats:', err);
  }
}

// Reset stats
async function resetStats() {
  incidentsToday = 0;
  pagesScanned = 0;
  processedMessages.clear();
  await saveStats();
  updatePopupStats();
  console.log('[SafePlayAI] Stats reset to 0');
}

// Detect if we're on skribbl.io
function isSkribblPage() {
  const url = window.location.href.toLowerCase();
  return url.includes('skribbl.io');
}

// Find skribbl.io chat container - target chat-content specifically
function findChatContainer() {
  console.log('[SafePlayAI] 🔍 Searching for chat container...');
  
  // First, try to find the specific chat-content div (skribbl.io structure)
  const chatContent = document.querySelector('div.chat-content, [class*="chat-content"], [class*="chatContent"]');
  if (chatContent) {
    console.log('[SafePlayAI] ✅ Found chat-content container!');
    console.log('[SafePlayAI] Container classes:', chatContent.className);
    const pCount = chatContent.querySelectorAll('p').length;
    console.log('[SafePlayAI] Found', pCount, 'paragraphs in chat-content');
    return chatContent;
  }
  
  // Look for divs with chat-like structure (contains <p> tags with <b> and <span>)
  const allDivs = document.querySelectorAll('div');
  console.log('[SafePlayAI] Checking', allDivs.length, 'divs for chat structure...');
  
  for (const div of allDivs) {
    // Check if this div has the skribbl.io chat structure: <p><b>username: </b><span>message</span></p>
    const paragraphs = div.querySelectorAll('p');
    if (paragraphs.length > 0) {
      let chatLikeCount = 0;
      paragraphs.forEach(p => {
        const hasBold = p.querySelector('b');
        const hasSpan = p.querySelector('span');
        const text = p.textContent.trim();
        if (hasBold && hasSpan && text.includes(':')) {
          chatLikeCount++;
        }
      });
      
      if (chatLikeCount >= 2) {
        console.log('[SafePlayAI] ✅ Found chat container with skribbl.io structure!');
        console.log('[SafePlayAI] Container classes:', div.className);
        console.log('[SafePlayAI] Chat-like messages:', chatLikeCount);
        return div;
      }
    }
  }
  
  // Fallback: Try common selectors, but verify they have chat structure
  const selectors = [
    '[class*="chat-content"]',
    '[class*="chatContent"]',
    'div[class*="chat"]',
    '[id*="chat"]',
    '[class*="message"]',
    '[id*="message"]',
    '[class*="log"]',
    'div[role="log"]',
    '#chat',
    '.chat'
  ];

  for (const selector of selectors) {
    const elements = document.querySelectorAll(selector);
    if (elements.length > 0) {
      console.log('[SafePlayAI] Found element with selector:', selector, 'count:', elements.length);
      // Find the one with the most chat-like structure (has <p><b><span>)
      let bestElement = null;
      let maxChatStructure = 0;
      elements.forEach(el => {
        const paragraphs = el.querySelectorAll('p');
        let chatStructureCount = 0;
        paragraphs.forEach(p => {
          const hasBold = p.querySelector('b');
          const hasSpan = p.querySelector('span');
          if (hasBold && hasSpan) {
            chatStructureCount++;
          }
        });
        if (chatStructureCount > maxChatStructure) {
          maxChatStructure = chatStructureCount;
          bestElement = el;
        }
      });
      
      if (bestElement && maxChatStructure >= 1) {
        console.log('[SafePlayAI] Using element with', maxChatStructure, 'chat-structured paragraphs');
        console.log('[SafePlayAI] Container classes:', bestElement.className);
        return bestElement;
      }
    }
  }

  // Last resort: use body but log warning
  console.log('[SafePlayAI] ⚠️ Using document.body as chat container (fallback)');
  return document.body;
}

// Extract chat messages from container (skribbl.io specific)
// Structure: <p><b>username: </b><span>message</span></p>
function extractChatMessages(container) {
  const messages = [];
  
  // Skribbl.io uses <p> tags with <b> for username and <span> for message
  const paragraphs = container.querySelectorAll('p');
  
  console.log('[SafePlayAI] Scanning', paragraphs.length, 'paragraphs for messages');
  
  paragraphs.forEach((p, index) => {
    // Check for skribbl.io structure: <p><b>username: </b><span>message</span></p>
    const boldTag = p.querySelector('b');
    const spanTag = p.querySelector('span');
    
    if (boldTag && spanTag) {
      // This is a skribbl.io chat message structure
      const usernameText = boldTag.textContent.trim();
      const messageText = spanTag.textContent.trim();
      const fullText = p.textContent.trim();
      
      // Extract username (remove colon if present)
      let username = usernameText.replace(':', '').trim();
      
      // Skip system messages
      const lowerText = fullText.toLowerCase();
      const systemPatterns = [
        'drawing now',
        'joined the room',
        'left the room',
        'the word was',
        'guessed the word',
        'is now the room owner',
        'copied room link',
        'is drawing',
        'has left',
        'has joined',
        'won the round',
        'time is up',
        'choosing a word',
        'copied room link to clipboard',
        'liked the drawing',
        'disliked the drawing'
      ];
      
      const isSystemMessage = systemPatterns.some(pattern => lowerText.includes(pattern));
      
      // Only process if it's a user message (has username and message, not system)
      if (messageText.length > 0 && !isSystemMessage && username.length > 0) {
        console.log('[SafePlayAI] Found chat message', index + 1, ':', { username, messageText, fullText });
        messages.push({
          username: username,
          messageText: messageText,
          fullText: fullText,
          element: p,
          hash: hashString(fullText)
        });
      } else if (isSystemMessage) {
        console.log('[SafePlayAI] Skipping system message:', fullText);
      }
    } else {
      // Fallback: try to extract from paragraph text directly
      const text = p.textContent.trim();
      if (text && text.length > 3) {
        const lowerText = text.toLowerCase();
        const systemPatterns = [
          'drawing now', 'joined the room', 'left the room',
          'the word was', 'guessed the word', 'is now the room owner',
          'copied room link', 'is drawing', 'has left', 'has joined',
          'round', 'points', 'won the round', 'time is up',
          'choosing a word', 'copied room link to clipboard',
          'liked the drawing', 'disliked the drawing'
        ];
        
        const isSystemMessage = systemPatterns.some(pattern => lowerText.includes(pattern));
        
        if (!isSystemMessage && text.includes(':')) {
          const parts = text.split(':');
          if (parts.length > 1) {
            const username = parts[0].trim();
            const messageText = parts.slice(1).join(':').trim();
            
            if (messageText.length > 0 && username.length > 0) {
              console.log('[SafePlayAI] Found chat message (fallback)', index + 1, ':', { username, messageText, fullText: text });
              messages.push({
                username: username,
                messageText: messageText,
                fullText: text,
                element: p,
                hash: hashString(text)
              });
            }
            }
        }
      }
    }
  });

  console.log('[SafePlayAI] Extracted', messages.length, 'chat messages');
  return messages;
}

// Simple hash function for message deduplication
function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return hash.toString();
}

// Enhanced toxicity detection - handles phrases and partial matches
function detectToxicContent(text) {
  // Multi-word phrases (checked first for accuracy)
  const toxicPhrases = [
    // Profanity phrases
    'what the fuck', 'what the hell', 'what the', 'fuck you', 'fuck off', 'fuck this', 'fuck that',
    'go fuck yourself', 'fuck yourself', 'fuck off', 'fuck that', 'fuck this',
    // Threats & hate speech
    'kill yourself', 'kill urself', 'kys', 'go die', 'i hate you', 'fuck you',
    // Predatory phrases
    'how old are you', 'where do you live', 'what\'s your address', 'whats your address',
    'can we meet', 'send me your', 'give me your number', 'what city', 'which school',
    // Gaming toxicity phrases
    'you suck', 'you\'re trash', 'youre trash', 'uninstall the game', 'delete the game',
    'you\'re garbage', 'youre garbage', 'you\'re a noob', 'youre a noob'
  ];
  
  // Single words (checked after phrases)
  const toxicWords = [
    // Profanity
    'fuck', 'shit', 'bitch', 'ass', 'dick', 'pussy', 'whore', 'slut', 'damn', 'hell',
    'crap', 'bastard', 'asshole', 'dickhead', 'cock', 'cunt',
    // Hate speech & threats
    'stfu', 'gtfo', 'die', 'nazi', 'racist', 'retard', 'fag', 'faggot',
    // Gaming toxicity
    'noob', 'trash', 'garbage', 'uninstall', 'delete', 'camping', 'camper', 
    'hacker', 'cheater', 'ez', 'easy', 'l2p', 'learn to play',
    // Bullying
    'stupid', 'idiot', 'dumb', 'worthless', 'useless', 'pathetic', 'loser', 'moron',
    // Self-harm encouragement
    'kys', 'suicide'
  ];
  
  const lowerText = text.toLowerCase().trim();
  const found = [];
  const foundMatches = new Set(); // Avoid duplicate detections
  
  // First check for phrases (more specific, higher priority)
  for (const phrase of toxicPhrases) {
    if (lowerText.includes(phrase) && !foundMatches.has(phrase)) {
      found.push({
        word: phrase,
        confidence: 0.95,
        method: 'rule-based-phrase',
        originalText: text
      });
      foundMatches.add(phrase);
    }
  }
  
  // Then check for single words (if no phrase match found)
  if (found.length === 0) {
    for (const word of toxicWords) {
      // Use word boundaries for better matching (avoid false positives)
      const wordRegex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (wordRegex.test(lowerText) && !foundMatches.has(word)) {
        found.push({
          word: word,
          confidence: 0.9,
          method: 'rule-based-word',
          originalText: text
        });
        foundMatches.add(word);
      }
    }
  }
  
  // Also check for variations and misspellings
  const variations = {
    'fuck': ['f*ck', 'f**k', 'fuk', 'fuc', 'fck'],
    'shit': ['sh*t', 's**t', 'sht', 'sit'],
    'bitch': ['b*tch', 'b**ch', 'btch', 'biatch'],
    'kill yourself': ['kys', 'kill urself', 'k y s']
  };
  
  for (const [original, variants] of Object.entries(variations)) {
    if (foundMatches.has(original)) continue; // Already found
    
    for (const variant of variants) {
      if (lowerText.includes(variant) && !foundMatches.has(original)) {
        found.push({
          word: original,
          confidence: 0.85,
          method: 'rule-based-variant',
          originalText: text,
          variant: variant
        });
        foundMatches.add(original);
        break;
      }
    }
  }
  
  return found;
}

// Report toxic incident
async function reportIncident(toxicResult) {
  try {
    if (!toxicResult || !toxicResult.originalText) {
      console.error('[SafePlayAI] ⚠️ Invalid toxicResult:', toxicResult);
      return;
    }
    
    const messageHash = hashString(toxicResult.originalText);
    
    // Avoid duplicate reports
    if (processedMessages.has(messageHash)) {
      console.log('[SafePlayAI] ⏭️ Incident already reported for:', toxicResult.originalText.substring(0, 30));
      return;
    }
    
    processedMessages.add(messageHash);
    incidentsToday++;
    
    console.log('[SafePlayAI] 🚨 TOXIC CONTENT DETECTED:', toxicResult.word);
    console.log('[SafePlayAI] Message:', toxicResult.originalText);
    console.log('[SafePlayAI] Total incidents today:', incidentsToday);
    console.log('[SafePlayAI] Element:', toxicResult.element);
    
    // Save immediately
    await saveStats();
    
    // Update popup
    updatePopupStats();
    
    // Show notification
    try {
      chrome.runtime.sendMessage({
        type: 'TOXICITY_ALERT',
        text: `Toxic content detected: "${toxicResult.word}"`,
        message: toxicResult.originalText,
        url: window.location.href
      });
    } catch (e) {
      console.error('[SafePlayAI] Error sending notification:', e);
    }

    // Visual indicator on the page - flag the toxic message in DOM
    if (toxicResult.element) {
      console.log('[SafePlayAI] 🎨 Calling highlightToxicMessage with element:', toxicResult.element);
      console.log('[SafePlayAI] Element type:', typeof toxicResult.element);
      console.log('[SafePlayAI] Element tagName:', toxicResult.element.tagName);
      highlightToxicMessage(toxicResult.element, toxicResult.originalText);
    } else {
      console.log('[SafePlayAI] ⚠️ No element provided for highlighting');
      console.log('[SafePlayAI] toxicResult keys:', Object.keys(toxicResult));
    }
  } catch (error) {
    console.error('[SafePlayAI] ❌ Error in reportIncident:', error);
    console.error('[SafePlayAI] Error stack:', error.stack);
    console.error('[SafePlayAI] toxicResult:', toxicResult);
  }
}

// Highlight toxic message on page with persistent flag
function highlightToxicMessage(element, originalText) {
  try {
    if (!element) {
      console.error('[SafePlayAI] ⚠️ Cannot highlight: element is null or undefined');
      return;
    }
    
    // Verify element is a DOM element
    if (!element.nodeType || element.nodeType !== Node.ELEMENT_NODE) {
      console.error('[SafePlayAI] ⚠️ Invalid element type:', typeof element, element);
      return;
    }
    
    // Check if already flagged
    if (element.classList && element.classList.contains('safeplayai-toxic-flagged')) {
      console.log('[SafePlayAI] ⏭️ Message already flagged, skipping');
      return; // Already flagged
    }
    
    console.log('[SafePlayAI] 🎨 Flagging toxic message in DOM...');
    console.log('[SafePlayAI] Element:', element);
    console.log('[SafePlayAI] Element tag:', element.tagName);
    console.log('[SafePlayAI] Element classes:', element.className);
    console.log('[SafePlayAI] Element text:', element.textContent?.substring(0, 50));
    console.log('[SafePlayAI] Original text:', originalText);
    
    // Add persistent class
    if (element.classList) {
      element.classList.add('safeplayai-toxic-flagged');
    }
    
    // Add visual indicator styles (red border, light red background)
    element.style.border = '2px solid #f44336';
    element.style.backgroundColor = '#ffebee';
    element.style.borderRadius = '4px';
    element.style.padding = '2px 4px';
    element.style.position = 'relative';
    element.style.margin = '2px 0';
    element.style.display = 'block'; // Ensure it's a block element
    
    // Make sure parent can contain absolutely positioned badge
    if (element.parentElement) {
      const parentPos = window.getComputedStyle(element.parentElement).position;
      if (parentPos === 'static') {
        element.parentElement.style.position = 'relative';
      }
    }
    
    // Remove existing badge if any
    const existingBadge = element.querySelector('.safeplayai-toxic-badge');
    if (existingBadge) {
      existingBadge.remove();
    }
    
    // Add toxic flag badge
    const flagBadge = document.createElement('span');
    flagBadge.className = 'safeplayai-toxic-badge';
    flagBadge.textContent = '⚠️ TOXIC';
    flagBadge.style.cssText = `
      position: absolute;
      top: -10px;
      right: -10px;
      background: #f44336;
      color: white;
      font-size: 10px;
      font-weight: bold;
      padding: 3px 8px;
      border-radius: 12px;
      z-index: 10000;
      box-shadow: 0 2px 6px rgba(244, 67, 54, 0.5);
      pointer-events: none;
      white-space: nowrap;
      border: 1px solid #d32f2f;
    `;
    
    // Insert badge
    element.appendChild(flagBadge);
    
    // Force a reflow to ensure styles are applied
    void element.offsetHeight;
    
    console.log('[SafePlayAI] ✅✅✅ Toxic message flagged in DOM! ✅✅✅');
    console.log('[SafePlayAI] Message:', originalText || element.textContent?.substring(0, 50));
    console.log('[SafePlayAI] Badge added:', flagBadge);
    console.log('[SafePlayAI] Element styles applied:', {
      border: element.style.border,
      backgroundColor: element.style.backgroundColor,
      position: element.style.position
    });
  } catch (error) {
    console.error('[SafePlayAI] ❌ Error in highlightToxicMessage:', error);
    console.error('[SafePlayAI] Error stack:', error.stack);
    console.error('[SafePlayAI] Element:', element);
    console.error('[SafePlayAI] Original text:', originalText);
  }
}

// Update popup stats
function updatePopupStats() {
  chrome.runtime.sendMessage({
    type: 'UPDATE_STATS',
    data: {
      pagesScanned: pagesScanned,
      incidentsToday: incidentsToday,
      isGamePage: isGamePage,
      enhancedDetectionActive: true
    }
  });
}

// Monitor chat in real-time using MutationObserver
function startChatMonitoring() {
  if (chatObserver) {
    console.log('[SafePlayAI] Chat monitoring already active');
    return;
  }

  console.log('[SafePlayAI] Starting real-time chat monitoring...');
  
  // Find chat container
  const chatContainer = findChatContainer();
  
  if (!chatContainer) {
    console.log('[SafePlayAI] Chat container not found, will retry...');
    // Retry after a delay (page might still be loading)
    setTimeout(() => {
      startChatMonitoring();
    }, 2000);
    return;
  }

  // Process existing messages
  const existingMessages = extractChatMessages(chatContainer);
  console.log('[SafePlayAI] Found', existingMessages.length, 'existing messages');
  
  existingMessages.forEach(msg => {
    processedMessages.add(msg.hash);
  });

  // Helper function to process a new message (defined before use)
  function processNewMessage(element) {
    // Accept P, DIV, SPAN, or any element with text
    if (!element) return;
    
    // Check if it's a valid element type
    const validTags = ['P', 'DIV', 'SPAN', 'LI'];
    if (!validTags.includes(element.tagName)) {
      // If it's not a standard element, check if it has direct text content
      const text = element.textContent?.trim() || '';
      if (text.length < 3) return;
    }
    
    // Mark as processed to avoid duplicates
    if (element.classList.contains('safeplayai-processed')) {
      return;
    }
    element.classList.add('safeplayai-processed');
    
    // Check for skribbl.io structure: <p><b>username: </b><span>message</span></p>
    const boldTag = element.querySelector('b');
    const spanTag = element.querySelector('span');
    
    let messageText = '';
    let username = '';
    let fullText = '';
    
    if (boldTag && spanTag && element.tagName === 'P') {
      // This is skribbl.io structure
      username = boldTag.textContent.replace(':', '').trim();
      messageText = spanTag.textContent.trim();
      fullText = element.textContent.trim();
    } else {
      // Fallback: extract from text content
      fullText = element.textContent?.trim() || '';
      if (fullText.includes(':')) {
        const parts = fullText.split(':');
        if (parts.length > 1) {
          username = parts[0].trim();
          messageText = parts.slice(1).join(':').trim();
        }
      } else {
        messageText = fullText;
      }
    }
    
    if (messageText.length < 1) return;
    
    console.log('[SafePlayAI] 📨 Processing message element:', fullText);
    
    // Filter out system messages
    const lowerText = fullText.toLowerCase();
    const systemPatterns = [
      'drawing now', 'joined the room', 'left the room',
      'the word was', 'guessed the word', 'is now the room owner',
      'copied room link', 'round', 'points', 'choosing a word',
      'copied room link to clipboard', 'is drawing', 'has left', 'has joined',
      'liked the drawing', 'disliked the drawing'
    ];
    
    const isSystemMessage = systemPatterns.some(pattern => lowerText.includes(pattern));
    
    if (isSystemMessage) {
      console.log('[SafePlayAI] ⏭️ Skipping system message:', fullText.substring(0, 30));
      return;
    }
    
    const hash = hashString(fullText);
    
    // Skip if already processed
    if (processedMessages.has(hash)) {
      console.log('[SafePlayAI] ⏭️ Message already processed:', fullText.substring(0, 30));
      return;
    }
    
    // Mark as processed
    processedMessages.add(hash);
    
    console.log('[SafePlayAI] ✅✅✅ NEW CHAT MESSAGE DETECTED ✅✅✅:', fullText);
    console.log('[SafePlayAI] Extracted:', { username, messageText, fullText });
    
    // Check for toxicity on the message part
    const toxicResults = detectToxicContent(messageText);
    
    if (toxicResults.length > 0) {
      console.log('[SafePlayAI] 🚨🚨🚨 TOXIC CONTENT DETECTED! 🚨🚨🚨');
      console.log('[SafePlayAI] Full message:', fullText);
      console.log('[SafePlayAI] Message part:', messageText);
      console.log('[SafePlayAI] Detected phrases:', toxicResults.map(r => r.word).join(', '));
      console.log('[SafePlayAI] Element to flag:', element);
      console.log('[SafePlayAI] Element tag:', element.tagName);
      
      toxicResults.forEach(result => {
        try {
          // Attach element and full text to result for DOM flagging
          result.element = element;
          result.originalText = fullText;
          result.messageText = messageText;
          result.username = username;
          
          console.log('[SafePlayAI] Reporting incident for:', result.word);
          console.log('[SafePlayAI] Element attached:', result.element);
          console.log('[SafePlayAI] Full text attached:', result.originalText);
          
          // Immediately flag in DOM (don't wait for async reportIncident)
          if (element && element.nodeType === Node.ELEMENT_NODE) {
            console.log('[SafePlayAI] 🎨 Immediately flagging element in DOM...');
            highlightToxicMessage(element, fullText);
          }
          
          // Report incident (async, for stats/notifications)
          reportIncident(result);
        } catch (error) {
          console.error('[SafePlayAI] ❌ Error processing toxic result:', error);
          console.error('[SafePlayAI] Result:', result);
          console.error('[SafePlayAI] Element:', element);
        }
      });
    } else {
      console.log('[SafePlayAI] ✅ Message is clean:', messageText);
    }
  }

  // Set up MutationObserver to watch for new messages
  chatObserver = new MutationObserver((mutations) => {
    console.log('[SafePlayAI] 🔄 MutationObserver triggered, mutations:', mutations.length);
    
    let totalAddedNodes = 0;
    mutations.forEach((mutation) => {
      if (mutation.addedNodes.length > 0) {
        totalAddedNodes += mutation.addedNodes.length;
        console.log('[SafePlayAI] 📝 Mutation added', mutation.addedNodes.length, 'nodes. Type:', mutation.type);
      }
    });
    
    if (totalAddedNodes > 0) {
      console.log('[SafePlayAI] 📝 Total added nodes across all mutations:', totalAddedNodes);
    }
    
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        // Handle both direct elements and text nodes
        if (node.nodeType === Node.ELEMENT_NODE) {
          console.log('[SafePlayAI] 📝 Processing added node:', node.tagName, node.className);
          
          // Check if this is a <p> tag (skribbl.io chat messages are in <p> tags)
          if (node.tagName === 'P') {
            // Check for skribbl.io structure: <p><b>username: </b><span>message</span></p>
            const boldTag = node.querySelector('b');
            const spanTag = node.querySelector('span');
            if (boldTag && spanTag) {
              console.log('[SafePlayAI] 📝 Found skribbl.io message structure in <p> tag');
              processNewMessage(node);
            } else {
              // Fallback: check if it has colon (username: message format)
              const text = node.textContent?.trim() || '';
              if (text.length > 3 && text.includes(':')) {
                console.log('[SafePlayAI] 📝 Found message <p> tag with colon:', text.substring(0, 50));
                processNewMessage(node);
              }
            }
          }
          // Check if it contains message elements
          else if (node.querySelectorAll) {
            // Check for paragraphs with skribbl.io structure
            const paragraphs = node.querySelectorAll('p');
            if (paragraphs.length > 0) {
              console.log('[SafePlayAI] Found', paragraphs.length, 'paragraphs in added node');
              paragraphs.forEach(p => {
                if (!p.classList.contains('safeplayai-processed')) {
                  const boldTag = p.querySelector('b');
                  const spanTag = p.querySelector('span');
                  if (boldTag && spanTag) {
                    console.log('[SafePlayAI] 📝 Processing skribbl.io message from added node');
                    processNewMessage(p);
                  } else {
                    const text = p.textContent?.trim() || '';
                    if (text.length > 3 && text.includes(':')) {
                      console.log('[SafePlayAI] 📝 Processing paragraph from added node:', text.substring(0, 50));
                      processNewMessage(p);
                    }
                  }
                }
              });
            }
          }
        } else if (node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent?.trim() || '';
          if (text.length > 3) {
            console.log('[SafePlayAI] 📝 Found text node:', text.substring(0, 50));
            // Try to find parent element
            if (node.parentElement) {
              processNewMessage(node.parentElement);
            }
          }
        }
      });
    });
    
    // Also check all paragraphs in container for any new ones (backup check)
    const allParagraphs = chatContainer.querySelectorAll('p');
    console.log('[SafePlayAI] 🔄 MutationObserver backup: Checking', allParagraphs.length, 'total paragraphs');
    allParagraphs.forEach((p, index) => {
      if (!p.classList.contains('safeplayai-processed')) {
        // Check for skribbl.io structure first
        const boldTag = p.querySelector('b');
        const spanTag = p.querySelector('span');
        
        if (boldTag && spanTag) {
          // This is a skribbl.io message
          const fullText = p.textContent.trim();
          const lowerText = fullText.toLowerCase();
          const isSystem = lowerText.includes('drawing now') || 
                          lowerText.includes('joined the room') ||
                          lowerText.includes('left the room') ||
                          lowerText.includes('the word was') ||
                          lowerText.includes('guessed the word') ||
                          lowerText.includes('liked the drawing') ||
                          lowerText.includes('disliked the drawing');
          if (!isSystem) {
            console.log('[SafePlayAI] 🔄 MutationObserver found unprocessed skribbl.io message #' + index + ':', fullText.substring(0, 50));
            processNewMessage(p);
          }
        } else {
          // Fallback: check text content
          const text = p.textContent.trim();
          if (text.length > 3 && text.includes(':')) {
            const lowerText = text.toLowerCase();
            const isSystem = lowerText.includes('drawing now') || 
                            lowerText.includes('joined the room') ||
                            lowerText.includes('left the room') ||
                            lowerText.includes('the word was');
            if (!isSystem) {
              console.log('[SafePlayAI] 🔄 MutationObserver found unprocessed paragraph #' + index + ':', text.substring(0, 50));
              processNewMessage(p);
            }
          }
        }
      }
    });
  });

  // Start observing with comprehensive options
  chatObserver.observe(chatContainer, {
    childList: true,      // Watch for added/removed child nodes
    subtree: true,        // Watch all descendants, not just direct children
    characterData: true,  // Watch for text changes
    attributes: false,    // Don't need attribute changes
    attributeOldValue: false
  });
  
  console.log('[SafePlayAI] 👀 MutationObserver configured with:', {
    childList: true,
    subtree: true,
    characterData: true,
    container: chatContainer.tagName,
    containerClasses: chatContainer.className
  });
  
  // Also set up a periodic check as backup (every 1 second - more aggressive)
  const backupCheckInterval = setInterval(() => {
    console.log('[SafePlayAI] 🔄 Running periodic backup check...');
    const allParagraphs = chatContainer.querySelectorAll('p');
    console.log('[SafePlayAI] Found', allParagraphs.length, 'total paragraphs in container');
    
    let foundNew = false;
    allParagraphs.forEach((p, index) => {
      const isProcessed = p.classList.contains('safeplayai-processed');
      
      if (!isProcessed) {
        // Check for skribbl.io structure: <p><b>username: </b><span>message</span></p>
        const boldTag = p.querySelector('b');
        const spanTag = p.querySelector('span');
        
        if (boldTag && spanTag) {
          // This is a skribbl.io message structure
          const fullText = p.textContent.trim();
          const lowerText = fullText.toLowerCase();
          const isSystem = lowerText.includes('drawing now') || 
                          lowerText.includes('joined the room') ||
                          lowerText.includes('left the room') ||
                          lowerText.includes('the word was') ||
                          lowerText.includes('guessed the word') ||
                          lowerText.includes('liked the drawing') ||
                          lowerText.includes('disliked the drawing');
          
          if (!isSystem) {
            const messageText = spanTag.textContent.trim();
            if (messageText.length > 0) {
              console.log('[SafePlayAI] 🔄 Backup check found unprocessed skribbl.io message:', fullText.substring(0, 50));
              console.log('[SafePlayAI] Paragraph index:', index, 'Message:', messageText);
              foundNew = true;
              processNewMessage(p);
            }
          }
        } else {
          // Fallback: check text content
          const text = p.textContent.trim();
          if (text.length > 3 && text.includes(':')) {
            const lowerText = text.toLowerCase();
            const isSystem = lowerText.includes('drawing now') || 
                            lowerText.includes('joined the room') ||
                            lowerText.includes('left the room') ||
                            lowerText.includes('the word was') ||
                            lowerText.includes('guessed the word');
            
            if (!isSystem) {
              console.log('[SafePlayAI] 🔄 Backup check found unprocessed paragraph:', text.substring(0, 50));
              foundNew = true;
              processNewMessage(p);
            }
          }
        }
      }
    });
    
    if (!foundNew) {
      console.log('[SafePlayAI] 🔄 Periodic check: No new messages found (checked', allParagraphs.length, 'paragraphs)');
    }
  }, 1000); // Check every 1 second instead of 2
  
  // Store interval ID for cleanup
  chatObserver._backupInterval = backupCheckInterval;

  console.log('[SafePlayAI] ✅ Real-time chat monitoring active');
  pagesScanned++;
  isGamePage = true;
  updatePopupStats();
}

// Stop chat monitoring
function stopChatMonitoring() {
  if (chatObserver) {
    chatObserver.disconnect();
    if (chatObserver._backupInterval) {
      clearInterval(chatObserver._backupInterval);
    }
    chatObserver = null;
    console.log('[SafePlayAI] Chat monitoring stopped');
  }
}

// Initialize extension
async function initialize() {
  console.log('[SafePlayAI] Initializing for skribbl.io...');
  
  // Load stats
  await loadStats();
  
  // Check if we're on skribbl.io
  if (isSkribblPage()) {
    console.log('[SafePlayAI] skribbl.io detected!');
    isGamePage = true;
    
    // Wait for page to load, then start monitoring
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        setTimeout(startChatMonitoring, 1000);
      });
    } else {
      setTimeout(startChatMonitoring, 1000);
    }
    
    // Also monitor for navigation (SPA)
    let lastUrl = location.href;
    new MutationObserver(() => {
      const url = location.href;
      if (url !== lastUrl) {
        lastUrl = url;
        console.log('[SafePlayAI] Page navigation detected, restarting monitoring...');
        stopChatMonitoring();
        processedMessages.clear();
        setTimeout(startChatMonitoring, 1000);
      }
    }).observe(document, { subtree: true, childList: true });
    
  } else {
    console.log('[SafePlayAI] Not on skribbl.io, monitoring disabled');
    isGamePage = false;
  }
  
  updatePopupStats();
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[SafePlayAI] Received message:', message);
  
  if (message.type === 'GET_STATS') {
    isGamePage = isSkribblPage();
    updatePopupStats();
    
    sendResponse({
      data: {
        pagesScanned: pagesScanned,
        incidentsToday: incidentsToday,
        isGamePage: isGamePage,
        enhancedDetectionActive: true
      }
    });
    return true;
  }
  
  if (message.type === 'RESTART_MONITORING') {
    stopChatMonitoring();
    processedMessages.clear();
    setTimeout(startChatMonitoring, 500);
    sendResponse({ success: true });
    return true;
  }
});

// Start the extension
initialize();

// TEST FUNCTIONS
window.testDetection = function(testText) {
  console.log('[SafePlayAI Test] Testing with:', testText);
  const results = detectToxicContent(testText);
  console.log('[SafePlayAI Test] Results:', results);
  return results;
};

window.simulateIncident = async function(testText) {
  console.log('[SafePlayAI Test] Simulating incident with:', testText);
  const results = detectToxicContent(testText);
  if (results.length > 0) {
    results[0].element = document.body;
    await reportIncident(results[0]);
    console.log('[SafePlayAI Test] ✅ Incident simulated!');
  } else {
    console.log('[SafePlayAI Test] ❌ No toxic content found');
  }
};

window.resetStats = async function() {
  await resetStats();
  console.log('[SafePlayAI Test] Stats reset to 0');
};

window.restartMonitoring = function() {
  stopChatMonitoring();
  processedMessages.clear();
  setTimeout(startChatMonitoring, 500);
  console.log('[SafePlayAI Test] Monitoring restarted');
};

console.log('[SafePlayAI] Test functions available:');
console.log('  - testDetection("text") - Test detection');
console.log('  - simulateIncident("text") - Simulate incident');
console.log('  - resetStats() - Reset stats to 0');
console.log('  - restartMonitoring() - Restart chat monitoring');


