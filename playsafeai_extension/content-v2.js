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
    GROQ_MODEL: "llama-3.1-8b-instant", // Updated to active model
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
  // TOXICITY CHECK - AI FIRST, FALLBACK SECOND
  // ============================================================================

  async function isToxic(text) {
    if (!text || text.length < 2) return false;

    console.log(`[SafePlayAI] 🔍 Checking toxicity for: "${text}"`);

    // PRIORITY 1: Try AI first
    const prompt = `Is this message toxic for a children's game chat? Reply only "YES" or "NO":
"${text}"`;

    const aiResult = await askAI(prompt);
    
    if (aiResult) {
      const toxic = aiResult.toUpperCase().includes("YES");
      console.log(`[SafePlayAI] 🤖 AI PRIORITY: "${text}" is ${toxic ? "TOXIC" : "SAFE"}`);
      return toxic;
    }

    // FALLBACK: Only use word list if AI fails
    console.log(`[SafePlayAI] ⚠️ AI failed, using fallback word detection...`);
    const toxicWords = ["fuck", "fucking", "shit", "bitch", "ass", "dick", "kill", "die", "suck", "stupid", "idiot", "retard", "noob", "trash"];
    const lower = text.toLowerCase();
    const foundToxic = toxicWords.some(w => {
      const found = lower.includes(w);
      if (found) console.log(`[SafePlayAI] 🔴 Fallback found toxic word: "${w}" in "${text}"`);
      return found;
    });
    
    console.log(`[SafePlayAI] ✅ FALLBACK: "${text}" is ${foundToxic ? "TOXIC" : "SAFE"}`);
    return foundToxic;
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
  // AI DOM ANALYSIS - FIND CHAT ELEMENTS
  // ============================================================================

  async function analyzeDOMWithAI() {
    console.log("[SafePlayAI] 🤖 === AI DOM ANALYSIS START ===");
    
    // Create DOM snapshot
    const domSnapshot = [];
    document.querySelectorAll('div, section, ul, aside').forEach((el, i) => {
      if (i > 50) return;
      
      const cls = (el.className || '').toString();
      const id = el.id || '';
      const childCount = el.children.length;
      const text = (el.textContent || '').substring(0, 100).replace(/\s+/g, ' ');
      
      if (childCount >= 2 || cls.toLowerCase().includes('msg') || cls.toLowerCase().includes('chat') || 
          id.toLowerCase().includes('chat') || id.toLowerCase().includes('msg') || text.includes(':')) {
        domSnapshot.push({
          index: i,
          tag: el.tagName,
          class: cls.substring(0, 60),
          id: id,
          children: childCount,
          sample: text.substring(0, 80)
        });
      }
    });
    
    console.log("[SafePlayAI] 📊 DOM Snapshot for AI:", JSON.stringify(domSnapshot, null, 2));
    
    const prompt = `You are analyzing a gaming website DOM to find chat message elements.

DOM elements found:
${JSON.stringify(domSnapshot, null, 2)}

Task: Find the CSS selector for individual CHAT MESSAGE elements (not the container).

Rules:
- Look for repeated elements with similar classes
- Messages usually contain ":" pattern like "Username: message"
- Return ONLY the CSS selector, nothing else
- Examples: ".user-msg-item" or ".msg-item" or "#chatId > div"

If no chat found, respond: NONE`;

    console.log("[SafePlayAI] 🤖 AI DOM Request:", prompt);
    
    const aiResponse = await askAI(prompt, 100);
    
    console.log("[SafePlayAI] 🤖 AI DOM Response:", aiResponse);
    
    if (aiResponse && aiResponse !== 'NONE' && aiResponse.length < 50) {
      const selector = aiResponse.replace(/['"]/g, '').trim();
      
      try {
        const elements = document.querySelectorAll(selector);
        console.log(`[SafePlayAI] ✅ AI suggested selector "${selector}" found ${elements.length} elements`);
        
        if (elements.length >= 1) {
          console.log("[SafePlayAI] 🎯 AI DOM Analysis SUCCESS!");
          return selector;
        }
      } catch (e) {
        console.log(`[SafePlayAI] ❌ Invalid selector from AI: "${selector}"`);
      }
    }
    
    console.log("[SafePlayAI] ❌ AI DOM Analysis FAILED");
    return null;
  }

  // ============================================================================
  // SCAN ALL MESSAGES WITH AI DOM ANALYSIS
  // ============================================================================

  async function scanAllMessages() {
    console.log("[SafePlayAI] 🔍 === MESSAGE SCANNING START ===");
    
    // Step 1: Try AI DOM analysis first
    let aiSelector = await analyzeDOMWithAI();
    
    let messageElements = [];
    
    if (aiSelector) {
      try {
        messageElements = Array.from(document.querySelectorAll(aiSelector));
        console.log(`[SafePlayAI] ✅ Using AI selector: "${aiSelector}" (${messageElements.length} elements)`);
      } catch (e) {
        console.log(`[SafePlayAI] ❌ AI selector failed: ${e.message}`);
      }
    }
    
    // Step 2: Fallback to heuristic scanning
    if (messageElements.length === 0) {
      console.log("[SafePlayAI] 🔄 Falling back to heuristic scanning...");
      
      const allElements = document.querySelectorAll('div, p, span, li');
      let messageCount = 0;
      
      for (const el of allElements) {
        if (el.getAttribute('data-scanned') === 'true') continue;
        
        const text = el.textContent?.trim() || '';
        if (text.length < 3 || text.length > 200) continue;
        if (el.children.length > 5) continue;
        
        const looksLikeMessage = 
          text.includes(':') ||
          el.className.toLowerCase().includes('message') ||
          el.className.toLowerCase().includes('chat') ||
          el.className.toLowerCase().includes('msg') ||
          el.closest('[class*="chat"]') ||
          el.closest('[class*="message"]') ||
          el.closest('[class*="msg"]');
        
        if (looksLikeMessage) {
          messageElements.push(el);
          messageCount++;
        }
      }
      
      console.log(`[SafePlayAI] 🔍 Heuristic found ${messageCount} potential messages`);
    }
    
    // Step 3: Process each message for toxicity
    console.log(`[SafePlayAI] 🧪 Processing ${messageElements.length} messages for toxicity...`);
    
    for (const el of messageElements) {
      el.setAttribute('data-scanned', 'true');
      
      const text = el.textContent?.trim() || '';
      console.log(`[SafePlayAI] 📝 Checking message: "${text.substring(0, 50)}..."`);
      
      // Extract message part (after username:)
      let messageText = text;
      if (text.includes(':')) {
        const parts = text.split(':');
        if (parts.length > 1) {
          messageText = parts.slice(1).join(':').trim();
        }
      }
      
      if (messageText.length < 2) continue;
      
      // Check toxicity with detailed logging
      const toxic = await isToxic(messageText);
      
      if (toxic) {
        addToxicIcon(el, messageText);
      }
    }
    
    console.log("[SafePlayAI] ✅ === MESSAGE SCANNING COMPLETE ===");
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
    analyzeDom: analyzeDOMWithAI,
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