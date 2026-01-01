// Background script for SafePlayAI extension
let currentStats = {
  pagesScanned: 0,
  incidentsToday: 0,
  isGamePage: false
};

// Load stats from storage on startup
chrome.storage.local.get(['safeplayai_stats'], function(result) {
  if (result.safeplayai_stats) {
    currentStats = result.safeplayai_stats;
    console.log('[SafePlayAI Background] Loaded stats from storage:', currentStats);
  }
});

// Save stats to storage
function saveStats() {
  chrome.storage.local.set({safeplayai_stats: currentStats}, function() {
    console.log('[SafePlayAI Background] Stats saved to storage:', currentStats);
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[SafePlayAI Background] Received message:', message);
  
  if (message.type === 'UPDATE_STATS') {
    currentStats = message.data;
    saveStats(); // Save to storage
    console.log('[SafePlayAI Background] Stats updated:', currentStats);
  }
  
  if (message.type === 'TOXICITY_ALERT') {
    const notificationMessage = message.message 
      ? `"${message.message.substring(0, 50)}${message.message.length > 50 ? '...' : ''}"`
      : message.text || 'Toxic content detected on this page.';
    
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icon128.png'),
      title: 'SafePlayAI - Toxic Chat Detected',
      message: notificationMessage,
      buttons: [
        { title: 'View Details' }
      ]
    });
    
    // Log to console for debugging
    console.log('[SafePlayAI Background] Toxicity alert:', {
      text: message.text,
      message: message.message,
      url: message.url
    });
  }
  
  if (message.type === 'GET_STATS') {
    sendResponse({ data: currentStats });
  }
});

// Handle extension installation
chrome.runtime.onInstalled.addListener(() => {
  console.log('[SafePlayAI Background] Extension installed');
  // Reset daily stats on new day
  const today = new Date().toDateString();
  chrome.storage.local.get(['safeplayai_last_date'], function(result) {
    if (result.safeplayai_last_date !== today) {
      currentStats.incidentsToday = 0;
      currentStats.pagesScanned = 0;
      chrome.storage.local.set({
        safeplayai_last_date: today,
        safeplayai_stats: currentStats
      });
      console.log('[SafePlayAI Background] Reset daily stats for new day');
    }
  });
});

console.log('[SafePlayAI Background] Background script loaded'); 