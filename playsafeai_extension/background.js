// Background script for SafePlayAI extension
// Handles API calls to avoid CORS issues

const CONFIG = {
  GROQ_API_KEY: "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",
  GROQ_MODEL: "llama-3.1-8b-instant",
  GROQ_URL: "https://api.groq.com/openai/v1/chat/completions",
  API_DELAY_MS: 2000,
  SUPABASE_URL: "https://rfckejeoneliaxzsoffp.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJmY2tlamVvbmVsaWF4enNvZmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgwNDE0MjYsImV4cCI6MjA4MzYxNzQyNn0.sl1NqFg_YUgGVPwYcF6qif5yURWpYEquFo1oLKcowp0"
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

// Ensure anonymous users have a visitor_id (FingerprintJS may not run in content script; fallback to UUID)
function ensureAnonymousVisitorId(cb) {
  chrome.storage.local.get(['safeplayai_auth_token', 'safeplayai_visitor_id'], function(r) {
    if (r.safeplayai_auth_token || (r.safeplayai_visitor_id && String(r.safeplayai_visitor_id).trim())) {
      if (cb) cb(r.safeplayai_visitor_id || null);
      return;
    }
    var vid = 'anon_' + crypto.randomUUID();
    chrome.storage.local.set({ safeplayai_visitor_id: vid }, function() {
      console.log('[SafePlayAI BG] visitor_id ensured (startup):', vid.substring(0, 16) + '...');
      if (cb) cb(vid);
    });
  });
}

chrome.runtime.onStartup.addListener(function() {
  ensureAnonymousVisitorId();
});
chrome.runtime.onInstalled.addListener(function() {
  ensureAnonymousVisitorId();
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

  if (message.type === 'CHECK_ACCESS') {
    chrome.storage.local.get(['safeplayai_auth_token', 'safeplayai_visitor_id'], (st) => {
      const allowed = !!(st.safeplayai_auth_token || (st.safeplayai_visitor_id && String(st.safeplayai_visitor_id).trim()));
      sendResponse({ allowed });
    });
    return true;
  }

  if (message.type === 'GROQ_API_CALL') {
    callGroqAPI(message.prompt, message.maxTokens || 50)
      .then(result => sendResponse(result))
      .catch(err => sendResponse({ error: true, message: err.message }));
    return true;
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
    const msgPreview = (message.data?.message_content || message.data?.messageText || '').substring(0, 50);
    console.log('[SafePlayAI BG] SAVE_TOXIC_MESSAGE received, message:', msgPreview || '(empty)');
    chrome.storage.local.get(['safeplayai_auth_token', 'safeplayai_visitor_id'], (st) => {
      if (st.safeplayai_auth_token) {
        saveToxicMessageToSupabase(message.data)
          .then(result => {
            console.log('[SafePlayAI BG] Toxic message saved to Supabase, id:', result?.id);
            sendResponse({ success: true, result });
            if (result && result.id) {
              checkAndSendRealtimeAlert(message.data, result).catch(e =>
                console.error('[SafePlayAI BG] Realtime alert error:', e)
              );
            }
          })
          .catch(err => {
            console.error('[SafePlayAI BG] ❌ Error saving to Supabase:', err);
            sendResponse({ success: false, error: err.message });
          });
        return;
      }
      let visitorId = (message.data && message.data.visitor_id && String(message.data.visitor_id).trim()) || (st.safeplayai_visitor_id && String(st.safeplayai_visitor_id).trim()) || null;
      if (!visitorId) {
        visitorId = 'anon_' + crypto.randomUUID();
        chrome.storage.local.set({ safeplayai_visitor_id: visitorId }, function() {
          console.log('[SafePlayAI BG] Generated visitor_id (FingerprintJS not set):', visitorId.substring(0, 16) + '...');
          saveToxicMessageAnonymous(visitorId, message.data)
            .then(result => {
              console.log('[SafePlayAI BG] Toxic message saved anonymously, id:', result?.id);
              sendResponse({ success: true, result });
            })
            .catch(err => {
              console.error('[SafePlayAI BG] ❌ Error saving anonymous:', err);
              sendResponse({ success: false, error: err.message });
            });
        });
        return;
      }
      console.log('[SafePlayAI BG] Saving anonymously with visitor_id:', visitorId.substring(0, 12) + '...');
      saveToxicMessageAnonymous(visitorId, message.data)
        .then(result => {
          console.log('[SafePlayAI BG] Toxic message saved anonymously, id:', result?.id);
          sendResponse({ success: true, result });
        })
        .catch(err => {
          console.error('[SafePlayAI BG] ❌ Error saving anonymous:', err);
          sendResponse({ success: false, error: err.message });
        });
    });
    return true;
  }

  return false;
});

// Save toxic message for anonymous user via Edge Function (FingerprintJS visitor_id)
async function saveToxicMessageAnonymous(visitorId, data) {
  const url = `${CONFIG.SUPABASE_URL}/functions/v1/anonymous-save-toxic-message`;
  const body = {
    visitor_id: visitorId,
    game_name: data.game || 'Unknown',
    message_text: data.message_content || data.messageText || '',
    full_message: data.message_content || data.originalText || data.messageText || '',
    detected_word: data.detected_word || null,
    detected_category: data.detection_method || data.detected_category || null,
    url: data.source_url || null,
    username: data.username || null
  };
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + CONFIG.SUPABASE_ANON_KEY,
      'apikey': CONFIG.SUPABASE_ANON_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`anonymous-save failed: ${response.status} - ${errText}`);
  }
  const json = await response.json();
  return json;
}

// Save toxic message to Supabase
async function saveToxicMessageToSupabase(data) {
  try {
    // Get current user from storage if logged in
    let user = null;
    try {
      const storage = await chrome.storage.local.get(['safeplayai_user']);
      if (storage.safeplayai_user) {
        user = storage.safeplayai_user;
      }
    } catch (e) {
      console.log('[SafePlayAI BG] Could not get user from storage:', e);
    }
    
    // Map to actual database column names
    // Actual columns: id, game_name, username, message_text, full_message, 
    //                 detected_word, detected_category, url, timestamp, created_at, user_id
    const cleanData = {
      game_name: data.game || 'Unknown',
      message_text: data.message_content || data.messageText || '',
      full_message: data.message_content || data.originalText || data.messageText || ''
    };
    
    // Add optional fields
    if (data.username) cleanData.username = data.username;
    if (data.detected_word) cleanData.detected_word = data.detected_word;
    if (data.detection_method) cleanData.detected_category = data.detection_method;
    if (data.source_url) cleanData.url = data.source_url;
    
    // Add user_id if user is logged in
    if (user && user.id) {
      cleanData.user_id = user.id;
    }
    
    // Don't send: id (auto), timestamp (default now()), created_at (default now())
    // Don't send: confidence (doesn't exist)
    
    console.log('[SafePlayAI BG] Sending to Supabase:', JSON.stringify(cleanData, null, 2));
    
    // Use user's auth token if available, otherwise use anon key
    let authToken = CONFIG.SUPABASE_ANON_KEY;
    try {
      const storage = await chrome.storage.local.get(['safeplayai_auth_token']);
      if (storage.safeplayai_auth_token) {
        authToken = storage.safeplayai_auth_token;
      }
    } catch (e) {
      console.log('[SafePlayAI BG] Using anon key for auth');
    }
    
    const response = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/toxic_messages`, {
      method: 'POST',
      headers: {
        'apikey': CONFIG.SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
      },
      body: JSON.stringify(cleanData)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Supabase error: ${response.status} - ${errorText}`);
    }
    
    const result = await response.json();
    // Supabase with Prefer: return=representation returns an array of inserted row(s)
    const row = Array.isArray(result) ? result[0] : result;
    return row || result;
  } catch (error) {
    console.error('[SafePlayAI BG] Error saving to Supabase:', error);
    throw error;
  }
}

// Real-time alerts are sent ONLY for highly toxic messages (self-harm, grooming, severe threats).
// We use a rule-based list only – no AI – so alerts are predictable and avoid false positives from vulgar-only content.
const HIGHLY_TOXIC_PATTERNS = [
  'kill yourself', 'kill urself', 'kys', 'end yourself', 'go die', 'go kill yourself',
  'where do you live', "what's your address", 'whats your address',
  'can we meet', 'send me your', 'give me your number',
  'what city', 'which school', 'how old are you'
];

// Throttle + dedupe realtime alerts (Resend allows 2 req/s; avoid 6 emails for same phrase)
let lastRealtimeAlertTime = 0;
const REALTIME_ALERT_MIN_GAP_MS = 1600;
const recentAlertKeys = {}; // key -> timestamp; prune entries older than 90s
const RECENT_ALERT_TTL_MS = 90000;

function getAlertDedupeKey(messageText, highlyToxicPatterns) {
  const t = (messageText || '').toLowerCase();
  for (const pattern of highlyToxicPatterns) {
    if (t.includes(pattern.toLowerCase())) return pattern;
  }
  return t.replace(/\s+/g, ' ').trim().substring(0, 60) || t.substring(0, 60);
}

// Only send real-time alert when message matches HIGHLY_TOXIC_PATTERNS (self-harm / grooming). Vulgar-only (ass, shit, etc.) never triggers alert.
async function checkAndSendRealtimeAlert(originalData, savedMessage) {
  try {
    const messageText = (originalData.message_content || originalData.messageText || '').toLowerCase();
    const detectedWord = (originalData.detected_word || '').toLowerCase();
    console.log('[SafePlayAI BG] 🔍 Checking highly toxic. message_content:', (messageText || '(empty)').substring(0, 60));

    const isHighlyToxic = HIGHLY_TOXIC_PATTERNS.some(pattern => {
      const p = pattern.toLowerCase();
      return messageText.includes(p) || detectedWord.includes(p);
    });

    if (!isHighlyToxic) {
      console.log('[SafePlayAI BG] ⏭️ Skipping real-time alert: not in highly-toxic list (self-harm/grooming only)');
      return;
    }
    // Dedupe: same phrase (e.g. "kill yourself") in last 90s = one email only
    const dedupeKey = getAlertDedupeKey(messageText, HIGHLY_TOXIC_PATTERNS);
    const now = Date.now();
    if (recentAlertKeys[dedupeKey] && (now - recentAlertKeys[dedupeKey]) < RECENT_ALERT_TTL_MS) {
      console.log('[SafePlayAI BG] ⏭️ Skipping real-time alert: already sent for this phrase recently');
      return;
    }
    // Throttle: stay under Resend 2 req/s
    const elapsed = now - lastRealtimeAlertTime;
    if (elapsed < REALTIME_ALERT_MIN_GAP_MS && lastRealtimeAlertTime > 0) {
      await new Promise(r => setTimeout(r, REALTIME_ALERT_MIN_GAP_MS - elapsed));
    }
    lastRealtimeAlertTime = Date.now();
    recentAlertKeys[dedupeKey] = lastRealtimeAlertTime;
    // Prune old keys
    for (const k of Object.keys(recentAlertKeys)) {
      if (lastRealtimeAlertTime - recentAlertKeys[k] > RECENT_ALERT_TTL_MS) delete recentAlertKeys[k];
    }
    console.log('[SafePlayAI BG] ⚠️ Message is highly toxic, preparing alert...');

    // Get user info
    let user = null;
    try {
      const storage = await chrome.storage.local.get(['safeplayai_user']);
      if (storage.safeplayai_user) {
        user = storage.safeplayai_user;
      }
    } catch (e) {
      console.log('[SafePlayAI BG] Could not get user for alert:', e);
    }

    if (!user || !user.id) {
      console.log('[SafePlayAI BG] ⏭️ Skipping real-time alert: no user id in storage');
      return;
    }

    // Prepare message data for edge function (is_highly_toxic so edge function trusts rule or AI decision)
    const alertData = {
      ...savedMessage,
      user_id: user.id,
      is_highly_toxic: true,
      message_text: originalData.message_content || originalData.messageText || '',
      full_message: originalData.message_content || originalData.originalText || originalData.messageText || '',
      game_name: originalData.game || 'Unknown',
      detected_word: originalData.detected_word || '',
      detected_category: originalData.detection_method || '',
      username: originalData.username || 'Unknown',
      url: originalData.source_url || ''
    };

    // Call Supabase Edge Function for real-time alert
    const edgeFunctionUrl = `${CONFIG.SUPABASE_URL}/functions/v1/realtime-alert`;
    console.log('[SafePlayAI BG] 📤 Calling realtime-alert edge function...');
    const alertResponse = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'apikey': CONFIG.SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${CONFIG.SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message: alertData })
    });

    const responseText = await alertResponse.text();
    console.log('[SafePlayAI BG] realtime-alert response status:', alertResponse.status, 'body:', responseText.substring(0, 200));
    if (alertResponse.ok) {
      try {
        const alertResult = JSON.parse(responseText);
        console.log('[SafePlayAI BG] ✅ Real-time alert sent:', alertResult);
      } catch (_) {
        console.log('[SafePlayAI BG] ✅ Real-time alert sent (response not JSON):', responseText.substring(0, 100));
      }
    } else {
      console.error('[SafePlayAI BG] ❌ Failed to send real-time alert:', responseText);
    }
  } catch (error) {
    console.error('[SafePlayAI BG] Error in real-time alert check:', error);
    // Don't throw - alert failure shouldn't break message saving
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
