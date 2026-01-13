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

  async function confirmChatWithAI(container, inputType) {
    if (!container) return false;
    
    // Get full DOM snapshot for context
    const domSnapshot = getDOMSnapshot();
    
    const className = (container.className || '').toString().substring(0, 150);
    const id = container.id || '';
    const childCount = container.children.length;
    const textPreview = (container.textContent || '').substring(0, 500).replace(/\s+/g, ' ');
    const hasInput = container.querySelector('input, textarea, [contenteditable], [role="textbox"]') !== null;
    
    console.log("[SafePlayAI] 🤖 Confirming container with AI:");
    console.log("[SafePlayAI]   Tag:", container.tagName);
    console.log("[SafePlayAI]   Class:", className.substring(0, 60));
    console.log("[SafePlayAI]   ID:", id);
    console.log("[SafePlayAI]   Children:", childCount);
    console.log("[SafePlayAI]   Has Input:", hasInput);
    console.log("[SafePlayAI]   Input Type:", inputType);
    
    const prompt = `Is this container a CHAT/MESSAGE area where users send text messages?

=== CONTAINER TO CHECK ===
- Tag: ${container.tagName}
- Class: "${className}"
- ID: "${id}"
- Children: ${childCount}
- Has input field: ${hasInput}
- Input type nearby: ${inputType}
- Text content preview: "${textPreview.substring(0, 400)}"

=== PAGE CONTEXT ===
Total inputs on page: ${domSnapshot.inputs.length}
Total containers: ${domSnapshot.containers.length}

=== CRITERIA FOR CHAT ===
A chat area has:
1. Multiple messages from users
2. An input field to type messages
3. Usually has class/id with: chat, message, conversation, thread

Answer ONLY: YES or NO`;

    const response = await askAI(prompt, 10);
    
    if (response) {
      const isChat = response.toUpperCase().includes('YES');
      console.log("[SafePlayAI] 🤖 AI confirmation:", isChat ? "✅ YES - It's a chat!" : "❌ NO - Not a chat");
      return isChat;
    }
    
    console.log("[SafePlayAI] 🤖 AI did not respond, using fallback check");
    // Fallback: if container has input and multiple children, consider it chat
    return hasInput && childCount >= 3;
  }

  // ============================================================================
  // FIND ALL CHAT CONTAINERS
  // ============================================================================

  // Let AI analyze FULL DOM and suggest chat containers
  async function askAIForChatContainers() {
    const domSnapshot = getDOMSnapshot();
    
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    console.log("[SafePlayAI] 🤖 ASKING AI TO FIND CHAT CONTAINERS");
    console.log("[SafePlayAI] 🤖 Sending FULL DOM to AI:");
    console.log("[SafePlayAI]   - Inputs:", domSnapshot.inputs.length);
    console.log("[SafePlayAI]   - Containers:", domSnapshot.containers.length);
    console.log("[SafePlayAI]   - Top-level elements:", domSnapshot.fullDOM.length);
    
    // Log all inputs for debugging
    console.log("[SafePlayAI] 📝 ALL INPUT ELEMENTS:");
    domSnapshot.inputs.forEach((inp, i) => {
      console.log(`[SafePlayAI]   ${i+1}. ${inp.tag} type="${inp.type}" placeholder="${inp.placeholder}" class="${inp.class}" disabled=${inp.disabled}`);
    });
    
    // Log containers with inputs
    const containersWithInputs = domSnapshot.containers.filter(c => c.hasInput);
    console.log("[SafePlayAI] 📦 CONTAINERS WITH INPUTS:", containersWithInputs.length);
    containersWithInputs.forEach((c, i) => {
      console.log(`[SafePlayAI]   ${i+1}. ${c.tag} class="${c.class}" id="${c.id}" children=${c.children}`);
    });
    
    const prompt = `You are analyzing a webpage DOM to find CHAT/MESSAGE areas where users type and send messages.

=== ALL INPUT ELEMENTS ON PAGE ===
${JSON.stringify(domSnapshot.inputs, null, 1)}

=== ALL CONTAINERS ON PAGE (with text preview) ===
${JSON.stringify(domSnapshot.containers.slice(0, 30), null, 1)}

=== PAGE STRUCTURE (top-level elements) ===
${JSON.stringify(domSnapshot.fullDOM, null, 1)}

=== YOUR TASK ===
Find the container(s) that are CHAT or MESSAGE areas. A chat area typically has:
1. An input field where users TYPE messages (input, textarea, contenteditable, role=textbox)
2. A list of messages from multiple users
3. Class/ID names containing: chat, message, conversation, thread, comment, feed

Look at ALL containers, especially those with "hasInput: true".
The chat container is usually the PARENT of the input field.

=== RESPONSE FORMAT ===
Return ONLY the class name(s) or ID(s) of chat container(s).
Format: CHAT: classname1, classname2
If no chat found: NONE

IMPORTANT: Look at the "class" and "id" fields carefully. Return the exact class/id string.`;

    const response = await askAI(prompt, 150);
    
    if (response) {
      console.log("[SafePlayAI] 🤖 AI RESPONSE:", response);
      return response;
    }
    
    console.log("[SafePlayAI] 🤖 AI did not respond");
    return null;
  }

  async function findChatContainers() {
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    console.log("[SafePlayAI] 🔍 STARTING CHAT CONTAINER DETECTION");
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    
    const inputs = findAllInputElements();
    
    if (inputs.length === 0) {
      console.log("[SafePlayAI] ❌ No input elements found on page");
      console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
      return [];
    }
    
    // First, ask AI to suggest chat containers from full DOM
    const aiSuggestion = await askAIForChatContainers();
    const suggestedSelectors = [];
    
    if (aiSuggestion && !aiSuggestion.toUpperCase().includes('NONE')) {
      // Extract class names and IDs from AI response
      // Look for patterns like: CHAT: classname, another-class
      const cleanResponse = aiSuggestion.replace(/CHAT:/gi, '').trim();
      const parts = cleanResponse.split(/[,\s]+/);
      
      for (const part of parts) {
        const cleaned = part.trim().replace(/['"]/g, '');
        if (cleaned.length > 2 && !['YES', 'NO', 'THE', 'AND', 'OR', 'IS', 'ARE', 'NONE'].includes(cleaned.toUpperCase())) {
          suggestedSelectors.push(cleaned);
        }
      }
      
      console.log("[SafePlayAI] 🤖 AI suggested selectors:", suggestedSelectors);
    } else {
      console.log("[SafePlayAI] 🤖 AI found no chat containers");
    }
    
    // Find containers from inputs (as backup/additional)
    const candidateMap = new Map();
    
    console.log("[SafePlayAI] 📦 Finding containers from input elements...");
    for (const { element, type, priority } of inputs) {
      const { container, score } = findContainerFromInput(element);
      if (container) {
        const existing = candidateMap.get(container);
        if (!existing || score > existing.score) {
          candidateMap.set(container, { score, inputType: type, priority, source: 'input-parent' });
          console.log("[SafePlayAI]   Found container from " + type + ": " + (container.className?.substring(0, 40) || container.tagName));
        }
      }
    }
    
    // Try to find containers by AI-suggested selectors
    console.log("[SafePlayAI] 📦 Looking for AI-suggested containers...");
    for (const selector of suggestedSelectors) {
      try {
        // Try as class
        let elements = document.querySelectorAll('.' + selector);
        if (elements.length === 0) {
          // Try as ID
          elements = document.querySelectorAll('#' + selector);
        }
        if (elements.length === 0) {
          // Try as partial class match
          elements = document.querySelectorAll('[class*="' + selector + '"]');
        }
        
        elements.forEach(el => {
          if (!candidateMap.has(el)) {
            candidateMap.set(el, { score: 15, inputType: 'ai-suggested', priority: 20, source: 'ai-suggestion' });
            console.log("[SafePlayAI]   ✅ Added AI-suggested: " + selector + " → " + el.tagName + "." + (el.className?.substring(0, 30) || ''));
          }
        });
      } catch (e) {
        console.log("[SafePlayAI]   ⚠️ Invalid selector:", selector);
      }
    }
    
    const candidates = Array.from(candidateMap.entries())
      .map(([container, data]) => ({ container, ...data }))
      .sort((a, b) => b.priority - a.priority);
    
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    console.log("[SafePlayAI] 📦 CANDIDATE CONTAINERS:", candidates.length);
    candidates.forEach((c, i) => {
      console.log(`[SafePlayAI]   ${i+1}. [P${c.priority}] [${c.source}] ${c.container.tagName}`);
      console.log(`[SafePlayAI]      Class: ${c.container.className?.substring(0, 60) || '(none)'}`);
      console.log(`[SafePlayAI]      ID: ${c.container.id || '(none)'}`);
    });
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    
    // If AI suggested containers, prioritize them
    const aiCandidates = candidates.filter(c => c.source === 'ai-suggestion');
    const inputCandidates = candidates.filter(c => c.source === 'input-parent');
    
    // Ask AI to confirm each candidate (AI suggestions first)
    const confirmed = [];
    const toCheck = [...aiCandidates, ...inputCandidates];
    
    console.log("[SafePlayAI] 🤖 Confirming candidates with AI...");
    for (const { container, inputType, source } of toCheck) {
      if (confirmed.length >= 3) {
        console.log("[SafePlayAI] ⏹️ Already found 3 chat containers, stopping");
        break;
      }
      
      console.log("[SafePlayAI] 🔍 Checking: " + container.tagName + " (" + source + ")");
      const isChat = await confirmChatWithAI(container, inputType);
      
      if (isChat) {
        confirmed.push(container);
        console.log("[SafePlayAI] ✅ CONFIRMED CHAT #" + confirmed.length + ": " + container.className?.substring(0, 40));
      }
    }
    
    console.log("[SafePlayAI] ═══════════════════════════════════════════════════");
    console.log("[SafePlayAI] 🎯 FINAL CONFIRMED CHAT CONTAINERS:", confirmed.length);
    confirmed.forEach((c, i) => {
      console.log(`[SafePlayAI]   Chat #${i+1}:`);
      console.log(`[SafePlayAI]     Tag: ${c.tagName}`);
      console.log(`[SafePlayAI]     Class: ${c.className?.substring(0, 80)}`);
      console.log(`[SafePlayAI]     ID: ${c.id || '(none)'}`);
      console.log(`[SafePlayAI]     Element:`, c);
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
