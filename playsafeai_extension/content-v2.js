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
  const SCAN_INTERVAL = 10000;  // 10 seconds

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
  // CHECK TOXICITY - BATCH MODE (send multiple messages in one AI call)
  // ============================================================================

  // Check multiple messages at once - returns array of {text, isToxic}
  async function checkToxicityBatch(messages) {
    if (!messages || messages.length === 0) return [];
    
    console.log("[SafePlayAI] 🧪 Batch checking", messages.length, "messages for toxicity...");
    
    // Create numbered list of messages for AI
    const messageList = messages.map((msg, i) => `${i + 1}. "${msg.text.substring(0, 150)}"`).join('\n');
    
    const prompt = `Check each message for toxicity (offensive, inappropriate, hateful content).

MESSAGES:
${messageList}

For EACH message, respond with the number and YES (toxic) or NO (safe).
Format your response EXACTLY like this:
1: YES
2: NO
3: YES
(one line per message)`;

    const response = await askAI(prompt, messages.length * 10);
    
    // Parse AI response
    const results = messages.map(msg => ({ ...msg, isToxic: false }));
    
    if (response) {
      console.log("[SafePlayAI] 🤖 Batch toxicity response:", response);
      
      // Parse each line like "1: YES" or "2: NO"
      const lines = response.split('\n');
      for (const line of lines) {
        const match = line.match(/(\d+)\s*[:\-\.]\s*(YES|NO)/i);
        if (match) {
          const index = parseInt(match[1]) - 1;
          const isToxic = match[2].toUpperCase() === 'YES';
          if (index >= 0 && index < results.length) {
            results[index].isToxic = isToxic;
            if (isToxic) {
              console.log("[SafePlayAI] ⚠️ TOXIC #" + (index + 1) + ":", results[index].text.substring(0, 40));
            }
          }
        }
      }
    } else {
      // Fallback: local check for each message
      console.log("[SafePlayAI] ⚠️ AI failed, using local fallback");
      const toxicWords = ['fuck', 'shit', 'bitch', 'cunt', 'dick', 'nigger', 'fag', 'retard'];
      for (const result of results) {
        result.isToxic = toxicWords.some(w => result.text.toLowerCase().includes(w));
        if (result.isToxic) {
          console.log("[SafePlayAI] ⚠️ TOXIC (local):", result.text.substring(0, 40));
        }
      }
    }
    
    const toxicCount = results.filter(r => r.isToxic).length;
    console.log("[SafePlayAI] 🧪 Batch result:", toxicCount, "toxic out of", messages.length);
    
    return results;
  }

  // Single message check (fallback)
  async function checkToxicity(text) {
    if (!text || text.length < 2 || text.length > 500) return false;
    
    const skipWords = ['send', 'type', 'enter', 'click', 'button', 'submit'];
    if (skipWords.includes(text.toLowerCase().trim())) return false;
    
    const results = await checkToxicityBatch([{ text, element: null }]);
    return results[0]?.isToxic || false;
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

  // Scan ALL containers - PARALLEL collection, SINGLE batch AI call
  async function scanAllContainers() {
    if (chatContainers.length === 0) {
      console.log("[SafePlayAI] ❌ No chat containers to scan");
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
    
    // STEP 2: Send ALL messages to AI in ONE batch (or batches of 20)
    if (allNewMessages.length > 0) {
      const batchSize = 20;
      const totalBatches = Math.ceil(allNewMessages.length / batchSize);
      
      for (let i = 0; i < allNewMessages.length; i += batchSize) {
        const batch = allNewMessages.slice(i, i + batchSize);
        const batchNum = Math.floor(i / batchSize) + 1;
        
        console.log("[SafePlayAI] 🧪 AI Batch", batchNum + "/" + totalBatches, "(" + batch.length + " messages)");
        
        const results = await checkToxicityBatch(batch);
        
        // Apply results immediately
        for (const result of results) {
          checkedTexts.add(result.textKey);
          
          if (result.isToxic) {
            toxicTexts.add(result.textKey);
            addToxicBadge(result.element);
          }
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
    if (isScanning) {
      console.log("[SafePlayAI] ⏳ Already scanning, skipping...");
      return;
    }
    
    isScanning = true;
    const currentURL = window.location.href;
    const currentInputSig = getInputSignature();
    
    console.log("[SafePlayAI] ───────────────────────────────────────────────────");
    console.log("[SafePlayAI] 🔄 PERIODIC SCAN");
    console.log("[SafePlayAI] URL:", currentURL);
    console.log("[SafePlayAI] Current containers:", chatContainers.length);
    
    // Check if URL changed
    if (currentURL !== lastURL) {
      console.log("[SafePlayAI] 🔄 URL CHANGED! Resetting...");
      chatContainers = [];
      checkedTexts = new Set();
      lastURL = currentURL;
      lastInputSignature = '';
    }
    
    // Check if inputs changed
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
      
      // Find new containers
      const newContainers = await findChatContainers();
      
      // Add new containers (avoid duplicates)
      for (const container of newContainers) {
        if (!chatContainers.includes(container)) {
          chatContainers.push(container);
          console.log("[SafePlayAI] 📦 Added new chat container");
        }
      }
    } else {
      console.log("[SafePlayAI] ✓ Inputs unchanged, scanning existing containers...");
    }
    
    // Scan all containers
    await scanAllContainers();
    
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

  console.log("[SafePlayAI] ⏳ Starting in 3 seconds...");
  console.log("[SafePlayAI] 💡 Commands: SafePlayAI.scan(), SafePlayAI.status(), SafePlayAI.reset(), SafePlayAI.test('text')");
  
  // Initial scan after 3 seconds
  setTimeout(() => {
    lastURL = window.location.href;
    mainScan();
    
    // Then scan every 10 seconds
    setInterval(mainScan, SCAN_INTERVAL);
    console.log("[SafePlayAI] 👁️ Scanning every", SCAN_INTERVAL/1000, "seconds");
  }, 3000);

})();
