// Background script for SafePlayAI extension
// Handles API calls to avoid CORS issues

const CONFIG = {
  GROQ_API_KEY: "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",
  GROQ_MODEL: "llama-3.1-8b-instant",
  GROQ_URL: "https://api.groq.com/openai/v1/chat/completions",
  API_DELAY_MS: 2000,
  SUPABASE_URL: "https://fkriutxzvkahljyrovvh.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY"
};

let lastApiCall = 0;
let currentStats = {
  pagesScanned: 0,
  incidentsToday: 0,
  isGamePage: false
};

// Load stats from storage
chrome.storage.local.get(['safeplayai_stats'], function(result) {
  if (result.safeplayai_stats) {
    currentStats = result.safeplayai_stats;
  }
});

function saveStats() {
  chrome.storage.local.set({safeplayai_stats: currentStats});
}

// API call handler (no CORS issues from background)
async function callGroqAPI(prompt, maxTokens = 50) {
  // Rate limiting
  const now = Date.now();
  const timeSince = now - lastApiCall;
  if (timeSince < CONFIG.API_DELAY_MS) {
    console.log('[SafePlayAI BG] ⏳ Rate limiting, waiting', CONFIG.API_DELAY_MS - timeSince, 'ms');
    await new Promise(r => setTimeout(r, CONFIG.API_DELAY_MS - timeSince));
  }
  lastApiCall = Date.now();

  console.log('[SafePlayAI BG] ========== API REQUEST ==========');
  console.log('[SafePlayAI BG] URL:', CONFIG.GROQ_URL);
  console.log('[SafePlayAI BG] Model:', CONFIG.GROQ_MODEL);
  console.log('[SafePlayAI BG] Prompt:', prompt);
  console.log('[SafePlayAI BG] Max Tokens:', maxTokens);

  try {
    const requestBody = {
      model: CONFIG.GROQ_MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: 0,
      max_tokens: maxTokens,
    };
    
    console.log('[SafePlayAI BG] Request Body:', JSON.stringify(requestBody, null, 2));

    const response = await fetch(CONFIG.GROQ_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${CONFIG.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    console.log('[SafePlayAI BG] ========== API RESPONSE ==========');
    console.log('[SafePlayAI BG] Status:', response.status, response.statusText);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[SafePlayAI BG] ❌ API Error:', errorText);
      if (response.status === 429) {
        CONFIG.API_DELAY_MS = Math.min(CONFIG.API_DELAY_MS * 2, 15000);
        console.log('[SafePlayAI BG] Rate limited! New delay:', CONFIG.API_DELAY_MS);
      }
      return { error: true, status: response.status, errorText };
    }

    const data = await response.json();
    console.log('[SafePlayAI BG] Full Response:', JSON.stringify(data, null, 2));
    
    const result = data.choices?.[0]?.message?.content?.trim();
    console.log('[SafePlayAI BG] ✅ Extracted Result:', result);
    console.log('[SafePlayAI BG] ================================');
    
    return { success: true, result };
  } catch (err) {
    console.error('[SafePlayAI BG] ❌ Exception:', err.message);
    return { error: true, message: err.message };
  }
}

// Message handler
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[SafePlayAI BG] Message:', message.type);

  // Handle API calls from content script
  if (message.type === 'GROQ_API_CALL') {
    callGroqAPI(message.prompt, message.maxTokens || 50)
      .then(result => sendResponse(result))
      .catch(err => sendResponse({ error: true, message: err.message }));
    return true; // Keep channel open for async response
  }

  if (message.type === 'UPDATE_STATS') {
    currentStats = message.data;
    saveStats();
  }
  
  if (message.type === 'TOXICITY_ALERT') {
    currentStats.incidentsToday++;
    saveStats();
    
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icon128.png'),
      title: '⚠️ SafePlayAI - Toxic Chat',
      message: message.text?.substring(0, 100) || 'Toxic content detected',
    });
  }
  
  if (message.type === 'GET_STATS') {
    sendResponse({ data: currentStats });
  }
  
  if (message.type === 'SAVE_TOXIC_MESSAGE') {
    saveToxicMessageToSupabase(message.data)
      .then(result => {
        console.log('[SafePlayAI BG] ✅ Toxic message saved to Supabase');
        sendResponse({ success: true, result });
      })
      .catch(err => {
        console.error('[SafePlayAI BG] ❌ Error saving to Supabase:', err);
        sendResponse({ success: false, error: err.message });
      });
    return true; // Keep channel open for async response
  }

  return false;
});

// Save toxic message to Supabase
async function saveToxicMessageToSupabase(data) {
  try {
    const response = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/toxic_messages`, {
      method: 'POST',
      headers: {
        'apikey': CONFIG.SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${CONFIG.SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
      },
      body: JSON.stringify(data)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Supabase error: ${response.status} - ${errorText}`);
    }
    
    const result = await response.json();
    return result;
  } catch (error) {
    console.error('[SafePlayAI BG] Error saving to Supabase:', error);
    throw error;
  }
}

chrome.runtime.onInstalled.addListener(() => {
  console.log('[SafePlayAI BG] Extension installed');
  const today = new Date().toDateString();
  chrome.storage.local.get(['safeplayai_last_date'], function(result) {
    if (result.safeplayai_last_date !== today) {
      currentStats.incidentsToday = 0;
      currentStats.pagesScanned = 0;
      chrome.storage.local.set({
        safeplayai_last_date: today,
        safeplayai_stats: currentStats
      });
    }
  });
});

console.log('[SafePlayAI BG] Background script loaded');
