// ============================================================================
// SafePlayAI - AI-Powered Gaming Chat Toxicity Detector v5
// 
// LOGIC:
// 1. Find ALL input elements with PRIORITY order (skip disabled)
// 2. For each input, find parent container that holds chat messages
// 3. Use AI to confirm ALL containers that are chat areas
// 4. Monitor ALL confirmed chat containers for toxicity
// 5. Re-apply badges when DOM re-renders
// ============================================================================

(function () {
  "use strict";

  console.log("[SafePlayAI] 🎮 Starting Chat Toxicity Monitor v5...");

  // ============================================================================
  // STATE
  // ============================================================================
  
  let chatContainers = [];
  let toxicTexts = new Set();
  let checkedTexts = new Set();
  let observer = null;
  let isInitialized = false;
  let retryCount = 0;
  const MAX_RETRIES = 6;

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
              console.log("[SafePlayAI] ✅ AI:", response.result.substring(0, 80));
              resolve(response.result);
            } else {
              resolve(null);
            }
          }
        );
      } catch (e) {
        resolve(null);
      }
    });
  }

  // ============================================================================
  // STEP 1: Find ALL input elements with PRIORITY (skip disabled)
  // ============================================================================

  function findAllInputElements() {
    const inputs = [];
    
    // Helper to check if element is visible (don't skip disabled!)
    function isVisibleInput(el) {
      // DON'T skip disabled - we still want to check their container for other players' messages
      if (window.getComputedStyle(el).display === 'none') return false;
      if (window.getComputedStyle(el).visibility === 'hidden') return false;
      
      const rect = el.getBoundingClientRect();
      return rect.width > 40 && rect.height > 10 && rect.top < window.innerHeight * 2;
    }
    
    // Helper to get priority score (higher = better)
    function getPriority(el, type) {
      let priority = 0;
      const placeholder = (el.placeholder || el.getAttribute('placeholder') || '').toLowerCase();
      const className = (el.className || '').toLowerCase();
      const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
      
      // Chat-related keywords boost priority
      const chatKeywords = ['message', 'chat', 'send', 'type here', 'say something', 'write'];
      if (chatKeywords.some(k => placeholder.includes(k) || className.includes(k) || ariaLabel.includes(k))) {
        priority += 10;
      }
      
      // Type-based priority
      if (type === 'contenteditable') priority += 5;
      else if (type === 'textarea') priority += 4;
      else if (type === 'role-textbox') priority += 3;
      else if (type === 'input-text') priority += 2;
      else priority += 1;
      
      // Enabled inputs get slight boost but disabled still included
      if (!el.disabled && !el.readOnly) priority += 1;
      
      return priority;
    }

    // PRIORITY 1: Contenteditable (Discord, ChatGPT, Slack, modern apps)
    document.querySelectorAll('[contenteditable="true"]').forEach(el => {
      if (isVisibleInput(el)) {
        const priority = getPriority(el, 'contenteditable');
        inputs.push({ element: el, type: 'contenteditable', priority });
        console.log("[SafePlayAI] 📝 [P" + priority + "] contenteditable:", el.className?.substring(0, 40));
      }
    });
    
    // PRIORITY 2: Textarea
    document.querySelectorAll('textarea').forEach(el => {
      if (isVisibleInput(el)) {
        const priority = getPriority(el, 'textarea');
        inputs.push({ element: el, type: 'textarea', priority });
        console.log("[SafePlayAI] 📝 [P" + priority + "] textarea:", el.placeholder?.substring(0, 30));
      }
    });
    
    // PRIORITY 3: Role textbox
    document.querySelectorAll('[role="textbox"]').forEach(el => {
      if (isVisibleInput(el) && !inputs.some(i => i.element === el)) {
        const priority = getPriority(el, 'role-textbox');
        inputs.push({ element: el, type: 'role-textbox', priority });
        console.log("[SafePlayAI] 📝 [P" + priority + "] role=textbox:", el.className?.substring(0, 40));
      }
    });
    
    // PRIORITY 4: Text inputs with chat-related placeholder
    document.querySelectorAll('input[type="text"], input:not([type])').forEach(el => {
      if (isVisibleInput(el)) {
        const priority = getPriority(el, 'input-text');
        inputs.push({ element: el, type: 'input-text', priority });
        console.log("[SafePlayAI] 📝 [P" + priority + "] input:", el.placeholder?.substring(0, 30), el.disabled ? "(disabled)" : "");
      }
    });
    
    // PRIORITY 5: Search inputs (sometimes used for chat)
    document.querySelectorAll('input[type="search"]').forEach(el => {
      if (isVisibleInput(el)) {
        const priority = getPriority(el, 'input-search');
        inputs.push({ element: el, type: 'input-search', priority });
        console.log("[SafePlayAI] 📝 [P" + priority + "] search:", el.placeholder?.substring(0, 30));
      }
    });
    
    // Sort by priority (highest first)
    inputs.sort((a, b) => b.priority - a.priority);
    
    console.log("[SafePlayAI] 📝 Total inputs found:", inputs.length, "(sorted by priority)");
    return inputs;
  }

  // ============================================================================
  // STEP 2: Find parent container for an input
  // ============================================================================

  function findChatContainerFromInput(inputEl) {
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
      
      // Child count (messages)
      const childCount = parent.children.length;
      if (childCount >= 5) score += 4;
      else if (childCount >= 3) score += 3;
      else if (childCount >= 2) score += 1;
      
      // Text content
      const textLength = parent.textContent?.length || 0;
      if (textLength > 100) score += 2;
      if (textLength > 300) score += 2;
      
      // Chat-related class names
      const className = (parent.className || '').toLowerCase();
      const id = (parent.id || '').toLowerCase();
      
      if (className.includes('chat') || id.includes('chat')) score += 6;
      if (className.includes('message') || id.includes('message')) score += 6;
      if (className.includes('conversation')) score += 5;
      if (className.includes('thread')) score += 4;
      if (className.includes('comment')) score += 4;
      if (className.includes('feed')) score += 3;
      
      // Size bonus
      if (rect.height > 150 && rect.height < window.innerHeight) score += 2;
      if (rect.width > 200) score += 1;
      
      if (score > maxScore) {
        maxScore = score;
        bestContainer = parent;
      }
      
      parent = parent.parentElement;
    }
    
    return { container: bestContainer, score: maxScore };
  }

  // ============================================================================
  // STEP 3: Use AI to confirm if container is a chat area
  // ============================================================================

  async function confirmChatWithAI(container, inputType) {
    if (!container) return false;
    
    const className = (container.className || '').toString().substring(0, 120);
    const id = container.id || '';
    const childCount = container.children.length;
    const textPreview = (container.textContent || '').substring(0, 400).replace(/\s+/g, ' ');
    
    const prompt = `Analyze this DOM container. Is it a CHAT/MESSAGE area where multiple users communicate?

Container:
- Tag: ${container.tagName}
- Class: "${className}"
- ID: "${id}"
- Children: ${childCount}
- Input type nearby: ${inputType}
- Text preview: "${textPreview.substring(0, 250)}"

Signs of chat: multiple messages, usernames, timestamps, send button nearby.
Answer ONLY: YES or NO`;

    const response = await askAI(prompt, 5);
    
    if (response) {
      const isChat = response.toUpperCase().includes('YES');
      return isChat;
    }
    
    // Fallback heuristics
    const hasKeywords = className.includes('chat') || className.includes('message') || 
                        className.includes('conversation') || id.includes('chat');
    return hasKeywords || childCount >= 4;
  }

  // ============================================================================
  // STEP 4: Check toxicity
  // ============================================================================

  async function checkToxicity(text) {
    if (!text || text.length < 2 || text.length > 500) return false;
    
    const skipPatterns = ['send', 'type', 'enter', 'click', 'button', 'submit', 'cancel', 'search'];
    const lowerText = text.toLowerCase().trim();
    if (skipPatterns.some(p => lowerText === p)) return false;
    
    console.log("[SafePlayAI] 🧪 Checking:", text.substring(0, 50));

    const prompt = `Is this chat message toxic, offensive, hateful, or inappropriate for children? 
Message: "${text.substring(0, 200)}"
Answer ONLY: YES or NO`;

    const response = await askAI(prompt, 5);
    
    if (response) {
      const isToxic = response.toUpperCase().trim().startsWith('YES');
      if (isToxic) console.log("[SafePlayAI] ⚠️ TOXIC:", text.substring(0, 50));
      return isToxic;
    }
    
    // Fallback
    const toxicWords = ['fuck', 'shit', 'bitch', 'ass', 'dick', 'cunt', 'nigger', 'fag', 'retard', 'whore'];
    return toxicWords.some(w => lowerText.includes(w));
  }

  // ============================================================================
  // STEP 5: Add toxic badge
  // ============================================================================

  function addToxicBadge(element) {
    if (!element) return;
    
    // Check if already has badge
    if (element.querySelector('.safeplay-toxic')) return;
    let checkEl = element.parentElement;
    for (let i = 0; i < 3 && checkEl; i++) {
      if (checkEl.querySelector('.safeplay-toxic')) return;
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
    `;
    
    element.appendChild(badge);
  }

  // ============================================================================
  // STEP 6: Scan ALL messages in a container
  // ============================================================================

  async function scanContainer(container) {
    if (!container) return;
    
    const allElements = container.querySelectorAll('*');
    const messageElements = [];
    
    for (const el of allElements) {
      if (['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA', 'BUTTON', 'SVG', 'IMG', 'NOSCRIPT'].includes(el.tagName)) continue;
      if (el.classList.contains('safeplay-toxic')) continue;
      
      // Get direct text content only
      let directText = '';
      for (const node of el.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          directText += node.textContent;
        }
      }
      directText = directText.trim();
      
      if (directText && directText.length >= 2 && directText.length <= 500) {
        if (el.children.length <= 2 || directText.length > 3) {
          messageElements.push({ el, text: directText });
        }
      }
    }
    
    let scanned = 0, toxic = 0;
    
    for (const { el, text } of messageElements) {
      const textKey = text.trim().toLowerCase();
      
      if (el.querySelector('.safeplay-toxic')) continue;
      
      // Re-apply badge if already known toxic
      if (toxicTexts.has(textKey)) {
        addToxicBadge(el);
        toxic++;
        continue;
      }
      
      if (checkedTexts.has(textKey)) continue;
      
      scanned++;
      checkedTexts.add(textKey);
      
      const isToxic = await checkToxicity(text);
      if (isToxic) {
        toxic++;
        toxicTexts.add(textKey);
        addToxicBadge(el);
      }
    }
    
    if (scanned > 0 || toxic > 0) {
      console.log("[SafePlayAI] ✅ Container scan:", scanned, "new,", toxic, "toxic");
    }
  }

  // ============================================================================
  // MAIN: Find ALL chat containers and monitor them
  // ============================================================================

  async function findAllChatContainers() {
    console.log("[SafePlayAI] � Finding ALL chat containers...");
    
    const inputs = findAllInputElements();
    
    if (inputs.length === 0) {
      console.log("[SafePlayAI] ❌ No input elements found");
      return false;
    }
    
    // Find unique containers from all inputs
    const candidateMap = new Map(); // container -> { score, inputType }
    
    for (const { element, type, priority } of inputs) {
      const { container, score } = findChatContainerFromInput(element);
      
      if (container) {
        const existing = candidateMap.get(container);
        if (!existing || score > existing.score) {
          candidateMap.set(container, { score, inputType: type, priority });
        }
      }
    }
    
    console.log("[SafePlayAI] 📦 Unique candidate containers:", candidateMap.size);
    
    // Convert to array and sort by score
    const candidates = Array.from(candidateMap.entries())
      .map(([container, data]) => ({ container, ...data }))
      .sort((a, b) => b.score - a.score);
    
    // Show ALL possible chat containers found
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    console.log("[SafePlayAI] 📋 POSSIBLE CHAT CONTAINERS FOUND:");
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    candidates.forEach((c, i) => {
      console.log("[SafePlayAI] #" + (i + 1) + " [Score: " + c.score + "] [From: " + c.inputType + "]");
      console.log("   Tag:", c.container.tagName);
      console.log("   Class:", c.container.className?.substring(0, 80) || "(none)");
      console.log("   ID:", c.container.id || "(none)");
      console.log("   Children:", c.container.children.length);
      console.log("   Text preview:", c.container.textContent?.substring(0, 100).replace(/\s+/g, ' '));
      console.log("   Element:", c.container);
      console.log("[SafePlayAI] ---------------------------------------------------");
    });
    
    // Use AI to confirm EACH candidate
    console.log("[SafePlayAI] 🤖 Asking AI to confirm each container...");
    for (const { container, score, inputType } of candidates) {
      console.log("[SafePlayAI] 🤖 Checking:", container.tagName, "(score:", score + ")");
      
      const isChat = await confirmChatWithAI(container, inputType);
      
      if (isChat) {
        if (!chatContainers.includes(container)) {
          chatContainers.push(container);
          console.log("[SafePlayAI] ✅ AI CONFIRMED as CHAT #" + chatContainers.length);
        }
      } else {
        console.log("[SafePlayAI] ❌ AI says NOT a chat");
      }
    }
    
    // If AI didn't confirm any, use best candidate
    if (chatContainers.length === 0 && candidates.length > 0) {
      chatContainers.push(candidates[0].container);
      console.log("[SafePlayAI] 📦 Using best candidate as fallback (AI didn't confirm any)");
    }
    
    // Final summary
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    console.log("[SafePlayAI] 🎯 FINAL CONFIRMED CHAT CONTAINERS:", chatContainers.length);
    chatContainers.forEach((c, i) => {
      console.log("[SafePlayAI] Chat #" + (i + 1) + ":", c.tagName, c.className?.substring(0, 50));
    });
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    
    return chatContainers.length > 0;
  }

  async function startMonitoring() {
    // Initial scan of ALL containers
    console.log("[SafePlayAI] 🔍 Initial scan of", chatContainers.length, "container(s)...");
    for (const container of chatContainers) {
      await scanContainer(container);
    }
    
    // Watch for changes
    if (observer) observer.disconnect();
    
    observer = new MutationObserver(() => {
      clearTimeout(window._safeplayTimeout);
      window._safeplayTimeout = setTimeout(async () => {
        for (const container of chatContainers) {
          await scanContainer(container);
        }
      }, 500);
    });
    
    for (const container of chatContainers) {
      observer.observe(container, { childList: true, subtree: true, characterData: true });
    }
    
    // Periodic scan
    setInterval(async () => {
      for (const container of chatContainers) {
        await scanContainer(container);
      }
    }, 5000);
    
    console.log("[SafePlayAI] 👁️ Monitoring", chatContainers.length, "chat container(s)");
  }

  // ============================================================================
  // INITIALIZE
  // ============================================================================

  async function initialize() {
    if (isInitialized) return;
    
    console.log("[SafePlayAI] 🔄 Initializing (attempt", retryCount + 1 + ")...");
    
    const found = await findAllChatContainers();
    
    if (!found) {
      retryCount++;
      if (retryCount < MAX_RETRIES) {
        console.log("[SafePlayAI] ⏳ No chat found, retrying in 5s...");
        setTimeout(initialize, 5000);
        return;
      }
      console.log("[SafePlayAI] ❌ Max retries reached");
      return;
    }
    
    isInitialized = true;
    await startMonitoring();
    console.log("[SafePlayAI] ✅ Ready! Monitoring", chatContainers.length, "chat area(s)");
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
    
    scan: async () => {
      for (const c of chatContainers) await scanContainer(c);
    },
    
    status: () => {
      console.log("Initialized:", isInitialized);
      console.log("Chat containers:", chatContainers.length);
      console.log("Toxic texts:", [...toxicTexts]);
      console.log("Checked:", checkedTexts.size);
      chatContainers.forEach((c, i) => {
        console.log("Container " + (i+1) + ":", c.tagName, c.className?.substring(0, 50));
        console.log("  Element:", c);
      });
    },
    
    reset: () => {
      isInitialized = false;
      chatContainers = [];
      toxicTexts = new Set();
      checkedTexts = new Set();
      retryCount = 0;
      if (observer) observer.disconnect();
      document.querySelectorAll('.safeplay-toxic').forEach(el => el.remove());
      console.log("[SafePlayAI] 🔄 Reset");
      setTimeout(initialize, 1000);
    },
    
    find: async () => {
      chatContainers = [];
      await findAllChatContainers();
      return chatContainers;
    },
    
    containers: () => chatContainers
  };

  // ============================================================================
  // START
  // ============================================================================

  console.log("[SafePlayAI] ⏳ Waiting 3s for page load...");
  setTimeout(initialize, 3000);
  
  console.log("[SafePlayAI] 💡 Commands: SafePlayAI.status(), SafePlayAI.scan(), SafePlayAI.reset()");

})();
