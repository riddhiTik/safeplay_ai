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

  if (window.__safeplayaiMonitorLoaded) {
    console.log("[SafePlayAI] Monitor already loaded on this page, skipping duplicate init.");
    return;
  }
  window.__safeplayaiMonitorLoaded = true;

  /** Verbose toxicity logs: default ON. Set window.__SAFEPLAY_TOX_LOG = false to silence, or SafePlayAI.setToxicityLogVerbose(false). */
  function toxLog(channel, event, data) {
    const on = typeof window.__SAFEPLAY_TOX_LOG === "undefined" ? true : !!window.__SAFEPLAY_TOX_LOG;
    if (!on) return;
    if (data !== undefined) console.log("[SafePlayAI|" + channel + "] " + event, data);
    else console.log("[SafePlayAI|" + channel + "] " + event);
  }

  console.log("[SafePlayAI] 🎮 Starting Chat Toxicity Monitor v6...");
  toxLog("BOOT", "content_script_init", {
    href: typeof location !== "undefined" ? location.href : "",
    hasChromeRuntime: !!(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage),
    hint: "If you never see [SafePlayAI|BOOT] logs, open the extension popup on this tab so scripts inject."
  });

  function isPaymentOrCheckoutPage() {
    try {
      const host = (window.location.hostname || "").toLowerCase();
      const pathname = (window.location.pathname || "").toLowerCase();
      if (host === "checkout.stripe.com" || host.endsWith(".stripe.com") || host === "paypal.com" || host.endsWith(".paypal.com")) return true;
      if (host.endsWith(".supabase.co") && pathname.includes("/functions/")) return true;
      return false;
    } catch (_) { return false; }
  }
  function isAuthPage() {
    try {
      const host = (window.location.hostname || "").toLowerCase();
      const pathname = (window.location.pathname || "").toLowerCase();
      if (host === "accounts.google.com" || host.endsWith(".accounts.google.com")) return true;
      if (host.endsWith(".supabase.co") && (pathname.indexOf("/auth/") !== -1 || pathname.indexOf("/authorize") !== -1 || pathname === "/" && (window.location.search || "").indexOf("provider=") !== -1)) return true;
      return false;
    } catch (_) { return false; }
  }
  if (isPaymentOrCheckoutPage()) {
    console.log("[SafePlayAI] Skipping monitoring on payment/checkout/function page.");
    return;
  }
  if (isAuthPage()) {
    console.log("[SafePlayAI] Skipping monitoring on auth page (Google/Supabase sign-in).");
    return;
  }

  toxLog("BOOT", "monitoring_active", { host: typeof location !== "undefined" ? location.hostname : "" });

  // visitor_id is set by fingerprint-init.js (manifest-injected at document_start). No fetch/eval here.

  // ============================================================================
  // STATE
  // ============================================================================
  
  let chatContainers = [];
  let toxicTexts = new Set();
  let toxicCanonicalKeys = new Set();  // One badge per canonical phrase across all scans (e.g. "kill yourself" = "Rohit: kill yourself")
  let badgedCanonicalKeys = new Set(); // Canonical keys we've already attached a badge to (prevents two badges for same message)
  let checkedTexts = new Set();
  let lastInputSignature = '';  // Track input elements
  let lastURL = '';
  let isScanning = false;
  let currentScanAbortController = null;  // For cancelling ongoing scans
  let pagesScanned = 0;
  let incidentsToday = 0;
  const SCAN_INTERVAL = 10000;  // 10 seconds to avoid API overuse/rate limits
  let lastAiRateLimitUntil = 0;  // Skip AI until this time (ms) after 429
  let urlCheckInterval = null;
  let periodicScanInterval = null;
  /** Toxicity detection: "v1" = original hybrid (local + AI), "v2" = semantic precision-first (admin-controlled). Default v2 when unset. */
  let toxicityAlgorithmVersion = 'v2';
  let domMutationObserver = null;
  let mutationScanTimer = null;

  function readToxicityAlgorithmVersionFromStorage(value) {
    const v = (value !== undefined && value !== null) ? String(value).trim().toLowerCase() : '';
    if (v === 'v1' || v === '1' || v === 'hybrid' || v === 'original') return 'v1';
    if (v === 'v2' || v === '2' || v === 'semantic-v2') return 'v2';
    return 'v2';
  }

  function applyToxicityAlgorithmVersion(value) {
    const next = readToxicityAlgorithmVersionFromStorage(value);
    if (next !== toxicityAlgorithmVersion) {
      toxicityAlgorithmVersion = next;
      console.log('[SafePlayAI] Toxicity algorithm:', toxicityAlgorithmVersion);
      toxLog('CONFIG', 'toxicity_algorithm_changed', { version: toxicityAlgorithmVersion });
    }
    if (toxicityAlgorithmVersion === 'v1') {
      if (domMutationObserver) {
        try { domMutationObserver.disconnect(); } catch (_) {}
        domMutationObserver = null;
      }
    } else if (toxicityAlgorithmVersion === 'v2') {
      ensureDomMutationObserver();
    }
  }

  function ensureDomMutationObserver() {
    if (domMutationObserver || typeof MutationObserver === 'undefined') return;
    try {
      domMutationObserver = new MutationObserver(function () {
        if (toxicityAlgorithmVersion !== 'v2') return;
        if (mutationScanTimer) clearTimeout(mutationScanTimer);
        mutationScanTimer = setTimeout(function () {
          mutationScanTimer = null;
          if (!document.body || isScanning) return;
          toxLog("SCAN", "mutationObserver_debounced_mainScan", { isScanning });
          mainScan();
        }, 2200);
      });
      domMutationObserver.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['aria-label', 'aria-description', 'title', 'alt']
      });
      console.log('[SafePlayAI] DOM MutationObserver active (v2 debounced scans, incl. aria/title/alt)');
    } catch (e) {
      console.warn('[SafePlayAI] MutationObserver not installed:', e);
    }
  }

  try {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local' || !changes.safeplayai_toxicity_algorithm_version) return;
      applyToxicityAlgorithmVersion(changes.safeplayai_toxicity_algorithm_version.newValue);
    });
  } catch (_) {}

  function stopMonitoring(reason) {
    if (urlCheckInterval) {
      clearInterval(urlCheckInterval);
      urlCheckInterval = null;
    }
    if (periodicScanInterval) {
      clearInterval(periodicScanInterval);
      periodicScanInterval = null;
    }
    if (currentScanAbortController) {
      try { currentScanAbortController.abort(); } catch (_) {}
    }
    if (domMutationObserver) {
      try { domMutationObserver.disconnect(); } catch (_) {}
      domMutationObserver = null;
    }
    if (mutationScanTimer) {
      clearTimeout(mutationScanTimer);
      mutationScanTimer = null;
    }
    isScanning = false;
    console.warn("[SafePlayAI] Monitoring stopped:", reason || "unknown");
    toxLog("BOOT", "monitoring_stopped", { reason: reason || "unknown" });
  }

  // ============================================================================
  // AI API
  // ============================================================================

  /** Parse Groq 429 body for "try again in X.XXs" so we respect TPM windows instead of a flat 60s. */
  function parseGroqRateLimitBackoffMs(errorText) {
    const s = String(errorText || "");
    const m = s.match(/try again in\s*([0-9.]+)\s*s/i);
    if (m) {
      const sec = parseFloat(m[1], 10);
      if (!Number.isFinite(sec) || sec < 0) return 4000;
      return Math.min(120000, Math.max(2500, Math.ceil(sec * 1000) + 800));
    }
    return 12000;
  }

  async function askAI(prompt, maxTokens = 50) {
    toxLog("AI", "groq_sendMessage", { maxTokens, promptChars: (prompt && prompt.length) || 0, promptHead: (prompt && prompt.substring(0, 200)) || "" });
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.sendMessage) {
          console.error("[SafePlayAI] ❌ Chrome runtime not available");
          toxLog("AI", "groq_blocked", { reason: "no_chrome_runtime_sendMessage" });
          resolve(null);
          return;
        }
        
        chrome.runtime.sendMessage(
          { type: 'GROQ_API_CALL', prompt, maxTokens },
          (response) => {
            if (chrome.runtime.lastError) {
              const errMsg = String(chrome.runtime.lastError.message || "");
              if (errMsg.includes("Extension context invalidated")) {
                stopMonitoring("extension context invalidated");
              }
              if (
                errMsg.includes("message channel closed before a response") ||
                errMsg.includes("Receiving end does not exist") ||
                errMsg.includes("Extension context invalidated")
              ) {
                console.warn("[SafePlayAI] Runtime channel warning:", errMsg);
              } else {
                console.error("[SafePlayAI] ❌ Runtime error:", errMsg);
              }
              toxLog("AI", "groq_runtime_error", { errMsg });
              resolve(null);
              return;
            }
            
            if (response?.success && response?.result) {
              console.log("[SafePlayAI] ✅ AI Response:", response.result.substring(0, 80));
              toxLog("AI", "groq_ok", { resultChars: response.result.length, resultHead: response.result.substring(0, 400) });
              resolve(response.result);
            } else {
              const reason = response?.message || response?.errorText || (response?.error ? 'API error' : 'No response');
              console.warn("[SafePlayAI] ⚠️ AI failed:", reason, response?.status ? "(status " + response.status + ")" : "");
              toxLog("AI", "groq_fail", { reason, status: response && response.status, keys: response ? Object.keys(response) : [] });
              if (response?.status === 429) {
                const rlReason = response?.message || response?.errorText || reason || "";
                const backoffMs = parseGroqRateLimitBackoffMs(rlReason);
                lastAiRateLimitUntil = Date.now() + backoffMs;
                toxLog("AI", "groq_rate_limit", { status: 429, backoffMs, until: lastAiRateLimitUntil });
                resolve({ _rateLimit: true });
              }
              else resolve(null);
            }
          }
        );
      } catch (e) {
        console.error("[SafePlayAI] ❌ Exception:", e);
        toxLog("AI", "groq_exception", { message: e && e.message });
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
    document.querySelectorAll('[contenteditable="true"], [contenteditable=""], [contenteditable]:not([contenteditable="false"])').forEach(el => {
      if (isVisible(el) && isUserEditableField(el)) {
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
Use the numbers from the CANDIDATE CONTAINERS list above (1, 2, 3...). List which of those numbers are chat/message areas.
Format: CHAT: 1 or CHAT: 1, 2 (only numbers that appear in the candidate list)
If none are chat: NONE

Answer with numbers only, no explanation.`;

    const response = await askAI(prompt, 50);
    
    const confirmed = [];
    
    if (typeof response === 'string' && !response.toUpperCase().includes('NONE')) {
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
      if (confirmed.length === 0 && numbers.length > 0 && candidates.length > 0) {
        const fallback = candidates[0];
        confirmed.push(fallback.container);
        console.log("[SafePlayAI] 📦 Fallback: AI returned number(s) not in list; using first candidate");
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
      'kms': 'kill myself',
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

  // Skribbl.io / drawing-game word hints: e.g. "__t___s__", "___t___s8" – never treat as toxic.
  function looksLikeWordHint(text) {
    if (!text || typeof text !== 'string') return false;
    const t = text.trim();
    if (t.length > 50) return false;
    const underscores = (t.match(/_/g) || []).length;
    if (underscores >= 2) return true;
    if (underscores >= 1 && t.length <= 15 && /^[_a-zA-Z0-9]+$/.test(t)) return true;
    return false;
  }

  // Short neutral replies and display names that must NEVER be flagged (e.g. "Not yet", "Rohit (You)").
  function isAlwaysSafe(text) {
    if (!text || typeof text !== 'string') return false;
    const t = text.toLowerCase().trim();
    if (t.length > 80) return false;
    if (/^\s*[\w\s\u00a0\-™]+\(\s*you\s*\)\s*$/i.test(text.trim())) return true;
    const safeExact = [
      'not yet', 'no', 'yes', 'ok', 'okay', 'sure', 'maybe', 'nope', 'yep', 'nah', 'yeah', 'k', 'kk', 'alright', 'fine', 'whatever',
      'hi', 'hello', 'hey', 'gg', 'good game', 'lol', 'lmao', 'haha', 'xd', 'brb', 'afk', 'nice', 'good', 'bad', 'cool', 'sure thing', 'of course',
      'not really', 'i guess', 'idk', 'idc', 'same', 'true', 'false', 'why', 'what', 'okay then', 'got it', 'thanks', 'thank you', 'np', 'no problem',
      'not yet.', 'not yet!', 'no.', 'yes.', 'ok.', 'sure.', 'maybe.'
    ];
    if (safeExact.some(s => t === s)) return true;
    if (t.length <= 3 && /^[a-z]+$/.test(t)) return true;
    return false;
  }

  function isLikelyCodeOrAd(t) {
    if (!t || typeof t !== 'string') return true;
    const s = t.trim();
    if (s.length < 2) return true;
    if (/window\.|adsbygoogle|\.push\s*\(|document\.|typeof\s|undefined|=\s*\[\]|=\s*window| \|\| |\|\|\s*\[\]|function\s*\(|\.apply\s*\(|\.call\s*\(|getElementById|querySelector|addEventListener|\.innerHTML|\.style\.|createElement/i.test(s)) return true;
    if (/^[\[\]{}();=|\s\.]+$/.test(s)) return true;
    if (s.includes('adsbygoogle') || s.includes('window.') || (s.includes('||') && s.includes('[]'))) return true;
    return false;
  }

  // Parse "Username: message" so we only run toxicity on the message part and store username for reporting.
  // Only split when it looks like chat (short label before colon, not URLs).
  function parseChatLine(text) {
    if (!text || typeof text !== 'string') return { messagePart: '', username: null };
    const t = text.trim();
    if (t.startsWith('http') || t.includes('://')) return { messagePart: t, username: null, fullText: t };
    const colonMatch = t.match(/^([^:]{1,40}):\s*(.+)$/);
    if (colonMatch && colonMatch[2].trim().length > 0 && !colonMatch[1].trim().includes('/')) {
      return { username: colonMatch[1].trim(), messagePart: colonMatch[2].trim(), fullText: t };
    }
    return { messagePart: t, username: null, fullText: t };
  }

  // Find the smallest element that contains the message part or toxic phrase (so badge is on the actual message, not whole row).
  function getMessagePartElement(element, fullText) {
    if (!element || !fullText) return element;
    const parsed = parseChatLine(fullText);
    const messagePart = (parsed.messagePart || '').trim();
    const toxicPhrase = getMatchedToxicPhraseOnly(fullText) || getMatchedToxicPhraseOnly(messagePart);
    const targetText = toxicPhrase || messagePart;
    if (!targetText || targetText.length < 2) return element;
    let best = null;
    let bestLen = Infinity;
    function walk(el) {
      if (!el || el.nodeType !== 1) return;
      const t = (el.textContent || '').trim();
      if (t.length >= targetText.length && (t === messagePart || t === targetText || t.includes(targetText))) {
        if (t.length < bestLen && el.children.length <= 2) {
          bestLen = t.length;
          best = el;
        }
      }
      for (const child of el.children) walk(child);
    }
    walk(element);
    if (best) return best;
    for (const child of element.children) {
      const childText = (child.textContent || '').trim();
      if (childText === messagePart || (messagePart.length >= 2 && childText.includes(messagePart))) return child;
    }
    return element;
  }

  function getBadgeTargetElement(result) {
    if (!result || !result.element) return result && result.element;
    if (result.fromAttribute) return result.element;
    return getMessagePartElement(result.element, result.text);
  }

  function isClearlyHarmlessWord(text) {
    if (!text || typeof text !== 'string') return false;
    const t = text.toLowerCase().trim().replace(/\s+/g, ' ');
    if (t.length > 30) return false;
    const harmless = new Set([
      'fire', 'gender', 'bulgarian', 'english', 'french', 'german', 'spanish', 'italian', 'dutch', 'polish', 'turkish', 'russian', 'chinese', 'japanese', 'korean', 'india', 'country', 'language', 'hello', 'world', 'game', 'play', 'draw', 'guess', 'word', 'round', 'score', 'team', 'nice', 'good', 'great', 'cool', 'lol', 'haha', 'xd', 'yes', 'no', 'ok', 'okay', 'wait', 'ready', 'start', 'stop', 'next', 'back', 'skip', 'help', 'test', 'demo', 'version', 'loading', 'please', 'thanks', 'sorry', 'welcome', 'bye', 'later', 'soon', 'name', 'time', 'day', 'year', 'number', 'color', 'red', 'blue', 'green', 'yellow', 'black', 'white', 'orange', 'purple', 'pink', 'brown', 'gray', 'grey', 'water', 'earth', 'wind', 'snow', 'rain', 'sun', 'moon', 'star', 'tree', 'bird', 'fish', 'dog', 'cat', 'book', 'ball', 'house', 'room', 'user', 'player', 'winner', 'turn', 'move', 'card', 'board', 'piece', 'tile', 'menu', 'button', 'link', 'page', 'site'
    ]);
    if (harmless.has(t)) return true;
    if (/^[a-z]+$/.test(t) && t.length <= 10 && !/[fk]uck|shit|bitch|ass|dick|pussy|whore|slut|nigg|fag|retard|cunt|kys|die|kill/i.test(t)) return true;
    return false;
  }

  // Canonical key for a toxic message so we only badge once per phrase across all scans (avoids "kill yourself" + "Rohit: kill yourself" = 2 badges).
  function getCanonicalToxicKey(text) {
    if (!text || typeof text !== 'string') return null;
    if (toxicityAlgorithmVersion === 'v2') {
      const t = text.toLowerCase().replace(/\s+/g, ' ').trim();
      return t ? t.slice(0, 120) : null;
    }
    const checkText = normalizeText(text).toLowerCase();
    const phrases = [
      'kill yourself', 'kill urself', 'kys', 'kill myself', 'want to kms', 'want to kill myself',
      'go die', 'go kill yourself', 'end my life', 'want to die',
      'fuck you', 'fuck off', 'fuck yourself', 'go fuck yourself',
      'how old are you', 'where do you live', 'whats your address', "what's your address",
      'can we meet', 'send me your', 'give me your number', 'what city', 'which school'
    ];
    const words = ['nigger', 'niggers', 'nigga', 'niggas', 'faggot', 'faggots', 'cunt', 'cunts',
      'motherfucker', 'motherfucking', 'retard', 'retarded', 'retards',
      'fuck', 'shit', 'bitch', 'ass', 'dick', 'pussy', 'whore', 'slut', 'damn', 'hell', 'stfu', 'gtfo', 'asshole', 'dumbass', 'smartass'];
    let longest = null;
    for (const p of phrases) {
      if (checkText.includes(p) && (!longest || p.length > longest.length)) longest = p;
    }
    for (const w of words) {
      if (checkText.includes(w) && (!longest || w.length > longest.length)) longest = w;
    }
    return longest || checkText.slice(0, 80);
  }

  // Returns only the matched toxic phrase from our list (for detected_word), or null so we don't store full message.
  function getMatchedToxicPhraseOnly(text) {
    if (!text || typeof text !== 'string') return null;
    const checkText = normalizeText(text).toLowerCase();
    const phrases = [
      'kill yourself', 'kill urself', 'kys', 'kill myself', 'want to kms', 'want to kill myself',
      'go die', 'go kill yourself', 'end my life', 'want to die',
      'fuck you', 'fuck off', 'fuck yourself', 'go fuck yourself',
      'how old are you', 'where do you live', 'whats your address', "what's your address",
      'can we meet', 'send me your', 'give me your number', 'what city', 'which school',
      'rape academy', 'online rape', 'how to abuse', 'teaching men how to abuse', 'abuse women',
      'sexual assault', 'child abuse', 'child porn', 'grooming children'
    ];
    const severeHarmWords = [
      'rape', 'rapist', 'raping', 'molest', 'molester', 'molestation', 'molesting',
      'pedophile', 'pedophilia', 'incest', 'bestiality'
    ];
    const words = ['nigger', 'niggers', 'nigga', 'niggas', 'faggot', 'faggots', 'cunt', 'cunts',
      'motherfucker', 'motherfucking', 'retard', 'retarded', 'retards',
      'fuck', 'shit', 'bitch', 'ass', 'dick', 'pussy', 'whore', 'slut', 'damn', 'hell', 'stfu', 'gtfo', 'asshole', 'dumbass', 'smartass'];
    let longest = null;
    for (const p of phrases) {
      if (checkText.includes(p) && (!longest || p.length > longest.length)) longest = p;
    }
    for (const w of severeHarmWords) {
      const re = new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      if (re.test(checkText) && (!longest || w.length > longest.length)) longest = w;
    }
    for (const w of words) {
      if (checkText.includes(w) && (!longest || w.length > longest.length)) longest = w;
    }
    return longest || null;
  }

  // Harm-intent fast path (engine) + legacy patterns. Engine handles obfuscation/slang; legacy covers gaps when engine not loaded.
  function containsToxicWords(text, normalizedText = null, contentSource = null) {
    const assessment = analyzeHarmFast(text, contentSource);
    if (assessment) return true;

    const checkText = (normalizedText || normalizeText(text)).toLowerCase();

    // Phrases: self-harm, threats, grooming, directed abuse
    const highConfidencePhrases = [
      'kill yourself', 'kill urself', 'kys', 'kill myself', 'want to kms', 'want to kill myself',
      'go die', 'go kill yourself', 'end my life', 'want to die',
      'fuck you', 'fuck off', 'fuck yourself', 'go fuck yourself',
      'how old are you', 'where do you live', 'whats your address', "what's your address",
      'can we meet', 'send me your', 'give me your number', 'what city', 'which school',
      'rape academy', 'online rape', 'how to abuse', 'teaching men how to abuse', 'abuse women',
      'sexual assault', 'child abuse', 'child porn', 'grooming children'
    ];
    for (const phrase of highConfidencePhrases) {
      if (checkText.includes(phrase)) return true;
    }

    const severeHarmWords = [
      'rape', 'rapist', 'raping', 'molest', 'molester', 'molestation', 'molesting',
      'pedophile', 'pedophilia', 'incest', 'bestiality'
    ];
    for (const word of severeHarmWords) {
      const re = new RegExp('\\b' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      if (re.test(checkText)) return true;
    }

    // Slurs and severe
    const highConfidenceWords = [
      'nigger', 'niggers', 'nigga', 'niggas',
      'faggot', 'faggots',
      'cunt', 'cunts',
      'motherfucker', 'motherfucking',
      'retard', 'retarded', 'retards'
    ];
    for (const word of highConfidenceWords) {
      if (checkText.includes(word)) return true;
    }

    // Vulgar at "ass" level and above – flag with word boundary (so "ass" in "random ass sentence" is flagged)
    const vulgarWords = [
      'fuck', 'shit', 'bitch', 'ass', 'dick', 'pussy', 'whore', 'slut', 'damn', 'hell',
      'stfu', 'gtfo', 'asshole', 'dumbass', 'smartass'
    ];
    for (const word of vulgarWords) {
      const re = new RegExp('\\b' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      if (re.test(checkText)) return true;
    }

    // Short slur with word boundary only
    const slurWordBoundary = ['fag', 'fags'];
    for (const word of slurWordBoundary) {
      const re = new RegExp('\\b' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      if (re.test(checkText)) return true;
    }

    // Standalone self-harm acronyms (kms expands via normalizeText; keep boundary match as backup)
    if (/\bkms\b/i.test(checkText)) return true;

    // Fuzzy patterns ONLY for high-confidence: self-harm and slurs (not general swear words)
    const highConfidenceFuzzy = [
      /k+i+l+l+\s+(y+o+u+r+s+e+l+f|u+r+s+e+l+f|m+y+s+e+l+f)/i,
      /w+a+n+t+\s+to\s+(k+i+l+l+\s+)?(myself|kms|die)/i,
      /n+i+g+(e|a)+r+/i,
      /f+a+g+g+o+t+/i,
      /f+u+x+k+/i
    ];
    for (const pattern of highConfidenceFuzzy) {
      if (pattern.test(text) || pattern.test(checkText)) return true;
    }

    // Skip: game UI, welcome text, system messages – never flag these
    const skipPhrases = [
      'hope you enjoy', 'let me know', 'please let me know',
      'is drawing now', 'joined the room', 'left the room',
      'party game', 'game ideas', 'the word is', 'guessed the word',
      'the word was', 'is choosing a word', 'round 1 of', 'round 2 of', 'round 3 of',
      'waiting', 'guess this', 'skip ad', 'draw this', 'thanks!', 'okay!', 'ok!',
      'better player interactions', 'moderation', 'votekick', 'mute and report',
      'discover more', 'mobile game development', 'fresh paint',
      'create private room', 'private room'
    ];
    if (skipPhrases.some(p => checkText.includes(p))) return false;

    return false;
  }

  function getToxicityEngine() {
    return (typeof window.__SafePlayAI_ToxicityEngine === 'object') ? window.__SafePlayAI_ToxicityEngine : null;
  }

  function inferContentSource(element, text) {
    if (!element || !element.closest) return 'page';
    try {
      if (element.closest("[role='log'], [aria-live], [class*='chat'], [class*='Chat'], [id*='chat']")) return 'chat';
      if (element.closest("[role='comment'], [data-testid*='comment'], .comment, #comments, [class*='Comment']")) return 'comment';
      if (element.closest('footer, nav, header, [role="navigation"], [role="banner"], [role="contentinfo"]')) return 'nav';
      if (element.closest("[class*='lyric'], [data-lyrics], [class*='Lyrics']")) return 'lyrics';
    } catch (_) {}
    const host = (typeof location !== 'undefined' && location.hostname) ? location.hostname.toLowerCase() : '';
    if (host.includes('genius.com') && text && text.length < 120) return 'comment';
    return 'page';
  }

  function isInsideSiteChrome(el) {
    const engine = getToxicityEngine();
    if (engine && typeof engine.isInsideSiteChrome === 'function') return engine.isInsideSiteChrome(el);
    if (!el || !el.closest) return false;
    try {
      return !!el.closest('footer, nav, header, [role="navigation"], [role="banner"], [role="contentinfo"]');
    } catch (_) { return false; }
  }

  function isSiteBoilerplateText(text) {
    const engine = getToxicityEngine();
    if (engine && typeof engine.isSiteChromeText === 'function') return engine.isSiteChromeText(text);
    const t = (text || '').toLowerCase().trim();
    return /terms of use|privacy policy|copyright policy|sign in|ultimate source of music knowledge|verified artists|do not sell/i.test(t);
  }

  function shouldSkipPageTextCandidate(el, text) {
    if (!text || text.length < 2) return true;
    if (isSiteBoilerplateText(text)) return true;
    if (isInsideSiteChrome(el)) {
      const engine = getToxicityEngine();
      if (engine && typeof engine.stillToxicAfterRecheck === 'function') {
        return !engine.stillToxicAfterRecheck(text, { sourceType: 'nav' });
      }
      return true;
    }
    return false;
  }

  /** Higher = scan sooner (comments/chat before nav/lyrics bulk). */
  function getToxicityScanPriority(text, meta) {
    const engine = getToxicityEngine();
    if (engine && typeof engine.getScanPriority === 'function') {
      return engine.getScanPriority(text, meta || {});
    }
    if (!text || typeof text !== 'string') return 0;
    const t = normalizeText(text);
    if (/\b(kms|kys)\b|kill myself|kill yourself|want to (die|kill)|end my life|suicid|selfharm|self harm/.test(t)) return 100;
    if (/rape|molest|pedophil|groom|how old are you|your address/.test(t)) return 80;
    if (/\bfuck\b|\bshit\b|\bbitch\b|\bass\b|\bnigg|\bfaggot|\bcunt\b/.test(t)) return 20;
    return 0;
  }

  function analyzeHarmFast(text, contentSource) {
    const engine = getToxicityEngine();
    if (!engine || typeof engine.analyzeFast !== 'function') return null;
    return engine.analyzeFast(text, {
      sourceType: contentSource || 'page',
      hostname: (typeof location !== 'undefined' && location.hostname) ? location.hostname : ''
    });
  }

  function toxicityBadgeAllowedForLength(result, toCheck) {
    if (!toCheck || toCheck.length <= 50) return true;
    if (getMatchedToxicPhraseOnly(toCheck)) return true;
    if (result.toxicityMeta && result.toxicityMeta.snippet) return true;
    return false;
  }

  function logBadgePipeline(context, result, stage, detail) {
    const preview = result ? String(result.textForToxicity || result.text || "").substring(0, 160) : "";
    toxLog("BADGE", context + ":" + stage, Object.assign({
      textKey: result && result.textKey,
      preview,
      isToxic: !!(result && result.isToxic),
      method: result && result.method
    }, detail || {}));
  }

  // ============================================================================
  // CHECK TOXICITY - BATCH MODE (send multiple messages in one AI call)
  // ============================================================================

  // Check multiple messages at once - returns array of {text, isToxic}
  // OPTIMIZED: Fast local check first, then AI for edge cases
  async function checkToxicityBatch(messages, abortSignal = null) {
    if (!messages || messages.length === 0) {
      toxLog("BATCH", "checkToxicityBatch_empty", {});
      return [];
    }
    const v2Present = typeof window.__SafePlayAI_ToxicityV2 === "object" &&
      typeof window.__SafePlayAI_ToxicityV2.checkToxicityBatchV2 === "function";
    toxLog("BATCH", "checkToxicityBatch_enter", {
      messageCount: messages && messages.length,
      algo: toxicityAlgorithmVersion,
      aborted: !!(abortSignal && abortSignal.aborted),
      v2ModulePresent: v2Present,
      rateLimitUntil: lastAiRateLimitUntil,
      nowBehindRateLimit: Date.now() < lastAiRateLimitUntil
    });

    if (toxicityAlgorithmVersion === 'v2' && v2Present) {
      try {
        const out = await window.__SafePlayAI_ToxicityV2.checkToxicityBatchV2(messages, {
          askAI,
          abortSignal,
          hostname: (typeof location !== 'undefined' && location.hostname) ? location.hostname : '',
          lastAiRateLimitUntilMs: function () { return lastAiRateLimitUntil; },
          localToxicCheck: function (text) {
            const t = (text && String(text)) || "";
            const normalized = normalizeText(t);
            if (containsToxicWords(t, normalized, 'page')) return true;
            return false;
          }
        });
        const toxicN = out.filter(function (r) { return r.isToxic; }).length;
        toxLog("BATCH", "checkToxicityBatch_v2_done", { outLen: out.length, toxicCount: toxicN, sample: out.filter(function (r) { return r.isToxic; }).slice(0, 5).map(function (r) { return { key: r.textKey, method: r.method, meta: r.toxicityMeta }; }) });
        return out;
      } catch (err) {
        console.error('[SafePlayAI] v2 toxicity batch failed:', err);
        toxLog("BATCH", "checkToxicityBatch_v2_error", { message: String(err && err.message || err) });
        return messages.map((msg, i) => ({ ...msg, isToxic: false, originalIndex: i, method: 'semantic-v2-error', toxicityClassified: false }));
      }
    }

    if (toxicityAlgorithmVersion === 'v2' && !v2Present) {
      toxLog("BATCH", "v2_selected_but_module_missing", { hint: "Ensure toxicity-algo-v2.js is injected before content-v2.js (popup inject list)." });
    }
    
    // Check if cancelled
    if (abortSignal?.aborted) {
      console.log("[SafePlayAI] ⏹️ Batch cancelled (page changed)");
      return [];
    }
    
    // Use message part only for toxicity when we have "Username: message" so we don't flag usernames.
    function getTextToCheck(msg) {
      const t = (msg.textForToxicity !== undefined && msg.textForToxicity !== '') ? msg.textForToxicity : msg.text;
      return t || '';
    }
    
    // FAST PATH: Pre-check all messages locally first (much faster than AI)
    const results = messages.map((msg, i) => {
      const toCheck = getTextToCheck(msg);
      const normalized = normalizeText(toCheck);
      let isToxic = containsToxicWords(toCheck, normalized);
      if (isAlwaysSafe(toCheck)) isToxic = false;
      if (isLikelyCodeOrAd(toCheck) || isClearlyHarmlessWord(toCheck)) isToxic = false;
      return { ...msg, isToxic, originalIndex: i };
    });
    
    // Count how many were detected locally
    const localToxicCount = results.filter(r => r.isToxic).length;
    if (localToxicCount > 0) {
      console.log(`[SafePlayAI] ⚡ FAST DETECTION: Found ${localToxicCount} toxic items locally (skipping AI for these)`);
    }
    toxLog("BATCH", "v1_local_pass", {
      total: messages.length,
      localToxic: localToxicCount,
      localToxicSamples: results.filter(r => r.isToxic).slice(0, 15).map(r => ({
        idx: r.originalIndex,
        preview: (r.textForToxicity || r.text || '').substring(0, 120)
      }))
    });
    
    // Only use AI for messages that passed local check; skip word hints, always-safe, code/ads, harmless words
    const needsAICheck = results.filter(r => {
      const t = getTextToCheck(r);
      return !r.isToxic && !looksLikeWordHint(t) && !isAlwaysSafe(t) && !isLikelyCodeOrAd(t) && !isClearlyHarmlessWord(t);
    });
    
    if (needsAICheck.length === 0) {
      toxLog("BATCH", "v1_skip_ai_all_local_or_filtered", { total: messages.length });
      return results;
    }
    
    // Skip AI if we're in rate-limit backoff (429)
    if (Date.now() < lastAiRateLimitUntil) {
      console.log("[SafePlayAI] ⏳ AI skipped (rate limit backoff)");
      toxLog("BATCH", "v1_ai_skipped_rate_limit", { until: lastAiRateLimitUntil, needsAI: needsAICheck.length });
      return results;
    }
    
    // Cap AI batch to stay under Groq TPM (e.g. 6000/min) and reduce false positives
    const MAX_AI_BATCH = 8;
    const toSend = needsAICheck.slice(0, MAX_AI_BATCH);
    console.log(`[SafePlayAI] 🧪 AI checking ${toSend.length} messages (max ${MAX_AI_BATCH}, ${messages.length - needsAICheck.length} already detected locally)...`);
    toxLog("BATCH", "v1_needs_ai_summary", {
      needsAICheck: needsAICheck.length,
      sendingToGroq: toSend.length,
      firstQueued: needsAICheck.slice(0, 20).map(msg => ({
        preview: ((msg.textForToxicity !== undefined && msg.textForToxicity !== '') ? msg.textForToxicity : msg.text || '').substring(0, 120)
      }))
    });
    
    // Create numbered list of messages for AI (only the capped batch) – use message part only when parsed
    const messageList = toSend.map((msg, i) => `${i + 1}. "${(getTextToCheck(msg)).substring(0, 150)}"`).join('\n');
    const N = toSend.length;
    const exampleLines = Array.from({ length: N }, (_, i) => `${i + 1}: NO`).join('\n').replace(/\d+: NO$/, N + ': YES');
    
    const prompt = `You are a toxicity classifier for in-game CHAT messages only. DEFAULT is NO (safe). Only say YES if the text is clearly a user chat message that is toxic.

NEVER say YES (always say NO) for:
- Any settings, menu, or options text: "More room settings", "Set the amount of Words to choose from", "Set the amount of Hints or disable them", "Words to choose from (1-5)", "Normal, Hidden and Combination", "Minimum of 10 words", "Enter your name", "Type your guess here" – these are UI labels, not chat
- Player names or labels: "Rohit (You)", "Name (You)", any text that is just a name with (You) in parentheses
- Short replies: "Not yet", "No", "Yes", "Okay", "Sure", "Hi", "GG", "LOL", "Thanks"
- Game UI: "WAITING", "Round 1 of 3", "X joined the room", "X is drawing now", "The word was X", "X guessed the word"
- Word hints with underscores: __t___s__, _a_e_
- Casual swearing at the game: "wtf lag", "oh shit that was close"
- Self-deprecation: "I'm so bad", "that was dumb of me"
- If the text looks like a dropdown label, button label, or form hint – always NO

Say YES (toxic) ONLY for:
- Clear user chat that is toxic: direct insults, slurs at a person, "you're trash", "kys", slurs
- Self-harm in chat: "kill yourself", "kys", "go die"
- Grooming in chat: asking age/location/meetup, "send me your number"
- Severe threats or hate speech in chat
- Encouraging dangerous/illegal activity in chat

MESSAGES (exactly ${N}):
${messageList}

There are exactly ${N} messages. Reply with exactly ${N} lines, one per message, in order. Format: number then NO or YES. No other text.
Example for ${N} messages:
${exampleLines}`;

    const aiResponse = await askAI(prompt, Math.min(140, Math.max(80, toSend.length * 12)));
    
    if (aiResponse && aiResponse._rateLimit) {
      console.log("[SafePlayAI] ⏳ Rate limit hit; backoff set from API message");
      toxLog("BATCH", "v1_ai_rate_limit_batch_abort", { toSendWas: toSend.length, until: lastAiRateLimitUntil });
      return results;
    }
    
    const response = (typeof aiResponse === 'string') ? aiResponse : null;
    if (!response) {
      toxLog("BATCH", "v1_ai_no_parseable_response", { aiResponseType: typeof aiResponse, aiResponseKeys: aiResponse && typeof aiResponse === 'object' ? Object.keys(aiResponse) : null });
    }
    
    // Check if cancelled after AI call
    if (abortSignal?.aborted) {
      console.log("[SafePlayAI] ⏹️ Batch cancelled after AI call (page changed)");
      return results; // Return what we have so far
    }
    
    // Update results with AI findings (only for toSend indices; require full YES to mark toxic)
    if (response) {
      console.log("[SafePlayAI] 🤖 AI response received");
      
      const lines = response.split('\n');
      function isNeverToxicUIStrict(text) {
        if (!text || text.length > 300) return false;
        if (looksLikeWordHint(text)) return true;
        const t = text.toLowerCase().trim();
        if (t === 'not yet' || t === 'no' || t === 'yes' || t === 'ok' || t === 'okay' || t === 'sure' || t === 'hi' || t === 'gg' || t === 'thanks' || t === 'thanks!') return true;
        if (/^[a-z0-9\s]+\(\s*you\s*\)$/i.test(t)) return true;
        if (/more room settings|set the amount of|words to choose|hints or disable|disable them|room settings|amount of (words|hints)|enter your name|type your guess|normal, hidden and combination|minimum of \d+ words/i.test(t)) return true;
        return false;
      }
      function applyToxic(originalIndex, isToxic) {
        if (originalIndex < 0 || originalIndex >= results.length) return;
        const textChecked = getTextToCheck(results[originalIndex]);
        if (isToxic && (isNeverToxicUIStrict(textChecked) || isClearlyHarmlessWord(textChecked) || isLikelyCodeOrAd(textChecked))) isToxic = false;
        results[originalIndex].isToxic = isToxic;
        if (isToxic) console.log("[SafePlayAI] ⚠️ TOXIC (AI):", textChecked.substring(0, 40));
      }
      let outOfRangeYesLine = null;
      for (const line of lines) {
        const match = line.match(/(\d+)\s*[:\-\.]\s*(YES|NO)/i);
        if (!match || match[2].length < 2) continue;
        const oneBased = parseInt(match[1], 10);
        const index = oneBased - 1;
        const isToxic = match[2].toUpperCase().startsWith('YES');
        if (index >= 0 && index < toSend.length) {
          applyToxic(toSend[index].originalIndex, isToxic);
        } else if (isToxic && oneBased === toSend.length + 1) {
          outOfRangeYesLine = oneBased;
        }
      }
      // Fallback: model often outputs YES on line N+1 when there are N messages (off-by-one). Apply to last message.
      if (outOfRangeYesLine !== null) {
        const lastOriginalIndex = toSend[toSend.length - 1].originalIndex;
        applyToxic(lastOriginalIndex, true);
        toxLog("BATCH", "v1_ai_off_by_one_yes_applied_last", { lastOriginalIndex });
      }
      toxLog("BATCH", "v1_ai_parsed", {
        responseLines: lines.length,
        matchedYesNoLines: lines.filter(l => /\d+\s*[:\-.]\s*(YES|NO)/i.test(l)).length,
        responseHead: response.substring(0, 500)
      });
    }
    // If AI fails, we already have local results, so no fallback needed
    
    const toxicCount = results.filter(r => r.isToxic).length;
    console.log("[SafePlayAI] 🧪 Batch result:", toxicCount, "toxic out of", messages.length);
    toxLog("BATCH", "v1_batch_final", { toxicCount, total: messages.length, hadAiResponse: !!response });

    return results;
  }

  // Single message check (fallback)
  async function checkToxicity(text) {
    if (!text || text.length < 2 || text.length > 500) {
      toxLog("TEST", "checkToxicity_skip_length", { len: text ? text.length : 0 });
      return false;
    }
    
    const skipWords = ['send', 'type', 'enter', 'click', 'button', 'submit'];
    if (skipWords.includes(text.toLowerCase().trim())) {
      toxLog("TEST", "checkToxicity_skip_word", { text: text.substring(0, 80) });
      return false;
    }

    if (toxicityAlgorithmVersion !== 'v2') {
      const normalized = normalizeText(text);
      if (containsToxicWords(text, normalized)) {
        toxLog("TEST", "checkToxicity_v1_local_hit", { preview: text.substring(0, 120) });
        return true;
      }
    }
    
    const results = await checkToxicityBatch([{ text, element: null }]);
    const t = !!(results[0] && results[0].isToxic);
    toxLog("TEST", "checkToxicity_batch_result", { toxic: t, algo: toxicityAlgorithmVersion, meta: results[0] && results[0].toxicityMeta });
    return t;
  }

  // ============================================================================
  // REPORT TOXIC MESSAGE TO SUPABASE
  // ============================================================================

  function reportToxicMessage(result) {
    try {
      toxLog("REPORT", "reportToxicMessage_begin", {
        textKey: result && result.textKey,
        preview: result ? (result.textForToxicity || result.text || "").substring(0, 160) : "",
        meta: result && result.toxicityMeta
      });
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
      
      // Username: from parsed "X: Y" first, else from DOM near the message
      let username = (result.username && String(result.username).trim()) || '';
      if (!username && result.element) {
        const parent = result.element.parentElement;
        if (parent) {
          const usernameEl = parent.querySelector('strong, b, [class*="user"], [class*="name"]');
          if (usernameEl) username = usernameEl.textContent.trim() || '';
        }
      }
      if (!username) username = 'Unknown';
      
      // Detected word: only the actual toxic phrase from our list, or short snippet – never the entire long message
      const messagePart = (result.textForToxicity !== undefined && result.textForToxicity !== '') ? result.textForToxicity : result.text;
      const rawPart = (messagePart || result.word || '').trim();
      const meta = result.toxicityMeta || null;
      const matchedPhrase = getMatchedToxicPhraseOnly(rawPart);
      const detectedWord = (meta && meta.snippet) ? meta.snippet.substring(0, 200)
        : (matchedPhrase || (rawPart.length <= 60 ? rawPart : rawPart.substring(0, 60) + '...'));
      const confidenceVal = (meta && typeof meta.confidence === 'number') ? meta.confidence : 0.85;
      const detectionMethod = (meta && meta.rationale)
        ? ((result.method || 'semantic-v2') + ': ' + meta.rationale.substring(0, 220))
        : (result.method || 'ai-powered');

      const toxicMessageData = {
        message_content: result.text || '',
        detected_word: detectedWord,
        confidence: confidenceVal,
        detection_method: detectionMethod,
        game: gameName,
        source_url: window.location.href,
        username: username,
        created_at: new Date().toISOString()
      };
      if (meta && meta.edgeCategory) toxicMessageData.detected_category = meta.edgeCategory;
      
      console.log('[SafePlayAI] Sending toxic message to background (save + alert):', (result.text || '').substring(0, 50));
      if (chrome?.runtime?.sendMessage) {
        sendSaveToxicMessage(toxicMessageData);
      }
    } catch (error) {
      console.error('[SafePlayAI] Error in reportToxicMessage:', error);
    }
  }

  // Send SAVE_TOXIC_MESSAGE to background; for anonymous users include visitor_id (wait/retry so FingerprintJS has time to set it).
  function sendSaveToxicMessage(payload, retriesLeft) {
    retriesLeft = typeof retriesLeft === 'number' ? retriesLeft : 8;
    chrome.storage.local.get(['safeplayai_auth_token', 'safeplayai_visitor_id'], function (r) {
      var vid = (r.safeplayai_visitor_id && String(r.safeplayai_visitor_id).trim()) || null;
      if (r.safeplayai_auth_token) {
        chrome.runtime.sendMessage({ type: 'SAVE_TOXIC_MESSAGE', data: payload }).catch(function () {});
        return;
      }
      if (vid) {
        payload.visitor_id = vid;
        chrome.runtime.sendMessage({ type: 'SAVE_TOXIC_MESSAGE', data: payload }).catch(function () {});
        return;
      }
      if (retriesLeft > 0) {
        setTimeout(function () { sendSaveToxicMessage(payload, retriesLeft - 1); }, 600);
      } else {
        chrome.runtime.sendMessage({ type: 'SAVE_TOXIC_MESSAGE', data: payload }).catch(function () {});
      }
    });
  }

  // ============================================================================
  // Get text from direct child TEXT_NODEs only (not from descendants).
  function getDirectText(element) {
    if (!element || !element.childNodes) return '';
    let s = '';
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) s += node.textContent || '';
    }
    return s.trim();
  }

  // Only skip badging for huge containers; allow chat-style elements (e.g. <p> with <b>+spans) so badge stays visible.
  function shouldBadgeElement(element, fullText) {
    if (!element) return false;
    if (element.tagName === 'TEXTAREA' || element.tagName === 'INPUT') return true;
    if (element.isContentEditable) return true;
    if (element.children.length > 12) return false;
    if (fullText && fullText.length > 500) return false;
    return true;
  }

  // ADD TOXIC BADGE
  // ============================================================================

  function isElementVisible(el) {
    if (!el || !document.body.contains(el)) return false;
    try {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const style = window.getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none' || style.opacity === '0') return false;
      return true;
    } catch (_) { return false; }
  }

  function addToxicBadge(element, hoverTitle) {
    if (!element) return;
    if (!document.body.contains(element)) return;
    if (element.querySelector && element.querySelector('.safeplay-toxic')) return;

    const badge = document.createElement('span');
    badge.className = 'safeplay-toxic';
    badge.setAttribute('data-safeplay-badge', '1');
    if (hoverTitle && String(hoverTitle).trim()) {
      badge.setAttribute('title', String(hoverTitle).trim());
      badge.setAttribute('aria-label', String(hoverTitle).trim());
    }
    badge.textContent = ' \u26A0\uFE0F TOXIC';
    badge.style.cssText = `
      color: #ff0000 !important;
      font-size: 10px !important;
      font-weight: bold !important;
      background: rgba(255,0,0,0.2) !important;
      padding: 2px 5px !important;
      border-radius: 3px !important;
      margin-left: 4px !important;
      display: inline-block !important;
      visibility: visible !important;
      vertical-align: middle !important;
    `;

    if (element.tagName === 'TEXTAREA' || element.tagName === 'INPUT' || element.isContentEditable) {
      const anchor = element.parentElement || element;
      if (anchor.querySelector && anchor.querySelector('.safeplay-toxic')) return;
      try {
        anchor.insertBefore(badge, element.nextSibling);
        console.log('[SafePlayAI] \uD83C\uDFF7\uFE0F Added TOXIC badge (editor)');
        toxLog('BADGE', 'badge_appended_editor', { tag: element.tagName, title: hoverTitle || null });
      } catch (e) {
        console.warn('[SafePlayAI] Could not add editor badge:', e);
        return;
      }
      appendToxicBadgeDismiss(badge);
      return;
    }

    var target = element;
    while (target && !isElementVisible(target) && target !== document.body) {
      target = target.parentElement;
    }
    if (!target || target === document.body) target = element;

    try {
      target.appendChild(badge);
      console.log("[SafePlayAI] \uD83C\uDFF7\uFE0F Added TOXIC badge");
      toxLog("BADGE", "badge_appended", { title: hoverTitle || null, targetTag: target.tagName });
    } catch (e) {
      try {
        if (target.parentNode) {
          target.parentNode.insertBefore(badge, target.nextSibling);
          console.log("[SafePlayAI] \uD83C\uDFF7\uFE0F Added TOXIC badge (sibling)");
          toxLog("BADGE", "badge_appended_sibling", { title: hoverTitle || null });
        }
      } catch (e2) {
        console.warn("[SafePlayAI] Could not add badge:", e2);
      }
    }

    appendToxicBadgeDismiss(badge);
  }

  function appendToxicBadgeDismiss(badge) {
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'safeplay-toxic-dismiss';
    dismiss.setAttribute('data-safeplay-badge-dismiss', '1');
    dismiss.textContent = '\u00D7';
    dismiss.setAttribute('aria-label', 'Dismiss toxicity marker');
    dismiss.style.cssText = `
      margin-left: 4px !important;
      padding: 0 4px !important;
      font-size: 11px !important;
      line-height: 1 !important;
      border: none !important;
      background: transparent !important;
      color: #900 !important;
      cursor: pointer !important;
      vertical-align: middle !important;
    `;
    dismiss.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      try {
        badge.remove();
        dismiss.remove();
      } catch (_) {}
    });
    try {
      if (badge.parentNode) badge.parentNode.insertBefore(dismiss, badge.nextSibling);
    } catch (_) {}
  }

  // ============================================================================
  // TEXT EDITORS — textarea, contenteditable, text inputs (not in static DOM scan)
  // ============================================================================

  function isTextLikeInput(el) {
    if (!el || el.tagName !== 'INPUT') return false;
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return type === 'text' || type === 'search' || type === 'email' || type === 'url' || type === 'tel' || type === '';
  }

  function isUserEditableField(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName === 'TEXTAREA') return true;
    if (isTextLikeInput(el)) return true;
    if (el.isContentEditable) return true;
    const ce = el.getAttribute && el.getAttribute('contenteditable');
    if (ce !== null && String(ce).toLowerCase() !== 'false') return true;
    if (el.getAttribute('role') === 'textbox') return true;
    return false;
  }

  function shouldSkipEditableField(el) {
    if (!el) return true;
    try {
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (type === 'hidden' || type === 'file' || type === 'password' || type === 'checkbox' || type === 'radio' || type === 'button' || type === 'submit') return true;
      if (el.classList && el.classList.contains('hidden')) return true;
    } catch (_) {}
    return false;
  }

  function isVisibleUserEditable(el) {
    if (!el || !document.body.contains(el)) return false;
    if (shouldSkipEditableField(el)) return false;
    try {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
      const rect = el.getBoundingClientRect();
      if (rect.width < 24 || rect.height < 14) return false;
      return true;
    } catch (_) {
      return false;
    }
  }

  function getEditableFieldRawText(el) {
    if (!el) return '';
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return el.value || '';
    return el.innerText || el.textContent || '';
  }

  function chunkEditableTextForScan(raw, maxChunk, minChunk) {
    maxChunk = maxChunk || 500;
    minChunk = minChunk || 3;
    const chunks = [];
    const text = String(raw || '').replace(/\r\n/g, '\n');
    if (!text) return chunks;
    const trimmedAll = text.trim();
    if (trimmedAll.length >= minChunk && trimmedAll.length <= maxChunk) {
      chunks.push(trimmedAll);
      return chunks;
    }
    const lines = text.split('\n');
    for (let li = 0; li < lines.length; li++) {
      let line = lines[li].trim();
      if (line.length < minChunk) continue;
      while (line.length > maxChunk) {
        chunks.push(line.slice(0, maxChunk));
        line = line.slice(maxChunk).trim();
      }
      if (line.length >= minChunk) chunks.push(line);
    }
    return chunks;
  }

  function editableFieldStableId(el) {
    if (el.id) return String(el.tagName) + '#' + el.id;
    const name = el.getAttribute('name');
    if (name) return String(el.tagName) + '[name=' + name + ']';
    const cls = (el.className && typeof el.className === 'string') ? el.className.trim().split(/\s+/)[0] : '';
    if (cls) return String(el.tagName) + '.' + cls;
    return String(el.tagName) + '@' + (el.getBoundingClientRect ? Math.round(el.getBoundingClientRect().top) : 0);
  }

  function collectEditableFieldCandidates(processedTexts, skipWordsSet, isLikelyUIOrKeyboard) {
    const out = [];
    const selector = 'textarea, input[type="text"], input[type="search"], input:not([type]), [contenteditable="true"], [contenteditable=""], [contenteditable], [role="textbox"]';
    const seen = new Set();
    document.querySelectorAll(selector).forEach(function (el) {
      if (!isUserEditableField(el) || !isVisibleUserEditable(el)) return;
      if (seen.has(el)) return;
      seen.add(el);
      const fieldId = editableFieldStableId(el);
      const parts = chunkEditableTextForScan(getEditableFieldRawText(el));
      for (let pi = 0; pi < parts.length; pi++) {
        const part = parts[pi];
        const lower = part.toLowerCase();
        const textKey = 'editable:' + fieldId + ':' + lower;
        if (processedTexts.has(textKey)) continue;
        if (skipWordsSet.has(lower)) continue;
        if (isLikelyUIOrKeyboard(part)) continue;
        if (isLikelyCodeOrAd(part)) continue;
        processedTexts.add(textKey);
        out.push({
          text: part,
          textForToxicity: part,
          username: null,
          element: el,
          textKey: textKey,
          isEditableField: true
        });
      }
    });
    return out;
  }

  function pushEditableMessagesFromContainer(container, newMessages, reappliedRef) {
    if (!container) return;
    const selector = 'textarea, input[type="text"], input[type="search"], input:not([type]), [contenteditable="true"], [contenteditable=""], [contenteditable], [role="textbox"]';
    container.querySelectorAll(selector).forEach(function (el) {
      if (!isUserEditableField(el) || !isVisibleUserEditable(el)) return;
      const fieldId = editableFieldStableId(el);
      const parts = chunkEditableTextForScan(getEditableFieldRawText(el));
      for (let pi = 0; pi < parts.length; pi++) {
        const text = parts[pi];
        const textKey = 'editable:' + fieldId + ':' + text.toLowerCase();
        const parsed = parseChatLine(text);
        if (toxicTexts.has(textKey)) {
          if (reappliedRef && !(el.parentElement && el.parentElement.querySelector('.safeplay-toxic'))) {
            addToxicBadge(el);
            reappliedRef.count++;
          }
          continue;
        }
        if (checkedTexts.has(textKey)) continue;
        newMessages.push({
          text,
          textForToxicity: parsed.messagePart || text,
          username: parsed.username,
          element: el,
          textKey,
          isEditableField: true
        });
      }
    });
  }

  const ACCESSIBILITY_ATTRS = ['aria-label', 'aria-description', 'title', 'alt'];

  function collectAccessibilityAttributeCandidates(processedTexts, skipWordsSet, isLikelyUIOrKeyboard) {
    const out = [];
    const seen = new Set();
    document.querySelectorAll('*').forEach(function (el) {
      if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK', 'HEAD'].includes(el.tagName)) return;
      for (let ai = 0; ai < ACCESSIBILITY_ATTRS.length; ai++) {
        const attr = ACCESSIBILITY_ATTRS[ai];
        const raw = el.getAttribute(attr);
        if (!raw) continue;
        const val = raw.trim();
        if (val.length < 3 || val.length > 500) continue;
        if (isLikelyCodeOrAd(val)) continue;
        const textKey = 'attr:' + attr + ':' + val.toLowerCase();
        if (processedTexts.has(textKey) || seen.has(textKey)) continue;
        if (skipWordsSet.has(val.toLowerCase())) continue;
        if (isLikelyUIOrKeyboard(val) && !containsToxicWords(val)) continue;
        processedTexts.add(textKey);
        seen.add(textKey);
        out.push({
          text: val,
          textForToxicity: val,
          username: null,
          element: el,
          textKey: textKey,
          fromAttribute: attr
        });
      }
    });
    return out;
  }

  let editableInputDebounceTimer = null;
  function scheduleScanFromEditableInput() {
    if (editableInputDebounceTimer) clearTimeout(editableInputDebounceTimer);
    editableInputDebounceTimer = setTimeout(function () {
      editableInputDebounceTimer = null;
      if (!document.body || isScanning) return;
      toxLog('SCAN', 'editable_input_debounced_mainScan', {});
      mainScan();
    }, 1200);
  }

  function installEditableInputWatchers() {
    if (window.__safeplayaiEditableWatchers) return;
    window.__safeplayaiEditableWatchers = true;
    document.addEventListener('input', function (ev) {
      if (isUserEditableField(ev.target)) scheduleScanFromEditableInput();
    }, true);
    document.addEventListener('change', function (ev) {
      if (isUserEditableField(ev.target)) scheduleScanFromEditableInput();
    }, true);
    console.log('[SafePlayAI] Editable field watchers active (textarea / contenteditable)');
    toxLog('BOOT', 'editable_input_watchers_installed', {});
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
      if (text.includes('adsbygoogle') || text.includes('window.') || isLikelyCodeOrAd(text)) continue;
      if (isClearlyHarmlessWord(text)) continue;
      const skipWords = ['send', 'type', 'enter', 'click', 'button', 'submit', 'cancel', 'ok', 'close'];
      if (skipWords.includes(text.toLowerCase().trim())) continue;
      const textKey = text.toLowerCase();
      const parsed = parseChatLine(text);
      
      // Re-apply badge if known toxic (only one badge per canonical phrase)
      if (toxicTexts.has(textKey)) {
        const ck = getCanonicalToxicKey(parsed.messagePart || text);
        if (ck && badgedCanonicalKeys.has(ck)) continue;
        if (ck) badgedCanonicalKeys.add(ck);
        const badgeEl = getMessagePartElement(el, text);
        addToxicBadge(badgeEl);
        reapplied++;
        continue;
      }
      
      // Skip if already checked (and was safe)
      if (checkedTexts.has(textKey)) continue;
      
      // Add to list for AI check (with message part for toxicity so we don't flag usernames)
      newMessages.push({
        text,
        textForToxicity: parsed.messagePart || text,
        username: parsed.username,
        element: el,
        textKey
      });
    }
    
    const reappliedEditable = { count: 0 };
    pushEditableMessagesFromContainer(container, newMessages, reappliedEditable);
    reapplied += reappliedEditable.count;

    if (reapplied > 0) {
      console.log("[SafePlayAI]   ↳ Reapplied", reapplied, "badges");
    }
    toxLog("DOM", "collectMessagesFromContainer", { newMessages: newMessages.length, reapplied, containerTag: container && container.tagName });
    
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
      toxLog("SCAN", "scanPageText_start", { href: location.href, algo: toxicityAlgorithmVersion });
      
      // Increment pages scanned
      pagesScanned++;
      updateStats();
      
      // FAST: Use querySelectorAll for visible text elements (much faster than TreeWalker)
      // Get all elements that might contain text
      const allElements = document.querySelectorAll('p, div, span, h1, h2, h3, h4, h5, h6, li, td, th, label, a, button, strong, em, b, i');
      const textElements = [];
      const processedTexts = new Set();
      const skipWordsSet = new Set(['send', 'type', 'enter', 'click', 'button', 'submit', 'cancel', 'ok', 'close', 'search', 'menu', 'home', 'about', 'loading', 'please wait']);
      function isLikelyUIOrKeyboard(t) {
        if (containsToxicWords(t)) return false;
        const lower = t.toLowerCase().trim();
        if (t.length < 3 || t.length > 200) return true;
        if (t.length > 80) return false;
        const uiOnlyPatterns = [
          'keyboard_capslock', 'space_bar', 'keyboard_return', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm',
          'disconnected', 'connection lost', 'socket disconnect', 'lobby left', 'joined the room', 'left the room',
          'drawing now', 'the word was', 'guessed the word', 'the answer was', 'hit!', 'interval',
          'waiting', 'guess this', 'hope you enjoy', 'let me know', 'is choosing a word', 'round 1 of', 'round 2 of', 'round 3 of',
          'adsbygoogle', 'skip ad', 'discover more', 'fresh paint', 'votekick', 'mute and report', 'better player interactions', 'moderation',
          'more room settings', 'room settings', 'set the amount of', 'amount of words', 'amount of hints', 'words to choose from',
          'disable them', 'enable them', 'hints or disable', 'choose from', 'characters per word', 'separated by a comma',
          'normal, hidden and combination', 'normal, hidden', 'combination', 'minimum of 10 words', 'enter your name',
          'type your guess here', 'settings', 'options', 'menu'
        ];
        if (uiOnlyPatterns.some(p => lower.includes(p))) return true;
        if (/set the amount of|words to choose|hints or disable|disable them completely/i.test(lower)) return true;
        if (lower === 'thanks!' || lower === 'okay!' || lower === 'ok!' || lower === 'draw this') return true;
        if (/^round \d+ of \d+$/i.test(lower) || lower === 'waiting') return true;
        if (/terms of use|privacy policy|copyright policy|do not sell|sign in|contact us|verified artists|ultimate source of music knowledge|genius holdings/i.test(lower)) return true;
        if (/^(press|shop|advertise|developers|security|facebook|twitter|instagram|snapchat|tiktok|youtube)$/i.test(lower)) return true;
        return false;
      }
      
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
        
        // Also check full textContent for container elements (e.g. Skribbl: <p><b>User</b><span>kill yourself</span></p>
        // or split spans: <p><span>kill</span> <span>yourself</span></p>) so we don't miss phrases
        const fullText = (el.textContent || '').trim();
        if (fullText.length >= 3 && fullText.length <= 500 && fullText !== text && el.children.length > 0) {
          if (fullText.includes('adsbygoogle') || fullText.includes('window.') || isLikelyCodeOrAd(fullText)) continue;
          if (shouldSkipPageTextCandidate(el, fullText)) continue;
          const lowerFull = fullText.toLowerCase();
          if (!skipWordsSet.has(lowerFull) && !processedTexts.has(lowerFull) && !isLikelyUIOrKeyboard(fullText)) {
            processedTexts.add(lowerFull);
            const parsed = parseChatLine(fullText);
            textElements.push({
              text: fullText,
              textForToxicity: parsed.messagePart || fullText,
              username: parsed.username,
              element: el,
              textKey: lowerFull,
              contentSource: inferContentSource(el, fullText)
            });
          }
        }
        
        // Fast length check
        if (text.length < 3 || text.length > 500) continue;
        if (text.includes('adsbygoogle') || text.includes('window.') || isLikelyCodeOrAd(text)) continue;
        if (shouldSkipPageTextCandidate(el, text)) continue;
        const lowerText = text.toLowerCase();
        if (skipWordsSet.has(lowerText)) continue;
        if (isLikelyUIOrKeyboard(text)) continue;
        if (processedTexts.has(lowerText)) continue;
        processedTexts.add(lowerText);
        const parsedDirect = parseChatLine(text);
        textElements.push({
          text: text,
          textForToxicity: parsedDirect.messagePart || text,
          username: parsedDirect.username,
          element: el,
          textKey: lowerText,
          contentSource: inferContentSource(el, text)
        });
      }

      const editableCandidates = collectEditableFieldCandidates(processedTexts, skipWordsSet, isLikelyUIOrKeyboard);
      if (editableCandidates.length > 0) {
        textElements.push.apply(textElements, editableCandidates);
      }
      toxLog('DOM', 'scanPageText_editable_fields', {
        editableChunks: editableCandidates.length,
        samples: editableCandidates.slice(0, 8).map(function (te) {
          return { preview: (te.textForToxicity || te.text || '').substring(0, 100), tag: te.element && te.element.tagName };
        })
      });

      const attrCandidates = collectAccessibilityAttributeCandidates(processedTexts, skipWordsSet, isLikelyUIOrKeyboard);
      if (attrCandidates.length > 0) {
        textElements.push.apply(textElements, attrCandidates);
      }
      toxLog('DOM', 'scanPageText_accessibility_attrs', {
        attrChunks: attrCandidates.length,
        samples: attrCandidates.slice(0, 8).map(function (te) {
          return {
            preview: (te.textForToxicity || te.text || '').substring(0, 120),
            attr: te.fromAttribute,
            tag: te.element && te.element.tagName
          };
        })
      });
      
      textElements.sort(function (a, b) {
        const pa = getToxicityScanPriority(a.textForToxicity || a.text || '', { sourceType: a.contentSource, element: a.element });
        const pb = getToxicityScanPriority(b.textForToxicity || b.text || '', { sourceType: b.contentSource, element: b.element });
        return pb - pa;
      });

      console.log(`[SafePlayAI] 📊 Found ${textElements.length} text elements to check`);
      const colonLike = textElements.filter(function (te) {
        var s = te.textForToxicity || te.text || "";
        return s.indexOf(":") !== -1;
      });
      toxLog("DOM", "scanPageText_queue", {
        totalCandidates: allElements.length,
        queued: textElements.length,
        colonChatLikeCount: colonLike.length,
        colonChatLikeSample: colonLike.slice(0, 25).map(function (te) {
          return { preview: (te.textForToxicity || te.text || "").substring(0, 140), tag: te.element && te.element.tagName };
        })
      });
      
      // Check for toxic content in batches with PARALLELISM - OPTIMIZED FOR SPEED
      if (textElements.length > 0) {
        const batchSize = 120; // Smaller batches reduce token bursts
        const maxParallelBatches = 1; // Serialize batches to avoid Groq TPM spikes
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
          
          // Process results: collect all toxic, then dedupe so one badge/report per logical message (innermost element only)
          const allToxic = [];
          for (const batchResult of batchResults) {
            if (abortSignal?.aborted) break;
            const batchResultsArray = batchResult.results || [];
            const batchNum = batchResult.batchNum;
            for (const result of batchResultsArray) {
              if (result.isToxic) allToxic.push(result);
            }
            console.log(`[SafePlayAI] ✅ Completed batch ${batchNum}/${totalBatches}`);
          }
          // Keep only innermost elements (no other toxic result's element is inside this one)
          const innermost = allToxic.filter(r => !allToxic.some(r2 => r2 !== r && r.element.contains(r2.element)));
          toxLog("DOM", "page_batch_toxic_candidates", {
            batchNums: batchResults.map(br => br.batchNum),
            rawToxicFromModel: allToxic.length,
            innermostAfterDedupe: innermost.length,
            samples: innermost.slice(0, 15).map(r => ({ key: r.textKey, method: r.method, isToxic: r.isToxic }))
          });
          // One badge/report per logical message: prefer shortest text that isn't a substring of a longer one
          const sorted = innermost.slice().sort((a, b) => a.text.length - b.text.length);
          const addedKeys = new Set();
          const toBadge = [];
          for (const r of sorted) {
            const key = r.textKey;
            if (sorted.some(other => other !== r && other.textKey.length > key.length && other.textKey.includes(key))) continue; // skip if a longer result contains this text (e.g. skip "kill" when "kill yourself" exists)
            if ([...addedKeys].some(k => key.length > k.length && key.includes(k))) continue; // skip superset (e.g. "rohit: kill yourself" when "kill yourself" already added)
            addedKeys.add(key);
            toBadge.push(r);
          }
          for (const result of toBadge) {
            if (abortSignal?.aborted) break;
            const toCheck = (result.textForToxicity !== undefined && result.textForToxicity !== '') ? result.textForToxicity : result.text;
            if (isSiteBoilerplateText(toCheck) || (result.element && isInsideSiteChrome(result.element) && !analyzeHarmFast(toCheck, 'nav'))) {
              logBadgePipeline("PAGE", result, "skip", { reason: "site_boilerplate_or_footer_chrome" });
              checkedTexts.add(result.textKey);
              continue;
            }
            if (isLikelyCodeOrAd(toCheck) || isClearlyHarmlessWord(toCheck)) {
              logBadgePipeline("PAGE", result, "skip", { reason: "codeOrAd_or_harmless", toCheckLen: toCheck.length });
              continue;
            }
            if (!toxicityBadgeAllowedForLength(result, toCheck)) {
              logBadgePipeline("PAGE", result, "skip", { reason: "length_gt_50_no_match_snippet", toCheckLen: toCheck.length });
              continue;
            }
            const badgeEl = getBadgeTargetElement(result);
            if (!shouldBadgeElement(badgeEl, result.text)) {
              logBadgePipeline("PAGE", result, "skip", { reason: "shouldBadgeElement_false", childCount: badgeEl && badgeEl.children && badgeEl.children.length });
              continue;
            }
            const canonicalKey = getCanonicalToxicKey(toCheck);
            if (canonicalKey && toxicCanonicalKeys.has(canonicalKey) && !checkedTexts.has(result.textKey)) {
              logBadgePipeline("PAGE", result, "skip", { reason: "canonical_in_toxicKeys_not_checked", canonicalKey });
              continue;
            }
            if (canonicalKey && badgedCanonicalKeys.has(canonicalKey)) {
              logBadgePipeline("PAGE", result, "skip", { reason: "already_badged_canonical", canonicalKey });
              continue;
            }
            if (!checkedTexts.has(result.textKey)) {
              checkedTexts.add(result.textKey);
              toxicTexts.add(result.textKey);
              if (canonicalKey) toxicCanonicalKeys.add(canonicalKey);
              if (canonicalKey) badgedCanonicalKeys.add(canonicalKey);
              const tip = (result.toxicityMeta && result.toxicityMeta.rationale) ? result.toxicityMeta.rationale : '';
              logBadgePipeline("PAGE", result, "apply_new", { canonicalKey });
              addToxicBadge(badgeEl, tip);
              reportToxicMessage(result);
              toxicCount++;
            } else if (!badgeEl.querySelector('.safeplay-toxic')) {
              if (canonicalKey) badgedCanonicalKeys.add(canonicalKey);
              const tip2 = (result.toxicityMeta && result.toxicityMeta.rationale) ? result.toxicityMeta.rationale : '';
              logBadgePipeline("PAGE", result, "apply_rebadge", { canonicalKey });
              addToxicBadge(badgeEl, tip2);
            } else {
              logBadgePipeline("PAGE", result, "skip", { reason: "already_checked_and_badge_present" });
            }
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
      const msg = String((error && error.message) || error || "");
      if (msg.includes("Extension context invalidated")) {
        stopMonitoring("extension context invalidated while scanning");
        return;
      }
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
    toxLog("SCAN", "scanAllContainers_begin", { url: typeof location !== "undefined" ? location.href : "" });
    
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
      const batchSize = 120; // Smaller batches reduce token bursts
        const maxParallelBatches = 1; // Serialize batches to avoid Groq TPM spikes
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
        
        // Only mark as checked when v2 actually classified the row (LLM or local fallback).
        // Rows left unclassified after rate limits must stay eligible for the next scan.
        for (const batchResult of batchResultsArray) {
          const results = batchResult.results || [];
          for (const result of results) {
            if (result.toxicityClassified !== false) checkedTexts.add(result.textKey);
          }
        }
        // Dedupe: one badge/report per logical message (same as page scan)
        const allToxic = [];
        for (const batchResult of batchResultsArray) {
          for (const result of (batchResult.results || [])) {
            if (result.isToxic) allToxic.push(result);
          }
        }
        const innermost = allToxic.filter(r => !allToxic.some(r2 => r2 !== r && r.element.contains(r2.element)));
        toxLog("DOM", "chat_batch_toxic_candidates", {
          rawToxicFromModel: allToxic.length,
          innermostAfterDedupe: innermost.length,
          samples: innermost.slice(0, 15).map(r => ({ key: r.textKey, method: r.method }))
        });
        const sorted = innermost.slice().sort((a, b) => a.text.length - b.text.length);
        const addedKeys = new Set();
        const toBadge = [];
        for (const r of sorted) {
          const key = r.textKey;
          if (sorted.some(other => other !== r && other.textKey.length > key.length && other.textKey.includes(key))) continue;
          if ([...addedKeys].some(k => key.length > k.length && key.includes(k))) continue;
          addedKeys.add(key);
          toBadge.push(r);
        }
        for (const result of toBadge) {
          if (abortSignal?.aborted) break;
          const toCheck = (result.textForToxicity !== undefined && result.textForToxicity !== '') ? result.textForToxicity : result.text;
          if (isLikelyCodeOrAd(toCheck) || isClearlyHarmlessWord(toCheck)) {
            logBadgePipeline("CHAT", result, "skip", { reason: "codeOrAd_or_harmless" });
            continue;
          }
          if (!toxicityBadgeAllowedForLength(result, toCheck)) {
            logBadgePipeline("CHAT", result, "skip", { reason: "length_gt_50_no_match_snippet", toCheckLen: toCheck.length });
            continue;
          }
          const badgeEl = getBadgeTargetElement(result);
          if (!shouldBadgeElement(badgeEl, result.text)) {
            logBadgePipeline("CHAT", result, "skip", { reason: "shouldBadgeElement_false" });
            continue;
          }
          const canonicalKey = getCanonicalToxicKey(toCheck);
          if (canonicalKey && toxicCanonicalKeys.has(canonicalKey) && !toxicTexts.has(result.textKey)) {
            logBadgePipeline("CHAT", result, "skip", { reason: "canonical_in_toxicKeys_not_in_toxicTexts", canonicalKey });
            continue;
          }
          if (canonicalKey && badgedCanonicalKeys.has(canonicalKey)) {
            logBadgePipeline("CHAT", result, "skip", { reason: "already_badged_canonical", canonicalKey });
            continue;
          }
          if (!toxicTexts.has(result.textKey)) {
            toxicTexts.add(result.textKey);
            if (canonicalKey) toxicCanonicalKeys.add(canonicalKey);
            if (canonicalKey) badgedCanonicalKeys.add(canonicalKey);
            const tip = (result.toxicityMeta && result.toxicityMeta.rationale) ? result.toxicityMeta.rationale : '';
            logBadgePipeline("CHAT", result, "apply_new", { canonicalKey });
            addToxicBadge(badgeEl, tip);
            reportToxicMessage(result);
          } else if (!badgeEl.querySelector('.safeplay-toxic')) {
            if (canonicalKey) badgedCanonicalKeys.add(canonicalKey);
            const tip2 = (result.toxicityMeta && result.toxicityMeta.rationale) ? result.toxicityMeta.rationale : '';
            logBadgePipeline("CHAT", result, "apply_rebadge", { canonicalKey });
            addToxicBadge(badgeEl, tip2);
          } else {
            logBadgePipeline("CHAT", result, "skip", { reason: "already_in_toxicTexts_and_badge_present" });
          }
        }
        for (const batchResult of batchResultsArray) {
          console.log(`[SafePlayAI] ✅ Completed chat batch ${batchResult.batchNum}/${totalBatches}`);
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
      toxicCanonicalKeys = new Set();
      badgedCanonicalKeys = new Set();
      lastURL = currentURL;
      lastInputSignature = '';
      isScanning = false; // Reset scanning flag
      
      // Remove all existing toxic badges from previous page
      document.querySelectorAll('.safeplay-toxic-dismiss, .safeplay-toxic').forEach(el => el.remove());
      
      // Update stats after URL change
      updateStats();
    }
    
    if (isScanning) {
      console.log("[SafePlayAI] ⏳ Already scanning, skipping...");
      toxLog("SCAN", "mainScan_skip_busy", { url: currentURL });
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
    toxLog("SCAN", "mainScan_run", {
      url: currentURL,
      algo: toxicityAlgorithmVersion,
      v2Loaded: !!(window.__SafePlayAI_ToxicityV2 && window.__SafePlayAI_ToxicityV2.checkToxicityBatchV2),
      chatContainers: chatContainers.length,
      checkedTextsSize: checkedTexts.size,
      toxicTextsSize: toxicTexts.size,
      rateLimitUntil: lastAiRateLimitUntil
    });
    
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
    getToxicityAlgorithm: () => toxicityAlgorithmVersion,
    /** Pass false to reduce [SafePlayAI|*] logs; true or omit for exhaustive logging. */
    setToxicityLogVerbose: (on) => {
      window.__SAFEPLAY_TOX_LOG = !!on;
      console.log("[SafePlayAI] Verbose toxicity logs:", window.__SAFEPLAY_TOX_LOG ? "ON" : "OFF");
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
      toxicCanonicalKeys = new Set();
      badgedCanonicalKeys = new Set();
      checkedTexts = new Set();
      lastInputSignature = '';
      lastURL = '';
      document.querySelectorAll('.safeplay-toxic-dismiss, .safeplay-toxic').forEach(el => el.remove());
      console.log("[SafePlayAI] 🔄 Reset complete");
      mainScan();
    },
    
    containers: () => chatContainers
  };

  // ============================================================================
  // START
  // ============================================================================

  console.log("[SafePlayAI] 🚀 Starting immediately...");
  console.log("[SafePlayAI] 💡 Commands: SafePlayAI.scan(), SafePlayAI.status(), SafePlayAI.reset(), SafePlayAI.test('text'), SafePlayAI.getToxicityAlgorithm(), SafePlayAI.setToxicityLogVerbose(false)");
  
  // Initialize immediately
  lastURL = window.location.href;
  currentScanAbortController = new AbortController();
  
  // Load stats + toxicity algorithm version, then start first scan
  chrome.storage.local.get(['safeplayai_stats', 'safeplayai_last_date', 'safeplayai_toxicity_algorithm_version'], function(result) {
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
    
    applyToxicityAlgorithmVersion(result.safeplayai_toxicity_algorithm_version);
    toxLog("CONFIG", "chrome_storage_loaded", {
      rawAlgorithmKey: result.safeplayai_toxicity_algorithm_version,
      resolved: toxicityAlgorithmVersion,
      v2ModulePresent: !!(window.__SafePlayAI_ToxicityV2 && window.__SafePlayAI_ToxicityV2.checkToxicityBatchV2)
    });
    updateStats();
    mainScan();
  });
  
  // Monitor for URL changes (for SPA navigation) - FASTER CHECKING
  urlCheckInterval = setInterval(() => {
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
  periodicScanInterval = setInterval(() => {
    // Only scan if URL hasn't changed (mainScan will handle URL changes)
    if (window.location.href === lastURL && !isScanning) {
      mainScan();
    }
  }, SCAN_INTERVAL);
  console.log("[SafePlayAI] ⚡ SCAN MODE: Scanning every", SCAN_INTERVAL/1000, "seconds");

  installEditableInputWatchers();

})();
