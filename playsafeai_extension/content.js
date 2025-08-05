<<<<<<< HEAD
// SafePlayAI Extension - SIMPLE WORKING VERSION
console.log('[SafePlayAI] Simple working version loaded');

let incidentsToday = 0;
let pagesScanned = 0;
let isGamePage = false;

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
  await saveStats();
  updatePopupStats();
  console.log('[SafePlayAI] Stats reset to 0');
}

// SIMPLE GAME DETECTION
function detectGamePage() {
  const url = window.location.href.toLowerCase();
  const title = document.title.toLowerCase();
  
  // Gaming sites
  const gameSites = [
    'roblox.com', 'skribbl.io', 'minecraft.net', 'fortnite.com',
    'twitch.tv', 'discord.com', 'steam.com', 'epicgames.com'
  ];
  
  // Check URL
  for (const site of gameSites) {
    if (url.includes(site)) {
      console.log('[SafePlayAI] Gaming site detected:', site);
=======
// SafePlayAI Extension - Working Version
console.log('[SafePlayAI] Content script loaded');

let pagesScanned = 0;
let incidentsToday = 0;
let isGamePage = false;
let lastScannedUrl = ''; // Track last scanned URL to avoid duplicates

// Game detection patterns
const GAME_PATTERNS = [
  /skribbl\.io/i,
  /roblox\.com/i,
  /minecraft\.net/i,
  /fortnite\.com/i,
  /twitch\.tv/i,
  /discord\.com/i
];

function detectGamePage() {
  const url = window.location.href;
  const title = document.title.toLowerCase();
  
  console.log('[SafePlayAI] Checking if page is game:', url);
  
  // Check URL patterns
  for (const pattern of GAME_PATTERNS) {
    if (pattern.test(url)) {
      console.log('[SafePlayAI] Game detected via URL pattern:', pattern);
>>>>>>> 7328946cf5ec29eff218024ce12794c559590248
      return true;
    }
  }
  
<<<<<<< HEAD
  // Check title
  const gameKeywords = ['game', 'play', 'gaming', 'roblox', 'minecraft', 'fortnite', 'twitch', 'discord'];
  for (const keyword of gameKeywords) {
    if (title.includes(keyword)) {
      console.log('[SafePlayAI] Game detected via title:', keyword);
      return true;
    }
  }
  
  return false;
}

// SIMPLE TEXT EXTRACTION - Focus on chat areas
function extractText() {
  let text = '';
  
  // Focus on chat/message areas
  const chatSelectors = [
    '.chat', '.message', '.msg', '.comment',
    '[class*="chat"]', '[class*="message"]', '[class*="comment"]',
    '[id*="chat"]', '[id*="message"]', '[id*="comment"]',
    '.discord-message', '.twitch-chat', '.roblox-chat'
  ];
  
  // Extract text from chat areas
  for (const selector of chatSelectors) {
    const elements = document.querySelectorAll(selector);
    elements.forEach(element => {
      if (element.textContent) {
        text += element.textContent + ' ';
      }
    });
  }
  
  // If no chat areas found, get all text as backup
  if (text.length < 10) {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null,
      false
    );
    
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentNode && 
          getComputedStyle(node.parentNode).visibility !== 'hidden' && 
          getComputedStyle(node.parentNode).display !== 'none') {
        text += node.textContent + ' ';
      }
    }
  }
  
  return text.trim();
}

// SIMPLE TOXIC DETECTION - Only detect actual toxic words
function detectToxicContent(text) {
  const toxicWords = [
    // Profanity
    'fuck', 'shit', 'bitch', 'ass', 'dick', 'pussy', 'whore', 'slut',
    // Hate speech
    'kill yourself', 'kys', 'stfu', 'gtfo', 'fuck you', 'you suck',
    'i hate you', 'die', 'go die', 'nazi', 'racist',
    // Gaming toxicity
    'noob', 'trash', 'garbage', 'uninstall', 'delete game',
    'camping', 'camper', 'hacker', 'cheater'
  ];
  
  const lowerText = text.toLowerCase();
  const found = [];
  
  for (const word of toxicWords) {
    if (lowerText.includes(word)) {
      found.push({
        word: word,
        confidence: 0.9,
        method: 'rule-based'
      });
    }
  }
  
  return found;
}

// SIMPLE INCIDENT REPORTING
async function reportIncident(toxicWord) {
  incidentsToday++;
  console.log('[SafePlayAI] 🚨 TOXIC CONTENT DETECTED:', toxicWord);
  console.log('[SafePlayAI] Total incidents today:', incidentsToday);
  
  // Save immediately
  await saveStats();
  
  // Update popup
  updatePopupStats();
  
  // Show notification
  chrome.runtime.sendMessage({
    type: 'TOXICITY_ALERT',
    text: `Toxic content detected: "${toxicWord}"`
  });
}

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

// MAIN SCANNING FUNCTION - Simple and reliable
async function scanPage() {
  console.log('[SafePlayAI] Scanning page...');
  
  // Check if it's a game page
=======
  // Check for game-like elements
  const gameElements = document.querySelectorAll('canvas, .game, .play, [class*="game"], [id*="game"]');
  if (gameElements.length > 0) {
    console.log('[SafePlayAI] Game detected via DOM elements:', gameElements.length);
    return true;
  }
  
  console.log('[SafePlayAI] Not a game page');
  return false;
}

function extractVisibleText() {
  let text = '';
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentNode && 
        getComputedStyle(node.parentNode).visibility !== 'hidden' && 
        getComputedStyle(node.parentNode).display !== 'none') {
      text += node.textContent + ' ';
    }
  }
  return text.trim();
}

function ruleBasedDetect(text) {
  const toxicWords = [
    'bitch', 'fuck', 'shit', 'ass', 'dick', 'pussy', 'whore', 'slut',
    'kill yourself', 'kill urself', 'kys', 'stfu', 'gtfo', 'fuck you',
    'you suck', 'youre ugly', 'kill yourself', 'i hate you'
  ];
  
  const results = [];
  for (const word of toxicWords) {
    if (text.toLowerCase().includes(word.toLowerCase())) {
      results.push({ label: 'toxic', match: word });
    }
  }
  return results;
}

async function reportToParentApp(incidentType, detectedText, confidence) {
  try {
    const response = await fetch('https://safeplayai-backend-v83k.onrender.com/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: incidentType,
        text: detectedText,
        confidence: confidence,
        source: 'web_extension',
        timestamp: new Date().toISOString(),
        url: window.location.href,
        window_title: document.title
      })
    });
    
    if (response.ok) {
      console.log('[SafePlayAI] Incident reported to parent backend');
      incidentsToday++;
      updatePopupStats();
    }
  } catch (err) {
    console.log('[SafePlayAI] Failed to report incident:', err);
  }
}

function updatePopupStats() {
  try {
    chrome.runtime.sendMessage({
      type: 'UPDATE_STATS',
      data: {
        pagesScanned: pagesScanned,
        incidentsToday: incidentsToday,
        isGamePage: isGamePage
      }
    });
    console.log('[SafePlayAI] Stats updated:', { pagesScanned, incidentsToday, isGamePage });
  } catch (err) {
    console.log('[SafePlayAI] Failed to update stats:', err);
  }
}

function scanPage() {
  const currentUrl = window.location.href;
  
  // Only scan if URL has changed or it's been more than 10 seconds
  if (currentUrl === lastScannedUrl) {
    console.log('[SafePlayAI] URL already scanned, skipping...');
    return;
  }
  
  console.log('[SafePlayAI] Scanning page...');
  
  // Update game page detection
>>>>>>> 7328946cf5ec29eff218024ce12794c559590248
  isGamePage = detectGamePage();
  
  if (isGamePage) {
    console.log('[SafePlayAI] Game page detected, scanning for toxic content');
    
<<<<<<< HEAD
    // Extract text
    const pageText = extractText();
    console.log('[SafePlayAI] Extracted text length:', pageText.length);
    
    if (pageText.length > 10) {
      // Detect toxic content
      const toxicResults = detectToxicContent(pageText);
      
      if (toxicResults.length > 0) {
        console.log('[SafePlayAI] 🚨 TOXIC CONTENT FOUND:', toxicResults);
        
        // Report each incident
        for (const result of toxicResults) {
          await reportIncident(result.word);
        }
      } else {
        console.log('[SafePlayAI] No toxic content detected');
=======
    // Extract text from page
    const pageText = extractVisibleText();
    console.log('[SafePlayAI] Extracted text length:', pageText.length);
    
    if (pageText.length > 10) { // Only scan if there's meaningful text
      // Detect toxic content
      const toxicResults = ruleBasedDetect(pageText);
      
      if (toxicResults.length > 0) {
        console.log('[SafePlayAI] Toxic content detected:', toxicResults);
        
        // Report each incident
        for (const result of toxicResults) {
          reportToParentApp('toxic', result.match, 0.9);
        }
>>>>>>> 7328946cf5ec29eff218024ce12794c559590248
      }
    }
    
    pagesScanned++;
<<<<<<< HEAD
    await saveStats();
  } else {
    console.log('[SafePlayAI] Not a game page');
  }
  
=======
    lastScannedUrl = currentUrl;
  } else {
    console.log('[SafePlayAI] Not a game page, skipping scan');
  }
  
  // Always update popup stats
>>>>>>> 7328946cf5ec29eff218024ce12794c559590248
  updatePopupStats();
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[SafePlayAI] Received message:', message);
  
  if (message.type === 'GET_STATS') {
<<<<<<< HEAD
    isGamePage = detectGamePage();
    updatePopupStats();
    
=======
    // Force update game page detection and stats
    isGamePage = detectGamePage();
    updatePopupStats();
    
    // Send immediate response
>>>>>>> 7328946cf5ec29eff218024ce12794c559590248
    sendResponse({
      data: {
        pagesScanned: pagesScanned,
        incidentsToday: incidentsToday,
<<<<<<< HEAD
        isGamePage: isGamePage,
        enhancedDetectionActive: true
      }
    });
    return true;
  }
});

// Initialize extension
async function initialize() {
  console.log('[SafePlayAI] Initializing simple working version...');
  
  // Load stats
  await loadStats();
  
  // Initial scan
  await scanPage();
  
  // Scan every 10 seconds
  setInterval(scanPage, 10000);
  
  console.log('[SafePlayAI] Simple version initialized and running');
}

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
    await reportIncident(results[0].word);
    console.log('[SafePlayAI Test] ✅ Incident simulated!');
  } else {
    console.log('[SafePlayAI Test] ❌ No toxic content found');
  }
};

window.resetStats = async function() {
  await resetStats();
  console.log('[SafePlayAI Test] Stats reset to 0');
};

console.log('[SafePlayAI] Test functions available:');
console.log('  - testDetection("text") - Test detection');
console.log('  - simulateIncident("text") - Simulate incident');
console.log('  - resetStats() - Reset stats to 0'); 
=======
        isGamePage: isGamePage
      }
    });
    return true; // Keep message channel open for async response
  }
});

// Listen for page changes (SPA navigation)
let currentUrl = window.location.href;
function checkForPageChange() {
  if (window.location.href !== currentUrl) {
    console.log('[SafePlayAI] Page changed, re-scanning...');
    currentUrl = window.location.href;
    lastScannedUrl = ''; // Reset last scanned URL to allow new scan
    scanPage();
  }
}

// Initial scan
console.log('[SafePlayAI] Starting initial scan...');
scanPage();

// Set up periodic scanning and page change detection (reduced frequency)
setInterval(() => {
  checkForPageChange();
  // Only scan if it's a game page and we haven't scanned this URL recently
  if (isGamePage && window.location.href !== lastScannedUrl) {
    scanPage();
  }
}, 10000); // Check every 10 seconds instead of 5

// Also listen for popstate (back/forward navigation)
window.addEventListener('popstate', () => {
  console.log('[SafePlayAI] Navigation detected, re-scanning...');
  setTimeout(() => {
    lastScannedUrl = ''; // Reset to allow new scan
    scanPage();
  }, 100); // Small delay to let page load
});

console.log('[SafePlayAI] Extension initialized and running'); 
>>>>>>> 7328946cf5ec29eff218024ce12794c559590248
