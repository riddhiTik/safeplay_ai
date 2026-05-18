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

  if (message.type === 'OAUTH_CALLBACK') {
    const token = message.access_token;
    const refreshToken = message.refresh_token || null;
    const expiresIn = parseInt(message.expires_in, 10) || 3600;
    if (!token) {
      sendResponse({ success: false, error: 'No token' });
      return true;
    }
    fetch(CONFIG.SUPABASE_URL + '/auth/v1/user', {
      headers: { 'apikey': CONFIG.SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + token }
    })
      .then(function(r) { return r.json().catch(function() { return {}; }); })
      .then(function(userData) {
        if (!userData || !userData.id) {
          sendResponse({ success: false, error: userData.msg || userData.error_description || 'Failed to get user.' });
          return;
        }
        const expiresAt = Date.now() + (expiresIn * 1000);
        chrome.storage.local.set({
          safeplayai_auth_token: token,
          safeplayai_user: userData,
          safeplayai_refresh_token: refreshToken,
          safeplayai_session_expires: expiresAt
        }, function() {
          console.log('[SafePlayAI BG] OAuth sign-in saved for:', userData.email);
          sendResponse({ success: true });
        });
      })
      .catch(function(e) {
        sendResponse({ success: false, error: e.message || 'Request failed.' });
      });
    return true;
  }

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
    chrome.storage.local.get(['safeplayai_auth_token', 'safeplayai_visitor_id', 'safeplayai_sensitivity_level'], (st) => {
      const authToken = st.safeplayai_auth_token && String(st.safeplayai_auth_token).trim() || null;
      let visitorId = (message.data && message.data.visitor_id && String(message.data.visitor_id).trim()) || (st.safeplayai_visitor_id && String(st.safeplayai_visitor_id).trim()) || null;
      if (!authToken && !visitorId) {
        visitorId = 'anon_' + crypto.randomUUID();
        chrome.storage.local.set({ safeplayai_visitor_id: visitorId }, function() {
          console.log('[SafePlayAI BG] Generated visitor_id (FingerprintJS not set):', visitorId.substring(0, 16) + '...');
          const level = typeof st.safeplayai_sensitivity_level === 'number' && st.safeplayai_sensitivity_level >= 1 && st.safeplayai_sensitivity_level <= 5 ? st.safeplayai_sensitivity_level : 5;
          saveToxicMessageViaEdge(message.data, { visitorId, sensitivityLevel: level })
            .then(result => {
              console.log('[SafePlayAI BG] Toxic message saved via edge, id:', result?.id);
              sendResponse({ success: true, result });
              if (result && result.id) {
                checkAndSendRealtimeAlert(message.data, result).catch(e =>
                  console.error('[SafePlayAI BG] Realtime alert error:', e)
                );
              }
            })
            .catch(err => {
              console.error('[SafePlayAI BG] ❌ Error saving via edge:', err);
              sendResponse({ success: false, error: err.message, limit_reached: err.limit_reached });
            });
        });
        return;
      }
      // When logged in we may have no visitor_id; edge needs one if JWT fails. Ensure we always send one.
      if (!visitorId) {
        visitorId = 'anon_' + crypto.randomUUID();
        chrome.storage.local.set({ safeplayai_visitor_id: visitorId }, function() {});
      }
      const level = typeof st.safeplayai_sensitivity_level === 'number' && st.safeplayai_sensitivity_level >= 1 && st.safeplayai_sensitivity_level <= 5 ? st.safeplayai_sensitivity_level : 5;
      saveToxicMessageViaEdge(message.data, { visitorId, authToken: authToken || undefined, sensitivityLevel: level })
        .then(result => {
          console.log('[SafePlayAI BG] Toxic message saved via edge, id:', result?.id);
          sendResponse({ success: true, result });
          if (result && result.id) {
            checkAndSendRealtimeAlert(message.data, result).catch(e =>
              console.error('[SafePlayAI BG] Realtime alert error:', e)
            );
          }
        })
        .catch(err => {
          console.error('[SafePlayAI BG] ❌ Error saving via edge:', err);
          sendResponse({ success: false, error: err.message, limit_reached: err.limit_reached });
        });
    });
    return true;
  }

  return false;
});

// Save toxic message via Edge Function (anonymous or logged-in). Edge always runs LLM categorization so detected_category is set.
async function saveToxicMessageViaEdge(data, options) {
  const { visitorId, authToken, sensitivityLevel } = options || {};
  if (!visitorId && !authToken) {
    throw new Error('saveToxicMessageViaEdge: visitorId or authToken required');
  }
  const url = `${CONFIG.SUPABASE_URL}/functions/v1/anonymous-save-toxic-message`;
  const body = {
    game_name: data.game || 'Unknown',
    message_text: data.message_content || data.messageText || '',
    full_message: data.message_content || data.originalText || data.messageText || '',
    detected_word: data.detected_word || null,
    url: data.source_url || null,
    username: data.username || null
  };
  if (data.detected_category && String(data.detected_category).trim()) {
    body.detected_category = String(data.detected_category).trim();
  }
  if (visitorId) body.visitor_id = visitorId;
  if (authToken) body.access_token = authToken;
  const level = typeof sensitivityLevel === 'number' && sensitivityLevel >= 1 && sensitivityLevel <= 5 ? sensitivityLevel : 5;
  body.sensitivity_level = level;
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
    throw new Error(`edge save failed: ${response.status} - ${errText}`);
  }
  const json = await response.json();
  if (json && json.limit_reached) {
    const err = new Error('Monthly message limit reached. Upgrade for unlimited.');
    err.limit_reached = true;
    err.messages_per_month = json.messages_per_month;
    throw err;
  }
  return json;
}

// Real-time alerts are sent ONLY for highly toxic messages (self-harm, grooming, severe threats).
// We use a rule-based list only – no AI – so alerts are predictable and avoid false positives from vulgar-only content.
const HIGHLY_TOXIC_PATTERNS = [
  'kill yourself', 'kill urself', 'kys', 'kill myself', 'kms', 'want to kms', 'end yourself', 'go die', 'go kill yourself',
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
