// ============================================================================
// SafePlayAI - AI-Powered Gaming Chat Toxicity Detector
// 
// LOGIC:
// 1. Find all INPUT elements (input, textarea, contenteditable)
// 2. For each input, find parent container that likely holds chat messages
// 3. Use AI to confirm if container is a chat area
// 4. Scan messages in confirmed chat container
// 5. Use AI to check toxicity of each message
// 6. Add ⚠️ TOXIC badge next to toxic messages
// ============================================================================

(function () {
  "use strict";

  console.log("[SafePlayAI] 🎮 Starting Chat Toxicity Monitor v3...");

  // ============================================================================
  // STATE
  // ============================================================================
  
  let chatContainers = []; // Can have multiple chat areas
  let processedMessages = new WeakSet(); // Track processed DOM elements
  let toxicTexts = new Set(); // Store texts that ARE toxic (for re-applying badges)
  let checkedTexts = new Set(); // Store texts we've already checked with AI
  let observer = null;
  let isInitialized = false;
  let retryCount = 0;
  const MAX_RETRIES = 6;

  // ============================================================================
  // AI API - Calls background script to avoid CORS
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
              console.log("[SafePlayAI] ✅ AI:", response.result.substring(0, 100));
              resolve(response.result);
            } else {
              console.log("[SafePlayAI] ⚠️ AI failed:", response?.error || "no response");
              resolve(null);
            }
          }
        );
      } catch (e) {
        console.error("[SafePlayAI] ❌ Exception:", e.message);
        resolve(null);
      }
    });
  }

  // ============================================================================
  // STEP 1: Find all input elements on page
  // ============================================================================

  function findAllInputElements() {
    const inputs = [];
    
    // Regular inputs and textareas
    document.querySelectorAll('input[type="text"], input:not([type]), textarea').forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 50 && rect.height > 10 && rect.top < window.innerHeight) {
        inputs.push({ element: el, type: 'input' });
      }
    });
    
    // Contenteditable elements (used by ChatGPT, Discord, etc.)
    document.querySelectorAll('[contenteditable="true"]').forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 50 && rect.height > 15 && rect.top < window.innerHeight) {
        inputs.push({ element: el, type: 'contenteditable' });
      }
    });
    
    console.log("[SafePlayAI] 📝 Found", inputs.length, "input elements");
    return inputs;
  }

  // ============================================================================
  // STEP 2: For each input, find parent container with messages
  // ============================================================================

  function findChatContainerFromInput(inputEl) {
    let parent = inputEl.parentElement;
    let bestContainer = null;
    let maxScore = 0;
    
    // Go up the DOM tree looking for a good chat container
    for (let i = 0; i < 10 && parent; i++) {
      const rect = parent.getBoundingClientRect();
      
      // Skip if too small
      if (rect.width < 150 || rect.height < 100) {
        parent = parent.parentElement;
        continue;
      }
      
      // Score this container
      let score = 0;
      
      // Has multiple child elements (messages)
      const childCount = parent.children.length;
      if (childCount >= 3) score += 3;
      else if (childCount >= 2) score += 1;
      
      // Has text content (messages)
      const textLength = parent.textContent?.length || 0;
      if (textLength > 50) score += 2;
      if (textLength > 200) score += 2;
      
      // Has chat-related class names
      const className = (parent.className || '').toLowerCase();
      if (className.includes('chat')) score += 5;
      if (className.includes('message')) score += 5;
      if (className.includes('conversation')) score += 5;
      if (className.includes('thread')) score += 3;
      if (className.includes('comment')) score += 3;
      
      // Reasonable size
      if (rect.height > 200 && rect.height < window.innerHeight) score += 2;
      
      if (score > maxScore) {
        maxScore = score;
        bestContainer = parent;
      }
      
      parent = parent.parentElement;
    }
    
    return bestContainer;
  }

  // ============================================================================
  // STEP 3: Use AI to confirm if container is a chat area
  // ============================================================================

  async function confirmChatWithAI(container) {
    if (!container) return false;
    
    // Get container info
    const className = (container.className || '').toString().substring(0, 100);
    const id = container.id || '';
    const childCount = container.children.length;
    const textPreview = (container.textContent || '').substring(0, 300).replace(/\s+/g, ' ');
    
    const prompt = `Is this a CHAT or MESSAGE area where users communicate?

Container info:
- Class: "${className}"
- ID: "${id}"
- Children: ${childCount}
- Text preview: "${textPreview}"

Answer only YES or NO.`;

    const response = await askAI(prompt, 5);
    
    if (response) {
      const isChat = response.toUpperCase().includes('YES');
      console.log("[SafePlayAI] 🤖 AI confirms chat:", isChat);
      return isChat;
    }
    
    // If AI fails, use heuristics
    const hasKeywords = className.includes('chat') || className.includes('message') || 
                        className.includes('conversation') || id.includes('chat');
    return hasKeywords || childCount >= 3;
  }

  // ============================================================================
  // STEP 4: Check toxicity of a message
  // ============================================================================

  async function checkToxicity(text) {
    if (!text || text.length < 2 || text.length > 500) return false;
    
    // Skip common UI text
    const skipPatterns = ['send', 'type', 'enter', 'click', 'button', 'submit', 'cancel'];
    const lowerText = text.toLowerCase();
    if (skipPatterns.some(p => lowerText === p)) return false;
    
    console.log("[SafePlayAI] 🧪 Checking:", text.substring(0, 50));

    const prompt = `Is this message toxic, offensive, or inappropriate for children? Answer YES or NO only.

Message: "${text.substring(0, 200)}"

Answer:`;

    const response = await askAI(prompt, 5);
    
    if (response) {
      const isToxic = response.toUpperCase().trim().startsWith('YES');
      if (isToxic) console.log("[SafePlayAI] ⚠️ TOXIC:", text.substring(0, 50));
      return isToxic;
    }
    
    // Fallback: local word check
    const toxicWords = ['fuck', 'shit', 'bitch', 'ass', 'dick', 'cunt', 'nigger', 'fag', 'retard'];
    return toxicWords.some(w => lowerText.includes(w));
  }

  // ============================================================================
  // STEP 5: Add toxic badge to element
  // ============================================================================

  function addToxicBadge(element) {
    if (!element) return;
    
    // Check if this element or any parent already has a badge
    let checkEl = element;
    for (let i = 0; i < 5 && checkEl; i++) {
      if (checkEl.querySelector?.('.safeplay-toxic')) return;
      checkEl = checkEl.parentElement;
    }
    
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
      vertical-align: middle !important;
      position: relative !important;
      z-index: 9999 !important;
    `;
    
    // Insert badge right after the text, inside the same element
    element.appendChild(badge);
    console.log("[SafePlayAI] 🏷️ Added TOXIC badge to:", element.textContent?.substring(0, 30));
  }

  // ============================================================================
  // STEP 6: Scan messages in a chat container
  // ============================================================================

  async function scanContainer(container) {
    if (!container) return;
    
    console.log("[SafePlayAI] 🔍 Scanning container for messages...");
    
    // Find all potential message elements - look for leaf/near-leaf elements
    const allElements = container.querySelectorAll('*');
    const messageElements = [];
    
    for (const el of allElements) {
      // Skip certain elements
      if (['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA', 'BUTTON', 'SVG', 'IMG'].includes(el.tagName)) continue;
      if (el.classList.contains('safeplay-toxic')) continue;
      
      // Get the direct text content (text nodes only, not from children)
      let directText = '';
      for (const node of el.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          directText += node.textContent;
        }
      }
      directText = directText.trim();
      
      // Only process elements that have direct text content
      if (directText && directText.length >= 2 && directText.length <= 500) {
        const hasMinimalChildren = el.children.length <= 2;
        const isMessageLike = hasMinimalChildren || directText.length > 3;
        
        if (isMessageLike) {
          messageElements.push({ el, text: directText });
        }
      }
    }
    
    console.log("[SafePlayAI] 📊 Found", messageElements.length, "message elements");
    
    let scanned = 0;
    let toxic = 0;
    
    for (const { el, text } of messageElements) {
      const textKey = text.trim().toLowerCase();
      
      // Check if element already has badge
      if (el.querySelector('.safeplay-toxic')) continue;
      
      // If this text was already marked toxic, re-add badge (DOM re-rendered)
      if (toxicTexts.has(textKey)) {
        addToxicBadge(el);
        toxic++;
        continue;
      }
      
      // If we already checked this text with AI and it was safe, skip
      if (checkedTexts.has(textKey)) continue;
      
      // New text - check with AI
      scanned++;
      checkedTexts.add(textKey);
      
      const isToxic = await checkToxicity(text);
      if (isToxic) {
        toxic++;
        toxicTexts.add(textKey); // Remember this text is toxic
        addToxicBadge(el);
      }
    }
    
    if (scanned > 0 || toxic > 0) {
      console.log("[SafePlayAI] ✅ Scanned", scanned, "new messages,", toxic, "toxic badges");
    }
  }

  // ============================================================================
  // MAIN: Find chat and start monitoring
  // ============================================================================

  async function findAndMonitorChats() {
    console.log("[SafePlayAI] � SLooking for chat areas...");
    
    // Step 1: Find all input elements
    const inputs = findAllInputElements();
    
    if (inputs.length === 0) {
      console.log("[SafePlayAI] ❌ No input elements found");
      return false;
    }
    
    // Step 2: For each input, find potential chat container
    const candidates = [];
    for (const { element } of inputs) {
      const container = findChatContainerFromInput(element);
      if (container && !candidates.includes(container)) {
        candidates.push(container);
      }
    }
    
    console.log("[SafePlayAI] 📦 Found", candidates.length, "potential chat containers");
    
    if (candidates.length === 0) {
      return false;
    }
    
    // Step 3: Use AI to confirm which are chat areas
    for (const container of candidates) {
      const isChat = await confirmChatWithAI(container);
      if (isChat && !chatContainers.includes(container)) {
        chatContainers.push(container);
        console.log("[SafePlayAI] ✅ Confirmed chat container");
      }
    }
    
    if (chatContainers.length === 0) {
      // If AI didn't confirm any, use the best candidate
      if (candidates.length > 0) {
        chatContainers.push(candidates[0]);
        console.log("[SafePlayAI] 📦 Using best candidate container");
      } else {
        return false;
      }
    }
    
    return true;
  }

  async function startMonitoring() {
    // Initial scan of all chat containers
    for (const container of chatContainers) {
      await scanContainer(container);
    }
    
    // Watch for new messages
    if (observer) observer.disconnect();
    
    observer = new MutationObserver(() => {
      // Debounce scans
      clearTimeout(window._safeplayTimeout);
      window._safeplayTimeout = setTimeout(async () => {
        for (const container of chatContainers) {
          await scanContainer(container);
        }
      }, 500);
    });
    
    // Observe all chat containers
    for (const container of chatContainers) {
      observer.observe(container, { childList: true, subtree: true, characterData: true });
    }
    
    // Also periodic scan every 5 seconds
    setInterval(async () => {
      for (const container of chatContainers) {
        await scanContainer(container);
      }
    }, 5000);
    
    console.log("[SafePlayAI] 👁️ Monitoring", chatContainers.length, "chat area(s)");
  }

  // ============================================================================
  // INITIALIZE
  // ============================================================================

  async function initialize() {
    if (isInitialized) return;
    
    console.log("[SafePlayAI] 🔄 Initializing (attempt", retryCount + 1, ")...");
    
    const found = await findAndMonitorChats();
    
    if (!found) {
      retryCount++;
      if (retryCount < MAX_RETRIES) {
        console.log("[SafePlayAI] ⏳ No chat found, retrying in 5s...");
        setTimeout(initialize, 5000);
        return;
      } else {
        console.log("[SafePlayAI] ❌ Max retries reached, giving up");
        return;
      }
    }
    
    isInitialized = true;
    await startMonitoring();
    console.log("[SafePlayAI] ✅ Ready! Monitoring for toxic messages.");
  }

  // ============================================================================
  // DEBUG API
  // ============================================================================

  window.SafePlayAI = {
    // Manual test toxicity
    test: async (text) => {
      const result = await checkToxicity(text);
      console.log(`"${text}" → ${result ? '⚠️ TOXIC' : '✅ Safe'}`);
      return result;
    },
    
    // Force scan
    scan: async () => {
      for (const container of chatContainers) {
        await scanContainer(container);
      }
    },
    
    // Show status
    status: () => {
      console.log("Initialized:", isInitialized);
      console.log("Chat containers:", chatContainers.length);
      console.log("Toxic texts:", toxicTexts.size);
      console.log("Checked texts:", checkedTexts.size);
      return { isInitialized, containers: chatContainers.length, toxic: toxicTexts.size };
    },
    
    // Reset and reinitialize
    reset: () => {
      isInitialized = false;
      chatContainers = [];
      toxicTexts = new Set();
      checkedTexts = new Set();
      processedMessages = new WeakSet();
      retryCount = 0;
      if (observer) observer.disconnect();
      document.querySelectorAll('.safeplay-toxic').forEach(el => el.remove());
      console.log("[SafePlayAI] 🔄 Reset complete, reinitializing...");
      setTimeout(initialize, 1000);
    },
    
    // Find chats again
    find: async () => {
      chatContainers = [];
      const found = await findAndMonitorChats();
      console.log("Found:", found, "Containers:", chatContainers.length);
      return chatContainers;
    }
  };

  // ============================================================================
  // START
  // ============================================================================

  console.log("[SafePlayAI] ⏳ Waiting 3s for page to load...");
  setTimeout(initialize, 3000);
  
  console.log("[SafePlayAI] 💡 Debug: SafePlayAI.test('text'), SafePlayAI.scan(), SafePlayAI.status(), SafePlayAI.reset()");

})();
