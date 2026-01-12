// ============================================================================
// SafePlayAI - Smart DOM Analyzer
// Automatically detects chat containers on ANY gaming website
// Uses heuristics first, LLM fallback if confidence is low
// ============================================================================

console.log('[SafePlayAI] Smart DOM Analyzer loaded');

// Configuration
const ANALYZER_CONFIG = {
  // Minimum confidence to accept heuristic result (0-100)
  MIN_HEURISTIC_CONFIDENCE: 70,
  
  // Enable LLM fallback when heuristics fail
  ENABLE_LLM_FALLBACK: true,
  
  // Groq API settings (free tier)
  GROQ_API_KEY: '', // User can set this in extension settings
  GROQ_MODEL: 'llama3-8b-8192',
  
  // Analysis settings
  MAX_ELEMENTS_TO_ANALYZE: 500,
  MIN_MESSAGES_FOR_CHAT: 2,
  
  // Debug mode
  DEBUG: true
};

// ============================================================================
// GAMING WEBSITE DETECTION
// ============================================================================

const GAMING_INDICATORS = {
  // URL patterns that indicate gaming websites
  urlPatterns: [
    /game/i, /play/i, /gaming/i, /\.io$/i, /arcade/i, /multiplayer/i,
    /roblox/i, /minecraft/i, /fortnite/i, /steam/i, /twitch/i, /discord/i,
    /skribbl/i, /gartic/i, /agar/i, /slither/i, /krunker/i, /shell-shockers/i,
    /diep/i, /surviv/i, /zombs/i, /moomoo/i, /starve/i, /deeeep/i,
    /bonk/i, /lordz/i, /narwhale/i, /brutal/i, /hole/i, /paper/i
  ],
  
  // DOM elements that indicate gaming
  domIndicators: [
    'canvas',
    '[class*="game"]',
    '[id*="game"]',
    '[class*="player"]',
    '[class*="score"]',
    '[class*="leaderboard"]',
    '[class*="lobby"]',
    'unity-canvas',
    '#unity-container',
    '[class*="phaser"]'
  ],
  
  // Meta tags that indicate gaming
  metaIndicators: [
    'game', 'gaming', 'play', 'multiplayer', 'online game'
  ]
};

/**
 * Detect if current page is a gaming website
 * @returns {Object} { isGaming: boolean, confidence: number, reasons: string[] }
 */
function detectGamingWebsite() {
  const reasons = [];
  let score = 0;
  
  const url = window.location.href.toLowerCase();
  const hostname = window.location.hostname.toLowerCase();
  const title = document.title.toLowerCase();
  
  // Check URL patterns
  for (const pattern of GAMING_INDICATORS.urlPatterns) {
    if (pattern.test(url) || pattern.test(hostname)) {
      score += 30;
      reasons.push(`URL matches gaming pattern: ${pattern}`);
      break;
    }
  }
  
  // Check page title
  const gamingTitleWords = ['game', 'play', 'gaming', '.io', 'multiplayer', 'online'];
  for (const word of gamingTitleWords) {
    if (title.includes(word)) {
      score += 20;
      reasons.push(`Title contains gaming word: ${word}`);
      break;
    }
  }
  
  // Check DOM indicators
  for (const selector of GAMING_INDICATORS.domIndicators) {
    if (document.querySelector(selector)) {
      score += 15;
      reasons.push(`Found gaming DOM element: ${selector}`);
      if (score >= 50) break;
    }
  }
  
  // Check for canvas (common in web games)
  const canvases = document.querySelectorAll('canvas');
  if (canvases.length > 0) {
    // Check if canvas is large (likely game canvas)
    for (const canvas of canvases) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 400 && rect.height > 300) {
        score += 25;
        reasons.push('Found large canvas element (likely game)');
        break;
      }
    }
  }
  
  // Check meta tags
  const metaTags = document.querySelectorAll('meta[name="description"], meta[name="keywords"]');
  for (const meta of metaTags) {
    const content = (meta.getAttribute('content') || '').toLowerCase();
    for (const indicator of GAMING_INDICATORS.metaIndicators) {
      if (content.includes(indicator)) {
        score += 10;
        reasons.push(`Meta tag contains: ${indicator}`);
        break;
      }
    }
  }
  
  const confidence = Math.min(score, 100);
  const isGaming = confidence >= 40;
  
  if (ANALYZER_CONFIG.DEBUG) {
    console.log(`[SafePlayAI] Gaming detection: ${isGaming ? '✅ YES' : '❌ NO'} (confidence: ${confidence}%)`);
    reasons.forEach(r => console.log(`[SafePlayAI]   - ${r}`));
  }
  
  return { isGaming, confidence, reasons };
}

// ============================================================================
// SMART CHAT CONTAINER DETECTION (Heuristics)
// ============================================================================

/**
 * Score an element as a potential chat container
 * @param {Element} element 
 * @returns {Object} { score: number, reasons: string[] }
 */
function scoreChatContainer(element) {
  const reasons = [];
  let score = 0;
  
  if (!element || element === document.body || element === document.documentElement) {
    return { score: 0, reasons: ['Invalid element'] };
  }
  
  const tagName = element.tagName.toLowerCase();
  const className = (element.className || '').toLowerCase();
  const id = (element.id || '').toLowerCase();
  const text = element.textContent || '';
  
  // 1. Check class/id for chat-related keywords
  const chatKeywords = ['chat', 'message', 'msg', 'comment', 'conversation', 'talk', 'say', 'speak'];
  for (const keyword of chatKeywords) {
    if (className.includes(keyword) || id.includes(keyword)) {
      score += 25;
      reasons.push(`Class/ID contains "${keyword}"`);
      break;
    }
  }
  
  // 2. Check for scrollable container
  const style = window.getComputedStyle(element);
  if (style.overflowY === 'scroll' || style.overflowY === 'auto') {
    const scrollHeight = element.scrollHeight;
    const clientHeight = element.clientHeight;
    if (scrollHeight > clientHeight) {
      score += 15;
      reasons.push('Scrollable container');
    }
  }
  
  // 3. Check for repeated child structures (messages)
  const children = element.children;
  if (children.length >= 3) {
    // Check if children have similar structure
    const childTags = new Map();
    const childClasses = new Map();
    
    for (const child of children) {
      const tag = child.tagName;
      const cls = child.className;
      childTags.set(tag, (childTags.get(tag) || 0) + 1);
      if (cls) childClasses.set(cls, (childClasses.get(cls) || 0) + 1);
    }
    
    // Find most common pattern
    let maxTagCount = 0;
    let maxClassCount = 0;
    childTags.forEach(count => { if (count > maxTagCount) maxTagCount = count; });
    childClasses.forEach(count => { if (count > maxClassCount) maxClassCount = count; });
    
    if (maxTagCount >= 3 || maxClassCount >= 3) {
      score += 20;
      reasons.push(`Repeated child elements (${maxTagCount} similar tags, ${maxClassCount} similar classes)`);
    }
  }
  
  // 4. Check for username:message patterns in text
  const lines = text.split('\n').filter(l => l.trim().length > 0);
  let chatLikeLines = 0;
  
  for (const line of lines.slice(0, 20)) { // Check first 20 lines
    const trimmed = line.trim();
    // Pattern: "Username: message" or "Username message"
    if (/^[a-zA-Z0-9_]{2,20}[:\s].{3,}/.test(trimmed)) {
      chatLikeLines++;
    }
  }
  
  if (chatLikeLines >= 2) {
    score += 25;
    reasons.push(`Found ${chatLikeLines} chat-like text patterns`);
  }
  
  // 5. Check for input field nearby (chat input)
  const nearbyInput = element.querySelector('input[type="text"], textarea') ||
                      element.parentElement?.querySelector('input[type="text"], textarea');
  if (nearbyInput) {
    const placeholder = (nearbyInput.placeholder || '').toLowerCase();
    const inputClass = (nearbyInput.className || '').toLowerCase();
    if (placeholder.includes('message') || placeholder.includes('chat') || placeholder.includes('type') ||
        inputClass.includes('chat') || inputClass.includes('message')) {
      score += 20;
      reasons.push('Found chat input field nearby');
    }
  }
  
  // 6. Check element size (chat containers are usually medium-sized)
  const rect = element.getBoundingClientRect();
  if (rect.width > 150 && rect.width < 800 && rect.height > 100 && rect.height < 600) {
    score += 10;
    reasons.push('Appropriate size for chat container');
  }
  
  // 7. Check for ARIA roles
  const role = element.getAttribute('role');
  if (role === 'log' || role === 'list' || role === 'feed') {
    score += 15;
    reasons.push(`Has ARIA role: ${role}`);
  }
  
  return { score, reasons };
}

/**
 * Find all potential chat containers using heuristics
 * @returns {Array} Array of { element, score, reasons }
 */
function findChatContainersHeuristic() {
  console.log('[SafePlayAI] 🔍 Analyzing DOM for chat containers...');
  
  const candidates = [];
  
  // Strategy 1: Direct selectors for common chat patterns
  const directSelectors = [
    '[class*="chat"]', '[id*="chat"]',
    '[class*="message"]', '[id*="message"]',
    '[class*="msg"]', '[id*="msg"]',
    '[role="log"]', '[role="list"]',
    '[aria-label*="chat" i]', '[aria-label*="message" i]',
    '.comments', '#comments',
    '[class*="conversation"]', '[class*="talk"]'
  ];
  
  for (const selector of directSelectors) {
    try {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        const { score, reasons } = scoreChatContainer(el);
        if (score > 0) {
          candidates.push({ element: el, score, reasons, method: 'direct-selector' });
        }
      });
    } catch (e) {
      // Invalid selector, skip
    }
  }
  
  // Strategy 2: Find scrollable containers with repeated children
  const allDivs = document.querySelectorAll('div, section, aside, article');
  let analyzed = 0;
  
  for (const div of allDivs) {
    if (analyzed >= ANALYZER_CONFIG.MAX_ELEMENTS_TO_ANALYZE) break;
    analyzed++;
    
    // Skip if already in candidates
    if (candidates.some(c => c.element === div)) continue;
    
    const { score, reasons } = scoreChatContainer(div);
    if (score >= 30) { // Minimum threshold
      candidates.push({ element: div, score, reasons, method: 'heuristic-scan' });
    }
  }
  
  // Sort by score descending
  candidates.sort((a, b) => b.score - a.score);
  
  // Remove duplicates (parent/child relationships)
  const filtered = [];
  for (const candidate of candidates) {
    const isDuplicate = filtered.some(f => 
      f.element.contains(candidate.element) || candidate.element.contains(f.element)
    );
    if (!isDuplicate) {
      filtered.push(candidate);
    }
  }
  
  if (ANALYZER_CONFIG.DEBUG) {
    console.log(`[SafePlayAI] Found ${filtered.length} potential chat containers:`);
    filtered.slice(0, 5).forEach((c, i) => {
      console.log(`[SafePlayAI]   ${i + 1}. Score: ${c.score}, Method: ${c.method}`);
      c.reasons.forEach(r => console.log(`[SafePlayAI]      - ${r}`));
    });
  }
  
  return filtered;
}

// ============================================================================
// MESSAGE STRUCTURE DETECTION
// ============================================================================

/**
 * Analyze a chat container to detect message structure
 * @param {Element} container 
 * @returns {Object} Message structure configuration
 */
function detectMessageStructure(container) {
  console.log('[SafePlayAI] 🔍 Detecting message structure...');
  
  const structure = {
    type: 'unknown',
    containerTag: '*',
    messageClass: null,
    usernameSelector: null,
    messageSelector: null,
    separator: null,
    confidence: 0
  };
  
  // Get all direct children
  const children = Array.from(container.children);
  if (children.length < 2) {
    // Try deeper
    const deepChildren = container.querySelectorAll('div, p, li, span');
    if (deepChildren.length >= 2) {
      return detectMessageStructureFromElements(Array.from(deepChildren).slice(0, 50));
    }
    return structure;
  }
  
  return detectMessageStructureFromElements(children.slice(0, 50));
}

/**
 * Detect message structure from a list of elements
 * @param {Array} elements 
 * @returns {Object} Message structure
 */
function detectMessageStructureFromElements(elements) {
  const structure = {
    type: 'text-based',
    containerTag: '*',
    messageClass: null,
    usernameSelector: null,
    messageSelector: null,
    separator: ':',
    confidence: 50
  };
  
  if (elements.length < 2) return structure;
  
  // Find common class among elements
  const classCounts = new Map();
  const tagCounts = new Map();
  
  elements.forEach(el => {
    if (el.className) {
      el.className.split(' ').forEach(cls => {
        if (cls.length > 0) {
          classCounts.set(cls, (classCounts.get(cls) || 0) + 1);
        }
      });
    }
    tagCounts.set(el.tagName, (tagCounts.get(el.tagName) || 0) + 1);
  });
  
  // Find most common class
  let maxClass = null;
  let maxClassCount = 0;
  classCounts.forEach((count, cls) => {
    if (count > maxClassCount && count >= 2) {
      maxClassCount = count;
      maxClass = cls;
    }
  });
  
  if (maxClass && maxClassCount >= elements.length * 0.5) {
    structure.messageClass = maxClass;
    structure.confidence += 20;
  }
  
  // Find most common tag
  let maxTag = 'div';
  let maxTagCount = 0;
  tagCounts.forEach((count, tag) => {
    if (count > maxTagCount) {
      maxTagCount = count;
      maxTag = tag;
    }
  });
  structure.containerTag = maxTag.toLowerCase();
  
  // Analyze first few elements for username/message structure
  const sampleElements = elements.slice(0, 10);
  
  for (const el of sampleElements) {
    // Check for structured format (username in separate element)
    const strongEl = el.querySelector('strong, b, .username, [class*="user"], [class*="name"]');
    const spanEl = el.querySelector('span, .message, .text, [class*="content"]');
    
    if (strongEl) {
      structure.usernameSelector = strongEl.tagName.toLowerCase();
      if (strongEl.className) {
        structure.usernameSelector = '.' + strongEl.className.split(' ')[0];
      }
      structure.type = 'structured';
      structure.confidence += 15;
      
      if (spanEl && spanEl !== strongEl) {
        structure.messageSelector = spanEl.tagName.toLowerCase();
        if (spanEl.className) {
          structure.messageSelector = '.' + spanEl.className.split(' ')[0];
        }
        structure.confidence += 10;
      }
      break;
    }
    
    // Check for text-based format (username: message)
    const text = el.textContent || '';
    if (text.includes(':')) {
      const parts = text.split(':');
      if (parts.length >= 2 && parts[0].length < 30 && parts[1].length > 0) {
        structure.type = 'text-based';
        structure.separator = ':';
        structure.confidence += 10;
        break;
      }
    }
    
    // Check for space-separated (username message)
    const spaceMatch = text.match(/^([a-zA-Z0-9_]{2,20})\s+(.{3,})$/);
    if (spaceMatch) {
      structure.type = 'text-based';
      structure.separator = ' ';
      structure.confidence += 5;
    }
  }
  
  console.log(`[SafePlayAI] Detected structure: ${structure.type}, confidence: ${structure.confidence}%`);
  console.log(`[SafePlayAI]   - containerTag: ${structure.containerTag}`);
  console.log(`[SafePlayAI]   - messageClass: ${structure.messageClass}`);
  console.log(`[SafePlayAI]   - usernameSelector: ${structure.usernameSelector}`);
  console.log(`[SafePlayAI]   - separator: ${structure.separator}`);
  
  return structure;
}

// ============================================================================
// LLM FALLBACK (Groq API - Free Tier)
// ============================================================================

/**
 * Use LLM to analyze DOM and find chat container
 * @returns {Promise<Object|null>} Chat container info or null
 */
async function analyzeDOMWithLLM() {
  if (!ANALYZER_CONFIG.ENABLE_LLM_FALLBACK || !ANALYZER_CONFIG.GROQ_API_KEY) {
    console.log('[SafePlayAI] LLM fallback disabled or no API key');
    return null;
  }
  
  console.log('[SafePlayAI] 🤖 Using LLM to analyze DOM...');
  
  // Create simplified DOM representation
  const domSummary = createDOMSummary();
  
  const prompt = `Analyze this DOM structure from a gaming website and identify the chat/message container.

DOM Summary:
${domSummary}

Return ONLY a JSON object with:
{
  "selector": "CSS selector for the chat container",
  "messageSelector": "CSS selector for individual messages",
  "usernameSelector": "CSS selector for username (or null)",
  "confidence": 0-100
}

If no chat found, return: {"selector": null, "confidence": 0}`;

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ANALYZER_CONFIG.GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: ANALYZER_CONFIG.GROQ_MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.1,
        max_tokens: 200
      })
    });
    
    if (!response.ok) {
      console.error('[SafePlayAI] LLM API error:', response.status);
      return null;
    }
    
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';
    
    // Parse JSON from response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const result = JSON.parse(jsonMatch[0]);
      console.log('[SafePlayAI] LLM result:', result);
      return result;
    }
  } catch (error) {
    console.error('[SafePlayAI] LLM analysis failed:', error);
  }
  
  return null;
}

/**
 * Create a simplified DOM summary for LLM analysis
 * @returns {string}
 */
function createDOMSummary() {
  const summary = [];
  
  // Get key elements
  const selectors = [
    'div[class*="chat"]', 'div[id*="chat"]',
    'div[class*="message"]', 'div[id*="message"]',
    'div[class*="msg"]',
    '[role="log"]', '[role="list"]',
    'div[style*="overflow"]'
  ];
  
  for (const selector of selectors) {
    try {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        const info = {
          tag: el.tagName,
          class: el.className?.substring(0, 50),
          id: el.id,
          childCount: el.children.length,
          textPreview: el.textContent?.substring(0, 100)?.replace(/\s+/g, ' ')
        };
        summary.push(JSON.stringify(info));
      });
    } catch (e) {}
  }
  
  return summary.slice(0, 20).join('\n');
}

// ============================================================================
// MAIN ANALYZER FUNCTION
// ============================================================================

/**
 * Main function to analyze page and find chat container
 * @returns {Promise<Object>} { container, structure, confidence, method }
 */
async function analyzePageForChat() {
  console.log('[SafePlayAI] ========================================');
  console.log('[SafePlayAI] 🔍 Starting Smart DOM Analysis...');
  console.log('[SafePlayAI] ========================================');
  
  // Step 1: Check if this is a gaming website
  const gamingCheck = detectGamingWebsite();
  if (!gamingCheck.isGaming) {
    console.log('[SafePlayAI] ❌ Not a gaming website, skipping analysis');
    return { container: null, structure: null, confidence: 0, method: 'none', isGaming: false };
  }
  
  // Step 2: Find chat containers using heuristics
  const candidates = findChatContainersHeuristic();
  
  if (candidates.length > 0 && candidates[0].score >= ANALYZER_CONFIG.MIN_HEURISTIC_CONFIDENCE) {
    // High confidence heuristic result
    const best = candidates[0];
    const structure = detectMessageStructure(best.element);
    
    console.log('[SafePlayAI] ✅ Found chat container via heuristics');
    return {
      container: best.element,
      structure: structure,
      confidence: best.score,
      method: 'heuristics',
      isGaming: true
    };
  }
  
  // Step 3: Try LLM fallback if heuristics confidence is low
  if (ANALYZER_CONFIG.ENABLE_LLM_FALLBACK && ANALYZER_CONFIG.GROQ_API_KEY) {
    const llmResult = await analyzeDOMWithLLM();
    
    if (llmResult && llmResult.selector && llmResult.confidence > 50) {
      const element = document.querySelector(llmResult.selector);
      if (element) {
        console.log('[SafePlayAI] ✅ Found chat container via LLM');
        return {
          container: element,
          structure: {
            type: 'structured',
            messageClass: llmResult.messageSelector?.replace('.', ''),
            usernameSelector: llmResult.usernameSelector,
            separator: ':',
            confidence: llmResult.confidence
          },
          confidence: llmResult.confidence,
          method: 'llm',
          isGaming: true
        };
      }
    }
  }
  
  // Step 4: Use best heuristic result even if low confidence
  if (candidates.length > 0) {
    const best = candidates[0];
    const structure = detectMessageStructure(best.element);
    
    console.log('[SafePlayAI] ⚠️ Using low-confidence heuristic result');
    return {
      container: best.element,
      structure: structure,
      confidence: best.score,
      method: 'heuristics-low',
      isGaming: true
    };
  }
  
  console.log('[SafePlayAI] ❌ No chat container found');
  return { container: null, structure: null, confidence: 0, method: 'none', isGaming: true };
}

// ============================================================================
// EXPORTS
// ============================================================================

// Make functions available globally
window.SafePlayAI_Analyzer = {
  analyzePageForChat,
  detectGamingWebsite,
  findChatContainersHeuristic,
  detectMessageStructure,
  scoreChatContainer,
  config: ANALYZER_CONFIG
};

console.log('[SafePlayAI] Smart DOM Analyzer ready');
console.log('[SafePlayAI] Use window.SafePlayAI_Analyzer.analyzePageForChat() to analyze');
