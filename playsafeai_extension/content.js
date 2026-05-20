// SentryPulse AI Extension - Universal Real-time Chat Monitor for Online Games
console.log('[SentryPulseAI] Universal chat monitor loaded');

let incidentsToday = 0;
let pagesScanned = 0;
let isGamePage = false;
let chatObserver = null;
let processedMessages = new Set();
let currentGame = null;
let chatContainer = null;

// ============================================================================
// GAME DETECTION SYSTEM
// ============================================================================

const GAME_PATTERNS = {
  skribbl: {
    name: 'skribbl.io',
    urlPatterns: ['skribbl.io'],
    chatContainerSelectors: [
      'div.chat-content',
      '[class*="chat-content"]',
      '[class*="chatContent"]'
    ],
    messageStructure: {
      type: 'structured', // structured, text-based, list-based
      containerTag: 'p',
      usernameSelector: 'b',
      messageSelector: 'span',
      separator: ':'
    },
    systemMessagePatterns: [
      'drawing now', 'joined the room', 'left the room',
      'the word was', 'guessed the word', 'liked the drawing', 'disliked the drawing'
    ]
  },
  gartic: {
    name: 'Gartic.io',
    urlPatterns: ['gartic.io'],
    chatContainerSelectors: [
      // Gartic.io CHAT section - messages are in div.scrollElements with individual div.msg elements
      'div#answer div.scrollElements', // Primary: container with all messages
      'div#answer div[class*="scrollElements"]', // Fallback
      'div#answer div[class*="scroll"]', // CHAT scroll container
      'div#answer', // Fallback to answer container
      'div.scrollElements', // Direct scrollElements element
      'div[class*="scrollElements"]', // Any scrollElements container
      '[class*="chat" i]', // Case-insensitive chat
      '[id*="chat" i]', // Case-insensitive chat ID
      'div[role="log"]'
    ],
    messageStructure: {
      type: 'structured', // Messages are in individual div.msg elements
      containerTag: 'div',
      messageClass: 'msg', // Each message has class="msg"
      usernameSelector: 'strong', // Username is in <strong> tag
      messageSelector: null, // Message text is after the <strong> tag (text node)
      separator: null // No separator, structured format
    },
    systemMessagePatterns: [
      'turn of', 'the answer was', 'interval', 'hit!', 'joined', 'left',
      'started drawing', 'guessed', 'is drawing', 'has joined', 'has left',
      'round', 'points', 'started', 'finished', 'time', 'winner'
    ]
  },
  roblox: {
    name: 'Roblox',
    urlPatterns: ['roblox.com'],
    chatContainerSelectors: [
      '[class*="chat"]',
      '[id*="chat"]',
      '[data-testid*="chat"]',
      'div[role="log"]'
    ],
    messageStructure: {
      type: 'text-based',
      containerTag: 'div',
      separator: ':'
    },
    systemMessagePatterns: [
      'joined', 'left', 'kicked', 'banned'
    ]
  },
  discord: {
    name: 'Discord',
    urlPatterns: ['discord.com'],
    chatContainerSelectors: [
      '[class*="messageGroup"]',
      '[class*="messages"]',
      '[id*="messages"]'
    ],
    messageStructure: {
      type: 'structured',
      containerTag: 'div',
      usernameSelector: '[class*="username"]',
      messageSelector: '[class*="messageContent"]'
    },
    systemMessagePatterns: [
      'pinned', 'joined', 'left', 'started'
    ]
  },
  amongus: {
    name: 'Among Us',
    urlPatterns: ['among.us', 'amongusgame.com'],
    chatContainerSelectors: [
      '[class*="chat"]',
      '[id*="chat"]',
      '[class*="message"]'
    ],
    messageStructure: {
      type: 'text-based',
      containerTag: 'div',
      separator: ':'
    },
    systemMessagePatterns: [
      'joined', 'left', 'voted', 'ejected'
    ]
  },
  generic: {
    name: 'Generic Game',
    urlPatterns: [],
    chatContainerSelectors: [
      '[class*="chat"]',
      '[id*="chat"]',
      '[class*="message"]',
      '[id*="message"]',
      'div[role="log"]',
      '[aria-label*="chat" i]',
      '[aria-label*="message" i]'
    ],
    messageStructure: {
      type: 'text-based',
      containerTag: '*',
      separator: ':'
    },
    systemMessagePatterns: []
  }
};

// Detect current game
function detectGame() {
  const url = window.location.href.toLowerCase();
  const hostname = window.location.hostname.toLowerCase();
  
  for (const [key, game] of Object.entries(GAME_PATTERNS)) {
    if (key === 'generic') continue; // Skip generic, use as fallback
    
    for (const pattern of game.urlPatterns) {
      if (url.includes(pattern) || hostname.includes(pattern)) {
        console.log(`[SafePlayAI] 🎮 Detected game: ${game.name}`);
        return { key, ...game };
      }
    }
  }
  
  // Try to detect by page structure
  const detected = detectGameByStructure();
  if (detected) {
    console.log(`[SafePlayAI] 🎮 Detected game by structure: ${detected.name}`);
    return detected;
  }
  
  // Fallback to generic
  console.log('[SafePlayAI] 🎮 Using generic game detection');
  return { key: 'generic', ...GAME_PATTERNS.generic };
}

// Detect game by DOM structure
function detectGameByStructure() {
  // Check for skribbl.io structure
  if (document.querySelector('div.chat-content p b span')) {
    return { key: 'skribbl', ...GAME_PATTERNS.skribbl };
  }
  
  // Check for gartic.io structure (similar to skribbl but might use different classes)
  const garticChat = document.querySelector('[class*="chat"]') || 
                     document.querySelector('[id*="chat"]') ||
                     document.querySelector('[class*="message"]');
  if (garticChat && window.location.hostname.includes('gartic')) {
    return { key: 'gartic', ...GAME_PATTERNS.gartic };
  }
  
  // Check for Discord structure
  if (document.querySelector('[class*="messageGroup"]')) {
    return { key: 'discord', ...GAME_PATTERNS.discord };
  }
  
  return null;
}

// ============================================================================
// CHAT CONTAINER FINDER (Multiple Strategies)
// ============================================================================

async function findChatContainer(game) {
  console.log('[SafePlayAI] 🔍 Searching for chat container...');
  
  // Strategy 0: If messageClass is specified, find containers with those elements directly
  const structure = game.messageStructure;
  if (structure.messageClass) {
    // First, try to find div.scrollElements directly (most specific for Gartic.io)
    // Try multiple selectors to find the right one
    let scrollElements = null;
    const selectors = [
      'div.scrollElements',
      'div[class*="scrollElements"]',
      'div#answer div.scrollElements',
      'div.scroll div.scrollElements'
    ];
    
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        const count = element.querySelectorAll(`.${structure.messageClass}, [class*="${structure.messageClass}"]`).length;
        console.log(`[SafePlayAI] 🔍 Checking ${selector}: found ${count} messages`);
        if (count >= 2) {
          console.log(`[SafePlayAI] ✅ Found chat container (${selector}): ${count} messages found`);
          return element;
        }
        // Keep the one with most messages even if < 2 (might be loading)
        if (!scrollElements || count > (scrollElements._count || 0)) {
          scrollElements = element;
          scrollElements._count = count;
        }
      }
    }
    
    if (scrollElements && scrollElements._count > 0) {
      console.log(`[SafePlayAI] ⚠️ div.scrollElements found but only has ${scrollElements._count} messages, continuing search...`);
    } else {
      console.log('[SafePlayAI] ⚠️ div.scrollElements not found, trying other methods...');
    }
    
    // Fallback: Find the most common parent that contains most messages
    const messageElements = document.querySelectorAll(`.${structure.messageClass}, [class*="${structure.messageClass}"]`);
    if (messageElements.length > 0) {
      // Find the most common parent that contains most messages
      const parentCounts = new Map();
      messageElements.forEach(el => {
        let parent = el.parentElement;
        // Check up to 5 levels up
        for (let i = 0; i < 5 && parent; i++) {
          if (parent && parent !== document.body && parent !== document.documentElement) {
            const count = parent.querySelectorAll(`.${structure.messageClass}, [class*="${structure.messageClass}"]`).length;
            if (count >= 2) {
              const current = parentCounts.get(parent) || 0;
              parentCounts.set(parent, Math.max(current, count));
            }
          }
          parent = parent.parentElement;
        }
      });
      
      // Find the container with the most messages
      let bestContainer = null;
      let maxCount = 0;
      parentCounts.forEach((count, container) => {
        // Log all potential containers for debugging
        const className = container.className || container.id || 'unknown';
        console.log(`[SafePlayAI] 🔍 Potential container (${className}): ${count} messages`);
        if (count > maxCount) {
          maxCount = count;
          bestContainer = container;
        }
      });
      
      if (bestContainer && maxCount >= 2) {
        const className = bestContainer.className || bestContainer.id || 'unknown';
        console.log(`[SafePlayAI] ✅ Found chat container by messageClass (${className}): ${maxCount} messages found`);
        // Double-check: if we found a container but div.scrollElements exists and has more messages, use that instead
        if (scrollElements) {
          const scrollCount = scrollElements.querySelectorAll(`.${structure.messageClass}, [class*="${structure.messageClass}"]`).length;
          console.log(`[SafePlayAI] 🔍 Re-checking div.scrollElements: ${scrollCount} messages`);
          if (scrollCount > maxCount) {
            console.log(`[SafePlayAI] 🔄 Switching to div.scrollElements (${scrollCount} > ${maxCount} messages)`);
            return scrollElements;
          }
        }
        return bestContainer;
      }
    }
  }
  
  // Strategy 1: Try game-specific selectors
  for (const selector of game.chatContainerSelectors) {
    try {
      const element = document.querySelector(selector);
      if (element) {
        const messageCount = countChatMessages(element, game);
        if (messageCount > 0) {
          console.log(`[SafePlayAI] ✅ Found chat container with selector: ${selector} (${messageCount} messages)`);
          return element;
        } else {
          console.log(`[SafePlayAI] ⚠️ Selector found element but no messages: ${selector}`);
        }
      }
    } catch (e) {
      console.log(`[SafePlayAI] Selector failed: ${selector}`, e);
    }
  }
  
  // Strategy 2: Find by structure (look for containers with message-like elements)
  const structureContainer = findContainerByStructure(game);
  if (structureContainer) {
    console.log('[SafePlayAI] ✅ Found chat container by structure');
    return structureContainer;
  }
  
  // Strategy 3: Find by text patterns (look for containers with chat-like text)
  const patternContainer = findContainerByTextPatterns(game);
  if (patternContainer) {
    console.log('[SafePlayAI] ✅ Found chat container by text patterns');
    return patternContainer;
  }
  
  // Strategy 4: Fallback - use body but log warning
  console.log('[SafePlayAI] ⚠️ Using document.body as chat container (fallback)');
  return document.body;
}

// Count chat messages in a container
function countChatMessages(container, game) {
  const structure = game.messageStructure;
  const messages = extractChatMessages(container, game);
  return messages.length;
}

// Find container by DOM structure
function findContainerByStructure(game) {
  const structure = game.messageStructure;
  
  // Strategy 1: If messageClass is specified, find containers with those elements
  if (structure.messageClass) {
    const messageElements = document.querySelectorAll(`.${structure.messageClass}, [class*="${structure.messageClass}"]`);
    if (messageElements.length > 0) {
      // Find the common parent container
      const containers = new Set();
      messageElements.forEach(el => {
        let parent = el.parentElement;
        // Go up a few levels to find the actual chat container
        for (let i = 0; i < 3 && parent; i++) {
          if (parent && parent !== document.body && parent !== document.documentElement) {
            containers.add(parent);
          }
          parent = parent.parentElement;
        }
      });
      
      // Find the container with the most message elements
      let bestContainer = null;
      let maxCount = 0;
      containers.forEach(container => {
        const count = container.querySelectorAll(`.${structure.messageClass}, [class*="${structure.messageClass}"]`).length;
        if (count > maxCount && count >= 2) {
          maxCount = count;
          bestContainer = container;
        }
      });
      
      if (bestContainer) {
        console.log(`[SafePlayAI] Found container by messageClass with ${maxCount} messages`);
        return bestContainer;
      }
    }
  }
  
  // Strategy 2: Find containers with structured message elements
  const containerTag = structure.containerTag === '*' ? '*' : structure.containerTag;
  const allContainers = document.querySelectorAll('div, section, article, main, aside');
  
  for (const container of allContainers) {
    // Check if container has message-like elements
    let messageElements = [];
    
    if (containerTag === '*') {
      messageElements = Array.from(container.querySelectorAll('p, div, span, li'));
    } else {
      messageElements = Array.from(container.querySelectorAll(containerTag));
    }
    
    // Filter for elements that look like messages
    const chatLikeElements = messageElements.filter(el => {
      const text = el.textContent?.trim() || '';
      if (text.length < 3 || text.length > 500) return false;
      
      // Check for username:message pattern
      if (structure.separator && text.includes(structure.separator)) {
        return true;
      }
      
      // Check for structured messages (has username selector - messageSelector is optional)
      if (structure.type === 'structured' && structure.usernameSelector) {
        const hasUsername = el.querySelector(structure.usernameSelector);
        if (hasUsername) {
          // If messageSelector is specified, check for it too
          if (structure.messageSelector) {
            const hasMessage = el.querySelector(structure.messageSelector);
            return hasMessage !== null;
          }
          // Otherwise, just having a username is enough (message is text node)
          return true;
        }
      }
      
      return false;
    });
    
    if (chatLikeElements.length >= 2) {
      console.log(`[SafePlayAI] Found container with ${chatLikeElements.length} chat-like elements`);
      return container;
    }
  }
  
  return null;
}

// Find container by text patterns
function findContainerByTextPatterns(game) {
  // Look for containers with multiple lines of text that look like chat
  const allDivs = Array.from(document.querySelectorAll('div'));
  
  for (const div of allDivs) {
    const text = div.textContent || '';
    const lines = text.split('\n').filter(line => line.trim().length > 0);
    
    // Check if it has multiple lines with colon separators (username: message)
    const chatLikeLines = lines.filter(line => {
      const trimmed = line.trim();
      return trimmed.includes(':') && trimmed.length > 5 && trimmed.length < 200;
    });
    
    if (chatLikeLines.length >= 3) {
      console.log(`[SafePlayAI] Found container with ${chatLikeLines.length} chat-like lines`);
      return div;
    }
  }
  
  return null;
}

// ============================================================================
// MESSAGE EXTRACTION (Multiple Strategies)
// ============================================================================

function extractChatMessages(container, game) {
  const messages = [];
  const structure = game.messageStructure;
  
  console.log(`[SafePlayAI] 🔍 Extracting messages (type: ${structure.type})...`);
  
  if (structure.type === 'structured') {
    messages.push(...extractStructuredMessages(container, game));
  } else if (structure.type === 'concatenated-text') {
    messages.push(...extractConcatenatedTextMessages(container, game));
  } else {
    messages.push(...extractTextBasedMessages(container, game));
  }
  
  console.log(`[SafePlayAI] 📝 Extracted ${messages.length} raw messages`);
  
  // Filter out system messages
  const filtered = messages.filter(msg => {
    const isSystem = isSystemMessage(msg.fullText, game);
    if (isSystem) {
      console.log(`[SafePlayAI] ⏭️ Filtered system message: "${msg.fullText.substring(0, 50)}"`);
    } else {
      console.log(`[SafePlayAI] ✅✅✅ NEW CHAT MESSAGE DETECTED ✅✅✅: "${msg.fullText.substring(0, 100)}"`);
      console.log(`[SafePlayAI]   Username: "${msg.username}", Message: "${msg.messageText}"`);
    }
    return !isSystem;
  });
  
  console.log(`[SafePlayAI] 📊 After filtering: ${filtered.length} user messages`);
  return filtered;
}

// Extract messages from structured DOM (e.g., skribbl.io: <p><b>username</b><span>message</span></p>)
function extractStructuredMessages(container, game) {
  const messages = [];
  const structure = game.messageStructure;
  const usernameSelector = structure.usernameSelector;
  const messageSelector = structure.messageSelector;
  
  // If messageClass is specified (e.g., gartic.io uses class="msg"), use it first
  let messageElements = [];
  if (structure.messageClass) {
    // Try exact class match first
    messageElements = Array.from(container.querySelectorAll(`.${structure.messageClass}`));
    console.log(`[SafePlayAI] 🔍 Found ${messageElements.length} elements with class="${structure.messageClass}"`);
    // If no exact match, try partial class match
    if (messageElements.length === 0) {
      messageElements = Array.from(container.querySelectorAll(`[class*="${structure.messageClass}"]`));
      console.log(`[SafePlayAI] 🔍 Found ${messageElements.length} elements with class*="${structure.messageClass}"`);
    }
  } else {
    // Fallback to containerTag
    const containerTag = structure.containerTag === '*' ? 'p, div, span, li' : structure.containerTag;
    messageElements = Array.from(container.querySelectorAll(containerTag));
    console.log(`[SafePlayAI] 🔍 Found ${messageElements.length} elements with tag "${containerTag}"`);
  }
  
  messageElements.forEach((element, index) => {
    let username = '';
    let messageText = '';
    let fullText = element.textContent?.trim() || '';
    
    if (index < 5) console.log(`[SafePlayAI] 🔍 Processing structured element ${index}: "${fullText.substring(0, 50)}"`);
    
    if (usernameSelector && messageSelector) {
      // Structured: has separate username and message elements
      const usernameEl = element.querySelector(usernameSelector);
      const messageEl = element.querySelector(messageSelector);
      
      if (usernameEl && messageEl) {
        username = usernameEl.textContent?.trim() || '';
        messageText = messageEl.textContent?.trim() || '';
        fullText = element.textContent?.trim() || '';
        
        // Remove separator from username if present
        if (structure.separator) {
          username = username.replace(structure.separator, '').trim();
        }
      }
    } else if (usernameSelector && !messageSelector) {
      // Special case: username in selector, message is text node after it (e.g., Gartic.io)
      const usernameEl = element.querySelector(usernameSelector);
      
      if (usernameEl) {
        username = usernameEl.textContent?.trim() || '';
        
        // Get all text nodes in the element
        const walker = document.createTreeWalker(
          element,
          NodeFilter.SHOW_TEXT,
          null,
          false
        );
        
        let textNodes = [];
        let node;
        while ((node = walker.nextNode())) {
          // Skip text nodes that are inside the username element
          if (!usernameEl.contains(node)) {
            textNodes.push(node.textContent);
          }
        }
        
        // Join all text nodes after the username
        messageText = textNodes.join(' ').trim();
        fullText = element.textContent?.trim() || '';
        
        // If messageText is empty, try getting text after username element
        if (!messageText) {
          // Clone the element and remove the username element to get remaining text
          const clone = element.cloneNode(true);
          const cloneUsernameEl = clone.querySelector(usernameSelector);
          if (cloneUsernameEl) {
            cloneUsernameEl.remove();
            messageText = clone.textContent?.trim() || '';
          }
        }
      } else {
        // No username element found - might be a system message or message without username
        // Try to extract from full text (e.g., "NICKNAME hit!" or "The answer was: pumpkin")
        // For now, treat entire text as message if no username found
        messageText = fullText;
        username = '';
      }
    } else if (structure.separator && fullText.includes(structure.separator)) {
      // Fallback: extract from text with separator
      const parts = fullText.split(structure.separator);
      if (parts.length > 1) {
        username = parts[0].trim();
        messageText = parts.slice(1).join(structure.separator).trim();
      }
    }
    
    if (messageText.length > 0 && fullText.length > 0) {
      const msgObj = {
        username: username,
        messageText: messageText,
        fullText: fullText,
        element: element,
        hash: hashString(fullText)
      };
      messages.push(msgObj);
      if (index < 5) {
        console.log(`[SafePlayAI] ✅ Added structured message ${index}: username="${username}", message="${messageText.substring(0, 30)}"`);
      }
    } else {
      if (index < 5) {
        console.log(`[SafePlayAI] ⏭️ Skipping structured element ${index}: username="${username}", messageText="${messageText}"`);
      }
    }
  });
  
  console.log(`[SafePlayAI] 📦 Total structured messages extracted: ${messages.length}`);
  return messages;
}

// Extract messages from concatenated text (e.g., Gartic.io: all messages in one text node)
function extractConcatenatedTextMessages(container, game) {
  const messages = [];
  
  // Get the main text content from the container
  const fullText = container.textContent?.trim() || '';
  console.log(`[SafePlayAI] 🔍 Parsing concatenated text (${fullText.length} chars): "${fullText.substring(0, 100)}..."`);
  
  if (!fullText || fullText.length < 3) {
    return messages;
  }
  
  // Pattern to detect usernames:
  // 1. "User####" (User followed by numbers)
  // 2. Capitalized names (2-3 words, each starting with capital)
  // 3. Single capitalized word followed by message
  
  // Split by username patterns
  // Match: "User####" or "Name Name" (2-3 capitalized words)
  const usernamePattern = /(User\d+|([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}))/g;
  
  // Find all potential username positions
  const matches = [];
  let match;
  while ((match = usernamePattern.exec(fullText)) !== null) {
    matches.push({
      index: match.index,
      username: match[0],
      fullMatch: match[0]
    });
  }
  
  console.log(`[SafePlayAI] 🔍 Found ${matches.length} potential usernames`);
  
  if (matches.length === 0) {
    // No usernames found, treat entire text as one message (might be system message)
    return messages;
  }
  
  // Extract messages between usernames
  for (let i = 0; i < matches.length; i++) {
    const username = matches[i].username;
    const startIndex = matches[i].index + username.length;
    const endIndex = i < matches.length - 1 ? matches[i + 1].index : fullText.length;
    
    // Extract message text (everything after username until next username)
    let messageText = fullText.substring(startIndex, endIndex).trim();
    
    // Clean up message text (remove extra spaces, newlines)
    messageText = messageText.replace(/\s+/g, ' ').trim();
    
    // Skip if message is too short or empty
    if (messageText.length < 1 || messageText.length > 500) {
      continue;
    }
    
    // Skip if it looks like a system message continuation
    if (game.systemMessagePatterns.some(pattern => messageText.toLowerCase().includes(pattern))) {
      console.log(`[SafePlayAI] ⏭️ Skipping system message: "${messageText.substring(0, 50)}"`);
      continue;
    }
    
    // Create message object
    // For concatenated text, we need to find or create a representative element
    // Since all messages are in one element, we'll use the container but mark it
    const messageObj = {
      username: username,
      messageText: messageText,
      fullText: `${username} ${messageText}`,
      element: container, // Use container as element (we'll need to handle flagging differently)
      hash: hashString(`${username} ${messageText}`),
      isConcatenated: true,
      startIndex: matches[i].index,
      endIndex: endIndex
    };
    
    messages.push(messageObj);
    console.log(`[SafePlayAI] ✅ Extracted: ${username} -> "${messageText.substring(0, 50)}"`);
  }
  
  console.log(`[SafePlayAI] 📦 Extracted ${messages.length} messages from concatenated text`);
  return messages;
}

// Extract messages from text-based DOM (e.g., simple divs with text)
function extractTextBasedMessages(container, game) {
  const messages = [];
  const structure = game.messageStructure;
  
  // If messageClass is specified (e.g., gartic.io uses class="msg"), use it first
  let messageElements = [];
  if (structure.messageClass) {
    // Try exact class match first
    messageElements = Array.from(container.querySelectorAll(`.${structure.messageClass}`));
    console.log(`[SafePlayAI] 🔍 Found ${messageElements.length} elements with class="${structure.messageClass}"`);
    // If no exact match, try partial class match
    if (messageElements.length === 0) {
      messageElements = Array.from(container.querySelectorAll(`[class*="${structure.messageClass}"]`));
      console.log(`[SafePlayAI] 🔍 Found ${messageElements.length} elements with class*="${structure.messageClass}"`);
    }
  }
  
  // Fallback to containerTag if no messageClass or if messageClass didn't find elements
  if (messageElements.length === 0) {
    const containerTag = structure.containerTag === '*' ? 'p, div, span, li' : structure.containerTag;
    messageElements = Array.from(container.querySelectorAll(containerTag));
    console.log(`[SafePlayAI] 🔍 Fallback: Found ${messageElements.length} elements with tag "${containerTag}"`);
  }
  
  messageElements.forEach((element, index) => {
    const text = element.textContent?.trim() || '';
    
    if (text.length < 3 || text.length > 500) {
      if (index < 5) console.log(`[SafePlayAI] ⏭️ Skipping element ${index}: length ${text.length}`);
      return;
    }
    
    let username = '';
    let messageText = text;
    
    if (index < 5) console.log(`[SafePlayAI] 🔍 Processing element ${index}: "${text.substring(0, 50)}"`);
    
    // First, try structured format if selectors are provided (for games like gartic.io that might have both)
    if (structure.usernameSelector && structure.messageSelector) {
      const usernameEl = element.querySelector(structure.usernameSelector);
      const messageEl = element.querySelector(structure.messageSelector);
      
      if (usernameEl && messageEl) {
        username = usernameEl.textContent?.trim() || '';
        messageText = messageEl.textContent?.trim() || '';
        
        if (structure.separator) {
          username = username.replace(structure.separator, '').trim();
        }
        
        if (messageText.length > 0) {
          messages.push({
            username: username,
            messageText: messageText,
            fullText: element.textContent?.trim() || '',
            element: element,
            hash: hashString(element.textContent?.trim() || '')
          });
        }
        return; // Found structured format, skip text-based extraction
      }
    }
    
    // Try to extract username if separator exists
    if (structure.separator) {
      if (structure.separator === ' ') {
        // Space separator: "User3070 hey" -> username="User3070", message="hey"
        const firstSpaceIndex = text.indexOf(' ');
        if (firstSpaceIndex > 0 && firstSpaceIndex < text.length - 1) {
          username = text.substring(0, firstSpaceIndex).trim();
          messageText = text.substring(firstSpaceIndex + 1).trim();
        }
      } else if (text.includes(structure.separator)) {
        // Colon or other separator: "User3070: hey" -> username="User3070", message="hey"
        const parts = text.split(structure.separator);
        if (parts.length > 1) {
          username = parts[0].trim();
          messageText = parts.slice(1).join(structure.separator).trim();
        }
      }
    }
    
    // If we couldn't extract username, try regex pattern matching
    if (!username && messageText === text) {
      // Check if it looks like it might have a username (starts with alphanumeric, then space/colon)
      const match = text.match(/^([a-zA-Z0-9_]+)[\s:]+(.+)$/);
      if (match) {
        username = match[1];
        messageText = match[2];
      }
    }
    
    if (messageText.length > 0) {
      const msgObj = {
        username: username,
        messageText: messageText,
        fullText: text,
        element: element,
        hash: hashString(text)
      };
      messages.push(msgObj);
      if (index < 5) {
        console.log(`[SafePlayAI] ✅ Added message ${index}: username="${username}", message="${messageText.substring(0, 30)}"`);
      }
    } else {
      if (index < 5) console.log(`[SafePlayAI] ⏭️ Skipping element ${index}: empty messageText`);
    }
  });
  
  console.log(`[SafePlayAI] 📦 Total messages extracted: ${messages.length}`);
  return messages;
}

// Check if message is a system message
function isSystemMessage(text, game) {
  const lowerText = text.toLowerCase();
  return game.systemMessagePatterns.some(pattern => lowerText.includes(pattern));
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString();
}

// ============================================================================
// TOXICITY DETECTION
// ============================================================================

function detectToxicContent(text) {
  const lowerText = text.toLowerCase().trim();
  const found = [];
  const foundMatches = new Set();

  const safeExact = ['not yet', 'no', 'yes', 'ok', 'okay', 'sure', 'maybe', 'nope', 'yep', 'nah', 'yeah', 'k', 'kk', 'alright', 'fine', 'hi', 'hello', 'hey', 'gg', 'lol', 'haha', 'xd', 'thanks', 'np'];
  if (safeExact.includes(lowerText) || (lowerText.length <= 4 && /^[a-z\s.,!?]+$/.test(lowerText))) return found;

  const toxicPhrases = [
    'what the fuck', 'what the hell', 'fuck you', 'fuck off', 'fuck this', 'fuck that',
    'go fuck yourself', 'fuck yourself', 'kill yourself', 'kill urself', 'kys', 'end yourself',
    'i hate you', 'go die', 'you suck', 'you\'re trash', 'youre trash', 'uninstall the game',
    'delete the game', 'how old are you', 'where do you live', 'what\'s your address',
    'whats your address', 'can we meet', 'send me your', 'give me your number', 'what city', 'which school',
    'asshole', 'you\'re an ass', 'youre an ass', 'kick your ass', 'beat your ass'
  ];

  const toxicWords = [
    'fuck', 'shit', 'bitch', 'ass', 'dick', 'pussy', 'whore', 'slut', 'damn', 'hell',
    'stfu', 'gtfo', 'nazi', 'racist', 'retard', 'noob', 'trash', 'garbage', 'camping',
    'camper', 'hacker', 'cheater', 'ez', 'easy', 'stupid', 'idiot', 'dumb', 'worthless',
    'useless', 'pathetic', 'loser'
  ];
  
  // Check phrases first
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
  
  // Check words if no phrases found
  if (found.length === 0) {
    for (const word of toxicWords) {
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
  
  return found;
}

// ============================================================================
// DOM FLAGGING (Universal - works with any structure)
// ============================================================================

function highlightToxicMessage(element, originalText, messageInfo = {}) {
  try {
    if (!element || !element.nodeType || element.nodeType !== Node.ELEMENT_NODE) {
      console.error('[SafePlayAI] ⚠️ Invalid element for flagging');
      return;
    }
    
    console.log('[SafePlayAI] 🎨 Flagging toxic message in DOM...');
    
    // Handle concatenated text messages (e.g., Gartic.io)
    if (messageInfo.isConcatenated && messageInfo.startIndex !== undefined && messageInfo.endIndex !== undefined) {
      return highlightConcatenatedMessage(element, originalText, messageInfo);
    }
    
    // Check if already flagged (for non-concatenated messages)
    if (element.classList && element.classList.contains('safeplayai-toxic-flagged')) {
      return; // Already flagged
    }
    
    // Add class
    if (element.classList) {
      element.classList.add('safeplayai-toxic-flagged');
    }
    
    // Apply styles (works with any element type)
    element.style.border = '2px solid #f44336';
    element.style.backgroundColor = '#ffebee';
    element.style.borderRadius = '4px';
    element.style.padding = '2px 4px';
    element.style.position = 'relative';
    element.style.margin = '2px 0';
    element.style.display = element.style.display || 'block';
    
    // Ensure parent can contain absolutely positioned badge
    if (element.parentElement) {
      const parentPos = window.getComputedStyle(element.parentElement).position;
      if (parentPos === 'static') {
        element.parentElement.style.position = 'relative';
      }
    }
    
    // Remove existing badge
    const existingBadge = element.querySelector('.safeplayai-toxic-badge');
    if (existingBadge) {
      existingBadge.remove();
    }
    
    // Create and add badge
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
    
    element.appendChild(flagBadge);
    void element.offsetHeight; // Force reflow
    
    console.log('[SafePlayAI] ✅✅✅ Toxic message flagged in DOM! ✅✅✅');
  } catch (error) {
    console.error('[SafePlayAI] ❌ Error flagging message:', error);
  }
}

// Handle flagging for concatenated text messages (wrap specific text range)
function highlightConcatenatedMessage(container, originalText, messageInfo) {
  try {
    const fullText = container.textContent || '';
    const startIndex = messageInfo.startIndex;
    const endIndex = messageInfo.endIndex;
    const messageText = originalText;
    
    // Check if we've already flagged this specific range
    const flagId = `safeplayai-toxic-${startIndex}-${endIndex}`;
    if (container.querySelector(`[data-safeplayai-flag="${flagId}"]`)) {
      return; // Already flagged
    }
    
    console.log(`[SafePlayAI] 🎨 Wrapping concatenated toxic message (${startIndex}-${endIndex})...`);
    
    // Create a range for the toxic message
    const range = document.createRange();
    const walker = document.createTreeWalker(
      container,
      NodeFilter.SHOW_TEXT,
      null,
      false
    );
    
    let currentIndex = 0;
    let startNode = null;
    let startOffset = 0;
    let endNode = null;
    let endOffset = 0;
    
    let node;
    while ((node = walker.nextNode())) {
      const nodeLength = node.textContent.length;
      
      // Find start position
      if (!startNode && currentIndex + nodeLength >= startIndex) {
        startNode = node;
        startOffset = startIndex - currentIndex;
      }
      
      // Find end position
      if (currentIndex + nodeLength >= endIndex) {
        endNode = node;
        endOffset = endIndex - currentIndex;
        break;
      }
      
      currentIndex += nodeLength;
    }
    
    if (startNode && endNode) {
      try {
        range.setStart(startNode, startOffset);
        range.setEnd(endNode, endOffset);
        
        // Wrap the range in a span
        const wrapper = document.createElement('span');
        wrapper.className = 'safeplayai-toxic-flagged';
        wrapper.setAttribute('data-safeplayai-flag', flagId);
        wrapper.style.cssText = `
          border: 2px solid #f44336;
          background-color: #ffebee;
          border-radius: 4px;
          padding: 2px 4px;
          position: relative;
          display: inline-block;
          margin: 2px 0;
        `;
        
        range.surroundContents(wrapper);
        
        // Add badge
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
        wrapper.appendChild(flagBadge);
        
        console.log('[SafePlayAI] ✅✅✅ Concatenated toxic message flagged in DOM! ✅✅✅');
      } catch (e) {
        // If surroundContents fails (e.g., range spans multiple elements), fall back to simple highlighting
        console.log('[SafePlayAI] ⚠️ Could not wrap range, using fallback method');
        container.style.border = '2px solid #f44336';
        container.style.backgroundColor = '#ffebee';
      }
    } else {
      console.error('[SafePlayAI] ⚠️ Could not find text nodes for concatenated message');
    }
  } catch (error) {
    console.error('[SafePlayAI] ❌ Error flagging concatenated message:', error);
  }
}

// ============================================================================
// MESSAGE PROCESSING
// ============================================================================

function processNewMessage(message, game) {
  try {
    const { element, messageText, fullText, username, isConcatenated, startIndex, endIndex } = message;
    
    if (!element || !messageText) return;
    
    // Check for toxic content
    const toxicResults = detectToxicContent(messageText);
    
    if (toxicResults.length > 0) {
      console.log('[SafePlayAI] 🚨🚨🚨 TOXIC CONTENT DETECTED! 🚨🚨🚨');
      console.log('[SafePlayAI] Message:', fullText);
      console.log('[SafePlayAI] Detected:', toxicResults.map(r => r.word).join(', '));
      
      // Immediately flag in DOM (pass message info for concatenated messages)
      highlightToxicMessage(element, fullText, {
        isConcatenated: isConcatenated,
        startIndex: startIndex,
        endIndex: endIndex,
        username: username,
        messageText: messageText
      });
      
      // Report incident
      toxicResults.forEach(result => {
        result.element = element;
        result.originalText = fullText;
        result.messageText = messageText;
        result.username = username;
        reportIncident(result);
      });
    }
  } catch (error) {
    console.error('[SafePlayAI] ❌ Error processing message:', error);
  }
}

async function reportIncident(toxicResult) {
  try {
    if (!toxicResult || !toxicResult.originalText) return;
    
    const messageHash = hashString(toxicResult.originalText);
    if (processedMessages.has(messageHash)) return;
    
    processedMessages.add(messageHash);
    incidentsToday++;
    
    console.log('[SafePlayAI] 🚨 TOXIC CONTENT DETECTED:', toxicResult.word);
    
    // Prepare data for Supabase
    const toxicMessageData = {
      message_content: toxicResult.originalText || toxicResult.messageText || '',
      detected_word: toxicResult.word || '',
      confidence: toxicResult.confidence || 0.9,
      detection_method: toxicResult.method || 'rule-based',
      game: currentGame?.name || 'Unknown',
      source_url: window.location.href,
      username: toxicResult.username || 'Unknown',
      created_at: new Date().toISOString()
    };
    
    // Push to Supabase via background script
    chrome.runtime.sendMessage({
      type: 'SAVE_TOXIC_MESSAGE',
      data: toxicMessageData
    }).catch(e => console.error('[SafePlayAI] Error sending to background:', e));
    
    await saveStats();
    updatePopupStats();
    
    chrome.runtime.sendMessage({
      type: 'TOXICITY_ALERT',
      text: `Toxic content detected: "${toxicResult.word}"`,
      message: toxicResult.originalText,
      url: window.location.href
    }).catch(e => console.error('[SafePlayAI] Error sending notification:', e));
  } catch (error) {
    console.error('[SafePlayAI] ❌ Error in reportIncident:', error);
  }
}

// ============================================================================
// CHAT MONITORING
// ============================================================================

function startChatMonitoring(game) {
  if (chatObserver) {
    console.log('[SafePlayAI] Chat monitoring already active, reinitializing...');
    stopChatMonitoring();
  }
  
  console.log(`[SafePlayAI] Starting chat monitoring for ${game.name}...`);
  
  // Find chat container with retry
  let retries = 0;
  const maxRetries = 5;
  
  const findAndStart = () => {
    chatContainer = findChatContainer(game);
    if (!chatContainer || chatContainer === document.body) {
      retries++;
      if (retries < maxRetries) {
        console.log(`[SafePlayAI] Chat container not found, retrying (${retries}/${maxRetries})...`);
        setTimeout(findAndStart, 1000);
        return;
      } else {
        console.log('[SafePlayAI] ⚠️ Could not find chat container after retries, using fallback');
        chatContainer = document.body;
      }
    }
    
    if (!chatContainer) return;
    
    // Verify container still has messages
    const messageCount = countChatMessages(chatContainer, game);
    console.log(`[SafePlayAI] 📊 Chat container verified: ${messageCount} messages found`);
    
    if (messageCount === 0 && chatContainer !== document.body) {
      console.log('[SafePlayAI] ⚠️ Container has no messages, will retry...');
      retries++;
      if (retries < maxRetries) {
        setTimeout(findAndStart, 1000);
        return;
      }
    }
    
    // Continue with monitoring setup
    setupMonitoring();
  };
  
  const setupMonitoring = () => {
  
    // Process existing messages
    console.log('[SafePlayAI] 🔍 Processing existing messages in chat container...');
    const existingMessages = extractChatMessages(chatContainer, game);
    console.log(`[SafePlayAI] 📊 Found ${existingMessages.length} existing user messages to process`);
    
    existingMessages.forEach((msg, index) => {
      if (!processedMessages.has(msg.hash)) {
        processedMessages.add(msg.hash);
        console.log(`[SafePlayAI] 🔄 Processing existing message ${index + 1}/${existingMessages.length}: "${msg.fullText.substring(0, 50)}"`);
        processNewMessage(msg, game);
      } else {
        console.log(`[SafePlayAI] ⏭️ Skipping already processed message: "${msg.fullText.substring(0, 50)}"`);
      }
    });
  
  // Set up MutationObserver
  chatObserver = new MutationObserver((mutations) => {
    let hasNewMessages = false;
    
    if (mutations.length > 0) {
      console.log(`[SafePlayAI] 🔔 MutationObserver triggered: ${mutations.length} mutation(s)`);
    }
    
    mutations.forEach((mutation) => {
      if (mutation.addedNodes.length > 0) {
        console.log(`[SafePlayAI] 🔔 Added ${mutation.addedNodes.length} node(s)`);
      }
      
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          console.log(`[SafePlayAI] 🔔 Processing added node:`, node.tagName, node.className || 'no class');
          // Check if the added node is itself a message element (e.g., div.msg)
          const structure = game.messageStructure;
          const isMessageElement = structure.messageClass && node.classList && 
                                  (node.classList.contains(structure.messageClass) || 
                                   node.className.includes(structure.messageClass));
          
          if (isMessageElement) {
            // This is a message element itself, extract message directly from this element
            console.log('[SafePlayAI] 🆕🆕🆕 DETECTED NEW MESSAGE ELEMENT 🆕🆕🆕:', node.textContent?.substring(0, 50));
            
            // Extract message from this single element
            let username = '';
            let messageText = '';
            const fullText = node.textContent?.trim() || '';
            
            if (structure.usernameSelector) {
              const usernameEl = node.querySelector(structure.usernameSelector);
              if (usernameEl) {
                username = usernameEl.textContent?.trim() || '';
                
                // Get message text after username (text nodes after the strong tag)
                const walker = document.createTreeWalker(
                  node,
                  NodeFilter.SHOW_TEXT,
                  null,
                  false
                );
                
                let textNodes = [];
                let textNode;
                while ((textNode = walker.nextNode())) {
                  if (!usernameEl.contains(textNode)) {
                    textNodes.push(textNode.textContent);
                  }
                }
                
                messageText = textNodes.join(' ').trim();
                
                // Fallback: clone and remove username to get remaining text
                if (!messageText) {
                  const clone = node.cloneNode(true);
                  const cloneUsernameEl = clone.querySelector(structure.usernameSelector);
                  if (cloneUsernameEl) {
                    cloneUsernameEl.remove();
                    messageText = clone.textContent?.trim() || '';
                  }
                }
              } else {
                // No username element - might be system message like "NICKNAME hit!" or "The answer was:"
                // Check if it looks like a system message
                messageText = fullText;
                username = '';
              }
            } else {
              messageText = fullText;
              username = '';
            }
            
            if (messageText && fullText) {
              const msg = {
                username: username,
                messageText: messageText,
                fullText: fullText,
                element: node,
                hash: hashString(fullText)
              };
              
              // Check if it's a system message
              if (!isSystemMessage(fullText, game)) {
                if (!processedMessages.has(msg.hash)) {
                  processedMessages.add(msg.hash);
                  hasNewMessages = true;
                  console.log('[SafePlayAI] 📨📨📨 NEW MESSAGE DETECTED VIA MUTATION 📨📨📨:', msg.fullText.substring(0, 50));
                  processNewMessage(msg, game);
                }
              } else {
                console.log('[SafePlayAI] ⏭️ Skipping system message:', fullText.substring(0, 50));
              }
            }
          } else {
            // Check if the added node contains message elements
            const newMessages = extractChatMessages(node, game);
            if (newMessages.length > 0) {
              newMessages.forEach(msg => {
                if (!processedMessages.has(msg.hash)) {
                  processedMessages.add(msg.hash);
                  hasNewMessages = true;
                  console.log('[SafePlayAI] 📨📨📨 NEW MESSAGE DETECTED VIA MUTATION 📨📨📨:', msg.fullText.substring(0, 50));
                  processNewMessage(msg, game);
                }
              });
            }
          }
        }
      });
    });
    
    // Backup: check all messages in container (only if no new messages found in mutation)
    if (!hasNewMessages) {
      const allMessages = extractChatMessages(chatContainer, game);
      allMessages.forEach(msg => {
        if (!processedMessages.has(msg.hash)) {
          processedMessages.add(msg.hash);
          console.log('[SafePlayAI] 📨📨📨 NEW MESSAGE DETECTED VIA BACKUP CHECK 📨📨📨:', msg.fullText.substring(0, 50));
          processNewMessage(msg, game);
        }
      });
    }
  });
  
  // Start observing
  console.log('[SafePlayAI] 🔍 Setting up MutationObserver on container:', chatContainer);
  console.log('[SafePlayAI] 📍 Container class:', chatContainer.className || 'none');
  console.log('[SafePlayAI] 📍 Container ID:', chatContainer.id || 'none');
  
  chatObserver.observe(chatContainer, {
    childList: true,
    subtree: true,
    characterData: true
  });
  
  console.log('[SafePlayAI] ✅ MutationObserver configured with options:', {
    childList: true,
    subtree: true,
    characterData: true
  });
  
  // Periodic backup check (more aggressive for catching missed messages)
  const backupInterval = setInterval(() => {
    if (!chatContainer) return;
    
    const allMessages = extractChatMessages(chatContainer, game);
    let newCount = 0;
    allMessages.forEach(msg => {
      if (!processedMessages.has(msg.hash)) {
        processedMessages.add(msg.hash);
        newCount++;
        console.log('[SafePlayAI] 📨📨📨 NEW MESSAGE DETECTED VIA PERIODIC CHECK 📨📨📨:', msg.fullText.substring(0, 50));
        processNewMessage(msg, game);
      }
    });
    if (newCount > 0) {
      console.log(`[SafePlayAI] 🔄 Periodic check found ${newCount} new message(s)`);
    }
  }, 1000); // Check every 1 second for faster detection
  
    chatObserver._backupInterval = backupInterval;
    
    console.log('[SafePlayAI] ✅ Real-time chat monitoring active');
    console.log(`[SafePlayAI] 📍 Observing container:`, chatContainer);
    console.log(`[SafePlayAI] 📍 Container selector:`, chatContainer.className || chatContainer.id || 'unknown');
    pagesScanned++;
    isGamePage = true;
    updatePopupStats();
  };
  
  // Start the finding process
  findAndStart();
}

function stopChatMonitoring() {
  if (chatObserver) {
    chatObserver.disconnect();
    if (chatObserver._backupInterval) {
      clearInterval(chatObserver._backupInterval);
    }
    chatObserver = null;
    chatContainer = null;
    console.log('[SafePlayAI] Chat monitoring stopped');
  }
}

// ============================================================================
// STORAGE & STATS
// ============================================================================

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

async function saveStats() {
  try {
    await chrome.storage.local.set({
      incidentsToday: incidentsToday,
      pagesScanned: pagesScanned
    });
  } catch (err) {
    console.log('[SafePlayAI] Failed to save stats:', err);
  }
}

async function resetStats() {
  incidentsToday = 0;
  pagesScanned = 0;
  processedMessages.clear();
  await saveStats();
  updatePopupStats();
  console.log('[SafePlayAI] Stats reset to 0');
}

function updatePopupStats() {
  chrome.runtime.sendMessage({
    type: 'UPDATE_STATS',
    data: {
      pagesScanned: pagesScanned,
      incidentsToday: incidentsToday,
      isGamePage: isGamePage,
      enhancedDetectionActive: true,
      currentGame: currentGame?.name || 'Unknown'
    }
  }).catch(e => console.error('[SafePlayAI] Error updating stats:', e));
}

// ============================================================================
// INITIALIZATION
// ============================================================================

function isPaymentOrCheckoutPage() {
  try {
    const host = (window.location.hostname || '').toLowerCase();
    const pathname = (window.location.pathname || '').toLowerCase();
    if (host === 'checkout.stripe.com' || host.endsWith('.stripe.com') || host === 'paypal.com' || host.endsWith('.paypal.com')) return true;
    if (host.endsWith('.supabase.co') && pathname.includes('/functions/')) return true;
    return false;
  } catch (_) { return false; }
}

async function initialize() {
  console.log('[SafePlayAI] Initializing universal chat monitor...');
  if (isPaymentOrCheckoutPage()) {
    console.log('[SafePlayAI] Skipping monitoring on payment/checkout page.');
    return;
  }

  const allowed = await new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'CHECK_ACCESS' }, (r) => resolve(r && r.allowed === true));
  });
  if (!allowed) {
    console.log('[SafePlayAI] No active subscription — monitoring disabled. Subscribe in the extension popup to enable.');
    return;
  }

  await loadStats();
  
  currentGame = detectGame();
  console.log(`[SafePlayAI] 🎮 Game detected: ${currentGame.name}`);
  
  isGamePage = true;
  pagesScanned++;
  
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setTimeout(() => startChatMonitoring(currentGame), 1000);
    });
  } else {
    setTimeout(() => startChatMonitoring(currentGame), 1000);
  }
  
  let lastUrl = location.href;
  new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      console.log('[SafePlayAI] Page navigation detected, restarting monitoring...');
      stopChatMonitoring();
      processedMessages.clear();
      currentGame = detectGame();
      pagesScanned++;
      setTimeout(() => startChatMonitoring(currentGame), 1000);
    }
  }).observe(document, { subtree: true, childList: true });
  
  updatePopupStats();
}

// ============================================================================
// MESSAGE HANDLERS
// ============================================================================

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_STATS') {
    updatePopupStats();
    sendResponse({
      data: {
        pagesScanned: pagesScanned,
        incidentsToday: incidentsToday,
        isGamePage: isGamePage,
        enhancedDetectionActive: true,
        currentGame: currentGame?.name || 'Unknown'
      }
    });
  }
  return true;
});

// ============================================================================
// TEST FUNCTIONS
// ============================================================================

window.testDetection = function(testText) {
  const results = detectToxicContent(testText);
  console.log('[SafePlayAI Test] Results:', results);
  return results;
};

window.simulateIncident = async function(testText) {
  const results = detectToxicContent(testText);
  if (results.length > 0) {
    results[0].element = document.body;
    await reportIncident(results[0]);
    console.log('[SafePlayAI Test] ✅ Incident simulated!');
  } else {
    console.log('[SafePlayAI Test] ❌ No toxic content found');
  }
};

window.resetStats = resetStats;

window.restartMonitoring = function() {
  stopChatMonitoring();
  processedMessages.clear();
  currentGame = detectGame();
  startChatMonitoring(currentGame);
};

console.log('[SafePlayAI] Test functions available:');
console.log('  - testDetection("text") - Test detection');
console.log('  - simulateIncident("text") - Simulate incident');
console.log('  - resetStats() - Reset stats to 0'); 
console.log('  - restartMonitoring() - Restart chat monitoring');

// Initialize
initialize();
