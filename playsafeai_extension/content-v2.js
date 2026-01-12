// ============================================================================
// SafePlayAI v2 - WORKING AI-Powered Chat Monitor
// Guaranteed to work with debugging and fallbacks
// ============================================================================

(function () {
  "use strict";

  console.log("[SafePlayAI] 🚀 STARTING Extension...");

  // ============================================================================
  // CONFIG
  // ============================================================================

  const CONFIG = {
    GROQ_API_KEY: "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",
    GROQ_MODEL: "llama3-8b-8192",
    GROQ_URL: "https://api.groq.com/openai/v1/chat/completions",
    DEBUG: true,
  };

  let processedMessages = new Set();

  // ============================================================================
  // GROQ AI HELPER WITH DETAILED LOGGING
  // ============================================================================

  async function askAI(prompt) {
    try {
      console.log("[SafePlayAI] 🤖 === GROQ API CALL ===");
      console.log("[SafePlayAI] URL:", CONFIG.GROQ_URL);
      console.log("[SafePlayAI] Model:", CONFIG.GROQ_MODEL);
      console.log("[SafePlayAI] Prompt:", prompt);
      console.log("[SafePlayAI] API Key (first 10 chars):", CONFIG.GROQ_API_KEY.substring(0, 10) + "...");
      
      const requestBody = {
        model: CONFIG.GROQ_MODEL,
        messages: [{ role: "user", content: prompt }],
        temperature: 0,
        max_tokens: 50,
      };
      
      console.log("[SafePlayAI] Request Body:", JSON.stringify(requestBody, null, 2));
      
      const response = await fetch(CONFIG.GROQ_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${CONFIG.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      console.log("[SafePlayAI] Response Status:", response.status);
      console.log("[SafePlayAI] Response Headers:", Object.fromEntries(response.headers.entries()));

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[SafePlayAI] ❌ API ERROR:");
        console.error("Status:", response.status, response.statusText);
        console.error("Error Body:", errorText);
        return null;
      }

      const data = await response.json();
      console.log("[SafePlayAI] ✅ Full API Response:", JSON.stringify(data, null, 2));
      
      const result = data.choices?.[0]?.message?.content?.trim();
      console.log("[SafePlayAI] 🤖 Extracted Result:", result);
      console.log("[SafePlayAI] === END API CALL ===");
      
      return result;
    } catch (err) {
      console.error("[SafePlayAI] ❌ API Exception:", err);
      console.error("Error details:", err.message, err.stack);
      return null;
    }
  }

  // ============================================================================
  // TOXICITY CHECK WITH AI + FALLBACK
  // ============================================================================

  async function isToxic(text) {
    if (!text || text.length < 2) return false;

    console.log(`[SafePlayAI] 🔍 Checking toxicity for: "${text}"`);

    // ALWAYS check fallback first to ensure highlighting works
    const toxicWords = ["fuck", "fucking", "shit", "bitch", "ass", "dick", "kill", "die", "suck", "stupid", "idiot", "retard", "noob", "trash"];
    const lower = text.toLowerCase();
    const foundToxic = toxicWords.some(w => {
      const found = lower.includes(w);
      if (found) console.log(`[SafePlayAI] 🔴 Found toxic word: "${w}" in "${text}"`);
      return found;
    });
    
    if (foundToxic) {
      console.log(`[SafePlayAI] ✅ FALLBACK: "${text}" is TOXIC`);
      return true;
    }

    // Try AI as secondary check
    const prompt = `Is this message toxic for a children's game chat? Reply only "YES" or "NO":
"${text}"`;

    const aiResult = await askAI(prompt);
    
    if (aiResult) {
      const toxic = aiResult.toUpperCase().includes("YES");
      console.log(`[SafePlayAI] 🤖 AI says "${text}" is ${toxic ? "TOXIC" : "SAFE"}`);
      return toxic;
    }

    console.log(`[SafePlayAI] ✅ "${text}" is SAFE (no toxic words found, AI failed)`);
    return false;
  }

  // ============================================================================
  // ADD TOXIC ICON + TEXT (NO RED STYLING)
  // ============================================================================

  function addToxicIcon(element, text) {
    if (!element) return;
    
    console.log("[SafePlayAI] ⚠️ Adding toxic icon to:", text);
    
    // Only add icon + text, don't change message appearance
    if (!element.querySelector('.toxic-warning')) {
      const warning = document.createElement('span');
      warning.className = 'toxic-warning';
      warning.innerHTML = ' ⚠️ <b style="color:#ff0000;">TOXIC</b>';
      warning.style.cssText = `
        color: #ff0000;
        font-size: 12px;
        margin-left: 8px;
        font-weight: bold;
        cursor: help;
      `;
      warning.title = "Toxic content detected";
      element.appendChild(warning);
    }
    
    element.setAttribute('data-toxic', 'true');
  }

  // ============================================================================
  // SCAN ALL MESSAGES
  // ============================================================================

  async function scanAllMessages() {
    console.log("[SafePlayAI] 🔍 Scanning for messages...");
    
    // Find ALL potential message elements
    const allElements = document.querySelectorAll('div, p, span, li');
    let messageCount = 0;
    
    for (const el of allElements) {
      // Skip if already processed
      if (el.getAttribute('data-scanned') === 'true') continue;
      
      const text = el.textContent?.trim() || '';
      
      // Skip if no text or too long/short
      if (text.length < 3 || text.length > 200) continue;
      
      // Skip if too many children (probably container)
      if (el.children.length > 5) continue;
      
      // Look for chat-like patterns
      const looksLikeMessage = 
        text.includes(':') ||  // "Username: message"
        el.className.toLowerCase().includes('message') ||
        el.className.toLowerCase().includes('chat') ||
        el.closest('[class*="chat"]') ||
        el.closest('[class*="message"]');
      
      if (!looksLikeMessage) continue;
      
      el.setAttribute('data-scanned', 'true');
      messageCount++;
      
      console.log(`[SafePlayAI] Found message ${messageCount}: "${text.substring(0, 40)}..."`);
      
      // Extract message part (after username:)
      let messageText = text;
      if (text.includes(':')) {
        const parts = text.split(':');
        if (parts.length > 1) {
          messageText = parts.slice(1).join(':').trim();
        }
      }
      
      if (messageText.length < 2) continue;
      
      // Check toxicity
      const toxic = await isToxic(messageText);
      
      if (toxic) {
        addToxicIcon(el, messageText);
      }
    }
    
    console.log(`[SafePlayAI] Scanned ${messageCount} messages`);
  }

  // ============================================================================
  // INITIALIZE
  // ============================================================================

  async function init() {
    console.log("[SafePlayAI] ========================================");
    console.log("[SafePlayAI] 🤖 AI-Powered Toxicity Monitor");
    console.log("[SafePlayAI] ========================================");
    
    // Initial scan
    await scanAllMessages();
    
    // Watch for new content
    const observer = new MutationObserver(() => {
      setTimeout(scanAllMessages, 1000);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    
    // Periodic scan
    setInterval(scanAllMessages, 3000);
    
    console.log("[SafePlayAI] ✅ Monitoring started!");
  }

  // ============================================================================
  // EXPOSE FOR TESTING
  // ============================================================================

  window.SafePlayAI = {
    scan: scanAllMessages,
    test: async (text) => {
      console.log(`Testing: "${text}"`);
      const result = await isToxic(text);
      console.log(`Result: ${result ? "TOXIC" : "SAFE"}`);
      return result;
    },
    addIcon: (text) => {
      const el = document.createElement('div');
      el.textContent = text;
      document.body.appendChild(el);
      addToxicIcon(el, text);
    }
  };

  // ============================================================================
  // START
  // ============================================================================

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(init, 2000));
  } else {
    setTimeout(init, 2000);
  }

  console.log("[SafePlayAI] Extension loaded, will start in 2 seconds...");
})();