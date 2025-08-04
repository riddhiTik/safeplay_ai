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
      return true;
    }
  }
  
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
  isGamePage = detectGamePage();
  
  if (isGamePage) {
    console.log('[SafePlayAI] Game page detected, scanning for toxic content');
    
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
      }
    }
    
    pagesScanned++;
    await saveStats();
  } else {
    console.log('[SafePlayAI] Not a game page');
  }
  
  updatePopupStats();
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[SafePlayAI] Received message:', message);
  
  if (message.type === 'GET_STATS') {
    isGamePage = detectGamePage();
    updatePopupStats();
    
    sendResponse({
      data: {
        pagesScanned: pagesScanned,
        incidentsToday: incidentsToday,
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