// SentryPulse AI Popup JavaScript
console.log('[SentryPulseAI Popup] Script loaded');

// Supabase configuration from config.js
const SUPABASE_URL = CONFIG.SUPABASE_URL;
const SUPABASE_ANON_KEY = CONFIG.SUPABASE_ANON_KEY;

// Initialize stats
let currentStats = {
    pagesScanned: 0,
    incidentsToday: 0,
    isGamePage: true  // Always true - we monitor all pages now
};

// Auth state
let currentUser = null;
let authToken = null;
let hasActiveSubscription = false;

const INJECT_SCRIPT_FILES = [
    'libs/fp.umd.min.js',
    'fingerprint-init.js',
    'toxicity-unsafe-terms.js',
    'toxicity-engine.js',
    'toxicity-algo-v2.js',
    'content-v2.js'
];

function isRestrictedTabUrl(url) {
    if (!url || typeof url !== 'string') return true;
    return (
        url.startsWith('chrome://') ||
        url.startsWith('chrome-extension://') ||
        url.startsWith('edge://') ||
        url.startsWith('about:') ||
        url.startsWith('view-source:')
    );
}

async function ensureMonitoringInjectedIntoActiveTab() {
    return new Promise((resolve) => {
        chrome.tabs.query({ active: true, currentWindow: true }, async function(tabs) {
            try {
                const tab = tabs && tabs[0];
                if (!tab || !tab.id || isRestrictedTabUrl(tab.url)) {
                    resolve(false);
                    return;
                }
                await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    files: INJECT_SCRIPT_FILES
                });
                console.log('[SentryPulseAI Popup] Injected monitoring scripts into active tab:', tab.id);
                resolve(true);
            } catch (error) {
                console.warn('[SentryPulseAI Popup] Could not inject monitoring scripts:', error && error.message ? error.message : error);
                resolve(false);
            }
        });
    });
}

// FingerprintJS visitor_id for anonymous users (no login) - load from extension lib (CSP-safe)
function getFingerprintScriptUrl() {
    return chrome.runtime.getURL('libs/fp.umd.min.js');
}

function loadScript(src) {
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + src));
        (document.head || document.documentElement).appendChild(s);
    });
}

async function ensureVisitorId() {
    return new Promise((resolve) => {
        chrome.storage.local.get(['safeplayai_visitor_id', 'safeplayai_auth_token'], async (r) => {
            if (r.safeplayai_auth_token) {
                resolve(r.safeplayai_visitor_id || null);
                return;
            }
            if (r.safeplayai_visitor_id) {
                resolve(r.safeplayai_visitor_id);
                return;
            }
            try {
                await loadScript(getFingerprintScriptUrl());
                const FingerprintJS = window.FingerprintJS || window.Fingerprintjs;
                if (!FingerprintJS || typeof FingerprintJS.load !== 'function') {
                    resolve(null);
                    return;
                }
                const fp = await FingerprintJS.load();
                const result = await fp.get();
                const visitorId = (result && result.visitorId) ? String(result.visitorId) : null;
                if (visitorId) {
                    chrome.storage.local.set({ safeplayai_visitor_id: visitorId });
                }
                resolve(visitorId);
            } catch (e) {
                console.error('[SentryPulseAI Popup] FingerprintJS error:', e);
                resolve(null);
            }
        });
    });
}

// Update popup display
function updateDisplay() {
    
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    const statusDetail = document.getElementById('status-detail');
    
    // Always show active monitoring - we monitor all pages now
    statusIndicator.style.background = '#4CAF50';
    statusText.textContent = 'Active & Monitoring';
    statusDetail.textContent = 'Scanning for toxic content...';
}

// Listen for stats updates from content script (only when not logged in; when logged in we show user-specific stats from Supabase)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'UPDATE_STATS' && !currentUser) {
        currentStats = message.data;
        updateDisplay();
    }
});

// Request current stats when popup opens
function requestStats() {
    chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
        if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id, {type: 'GET_STATS'}, function(response) {
                if (response && response.data) {
                    currentStats = response.data;
                    updateDisplay();
                    console.log('[SentryPulseAI Popup] Got stats from content script:', currentStats);
                } else {
                    console.log('[SentryPulseAI Popup] No response from content script, trying background');
                    // Fallback to background script
                    chrome.runtime.sendMessage({type: 'GET_STATS'}, function(bgResponse) {
                        if (bgResponse && bgResponse.data) {
                            currentStats = bgResponse.data;
                            updateDisplay();
                            console.log('[SentryPulseAI Popup] Got stats from background:', currentStats);
                        }
                    });
                }
            });
        }
    });
}

function openDashboard() {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
}

function openAdminDashboard() {
    chrome.tabs.create({ url: chrome.runtime.getURL('admin-dashboard.html') });
}

function openSettings() {
    chrome.tabs.create({ url: 'https://riddhiTik.github.io/safeplayai-privacy/' });
}

function openSupport() {
    chrome.tabs.create({ url: chrome.runtime.getURL('support.html') });
}

// Fetch user-specific or anonymous stats from Supabase
async function fetchUserStats() {
    if (currentUser && authToken) {
        try {
            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);
            const todayIso = todayStart.toISOString();
            const headers = {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json',
                'Prefer': 'count=exact'
            };
            const baseUrl = `${SUPABASE_URL}/rest/v1/toxic_messages?user_id=eq.${encodeURIComponent(currentUser.id)}`;
            const [todayRes, totalRes] = await Promise.all([
                fetch(`${baseUrl}&created_at=gte.${encodeURIComponent(todayIso)}&select=id`, { headers }),
                fetch(`${baseUrl}&select=id`, { headers })
            ]);
            let incidentsToday = 0;
            let pagesScanned = 0;
            if (todayRes.ok) {
                const range = todayRes.headers.get('Content-Range');
                if (range) { const m = range.match(/\/(\d+)$/); if (m) incidentsToday = parseInt(m[1], 10); }
            }
            if (totalRes.ok) {
                const range = totalRes.headers.get('Content-Range');
                if (range) { const m = range.match(/\/(\d+)$/); if (m) pagesScanned = parseInt(m[1], 10); }
            }
            currentStats = { incidentsToday, pagesScanned, isGamePage: true };
            updateDisplay();
        } catch (error) {
            console.error('[SentryPulseAI Popup] Error fetching user stats:', error);
            currentStats = { pagesScanned: 0, incidentsToday: 0, isGamePage: true };
            updateDisplay();
        }
        savePopupCache();
        return;
    }
    const visitorId = await ensureVisitorId();
    if (!visitorId) {
        currentStats = { pagesScanned: 0, incidentsToday: 0, isGamePage: true };
        updateDisplay();
        savePopupCache();
        return;
    }
    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/anonymous-get-toxic-messages`, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY, 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ visitor_id: visitorId })
        });
        const json = await res.json().catch(() => ({}));
        const list = (json.data && Array.isArray(json.data)) ? json.data : [];
        const now = new Date();
        const todayLocal = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
        const todayMessages = list.filter(m => {
          const d = new Date(m.created_at);
          const md = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
          return md === todayLocal;
        });
        currentStats = { incidentsToday: todayMessages.length, pagesScanned: list.length, isGamePage: true };
        updateDisplay();
    } catch (error) {
        console.error('[SentryPulseAI Popup] Error fetching anonymous stats:', error);
        currentStats = { pagesScanned: 0, incidentsToday: 0, isGamePage: true };
        updateDisplay();
    }
    savePopupCache();
}

// Fetch toxic messages by game (user when logged in, anonymous by visitor_id)
async function fetchToxicMessagesByGame() {
    if (currentUser && authToken) {
        const userId = currentUser.id;
        try {
            const response = await fetch(
                `${SUPABASE_URL}/rest/v1/toxic_messages?user_id=eq.${encodeURIComponent(userId)}&select=game_name,user_id`,
                {
                    headers: {
                        'apikey': SUPABASE_ANON_KEY,
                        'Authorization': `Bearer ${authToken}`,
                        'Content-Type': 'application/json'
                    }
                }
            );
            if (!response.ok) {
                updateToxicMessagesDisplay({});
                return;
            }
            const data = await response.json();
            const gameCounts = {};
            const forUser = Array.isArray(data) ? data.filter(msg => msg.user_id === userId) : [];
            forUser.forEach(msg => {
                const game = msg.game_name || 'Unknown';
                gameCounts[game] = (gameCounts[game] || 0) + 1;
            });
            updateToxicMessagesDisplay(gameCounts);
        } catch (error) {
            updateToxicMessagesDisplay({});
        }
        return;
    }
    const visitorId = await ensureVisitorId();
    if (!visitorId) {
        updateToxicMessagesDisplay({});
        return;
    }
    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/anonymous-get-toxic-messages`, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY, 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ visitor_id: visitorId })
        });
        const json = await res.json().catch(() => ({}));
        const list = (json.data && Array.isArray(json.data)) ? json.data : [];
        const gameCounts = {};
        list.forEach(msg => {
            const game = msg.game_name || 'Unknown';
            gameCounts[game] = (gameCounts[game] || 0) + 1;
        });
        updateToxicMessagesDisplay(gameCounts);
    } catch (error) {
        updateToxicMessagesDisplay({});
    }
}

function updateToxicMessagesDisplay(gameCounts) {
    const section = document.getElementById('toxic-messages-section');
    const gamesList = document.getElementById('games-list');
    if (!section || !gamesList) return;

    section.style.display = 'block';
    const games = Object.keys(gameCounts || {});
    if (games.length === 0) {
        gamesList.innerHTML = '<div class="game-item" style="opacity:0.8;font-size:11px;">No toxic messages by game yet</div>';
        return;
    }
    gamesList.innerHTML = '';
    games.forEach(game => {
        const gameItem = document.createElement('div');
        gameItem.className = 'game-item';
        const gameName = document.createElement('span');
        gameName.className = 'game-name';
        gameName.textContent = game;
        const badge = document.createElement('span');
        badge.className = 'game-badge';
        badge.textContent = gameCounts[game];
        gameItem.appendChild(gameName);
        gameItem.appendChild(badge);
        gamesList.appendChild(gameItem);
    });
}

// Initialize display (user-specific stats load after auth in DOMContentLoaded)
updateDisplay();

// Authentication functions
async function signUp(email, password) {
    try {
        const response = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
            method: 'POST',
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                email: email,
                password: password
            })
        });

        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error_description || data.message || 'Signup failed');
        }

        const token = data.access_token || data.session?.access_token;
        if (data.user && token) {
            authToken = token;
            const refreshToken = data.refresh_token || data.session?.refresh_token;
            currentUser = data.user;
            const expiresAt = Date.now() + (365 * 24 * 60 * 60 * 1000);
            await saveAuthState(authToken, currentUser, refreshToken, expiresAt);
            return { success: true, user: currentUser };
        }
        if (data.user || response.ok) {
            return { success: true, needsConfirmation: true };
        }
        return { success: false, error: 'Signup failed. Please try again.' };
    } catch (error) {
        console.error('[SentryPulseAI Popup] Signup error:', error);
        return { success: false, error: error.message };
    }
}

async function requestPasswordReset(email) {
    try {
        const redirectTo = chrome.runtime.getURL('reset-password.html');
        const response = await fetch(`${SUPABASE_URL}/auth/v1/recover`, {
            method: 'POST',
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email: email, redirect_to: redirectTo })
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.msg || data.error_description || data.message || 'Failed to send reset email');
        }
        return { success: true };
    } catch (error) {
        console.error('[SentryPulseAI Popup] Password reset error:', error);
        return { success: false, error: error.message };
    }
}

async function signIn(email, password) {
    try {
        const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
            method: 'POST',
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                email: email,
                password: password
            })
        });

        const data = await response.json();
        
        if (!response.ok) {
            const msg = (data.error_description || data.message || '').toLowerCase();
            if (msg.indexOf('email not confirmed') !== -1 || msg.indexOf('confirm your email') !== -1) {
                return { success: false, error: 'Please confirm your email first. Check your inbox for the verification link, then try logging in again.' };
            }
            throw new Error(data.error_description || data.message || 'Login failed');
        }

        if (data.user) {
            authToken = data.access_token;
            const refreshToken = data.refresh_token || data.session?.refresh_token;
            currentUser = data.user;
            const expiresAt = Date.now() + (365 * 24 * 60 * 60 * 1000);
            await saveAuthState(authToken, currentUser, refreshToken, expiresAt);
            return { success: true, user: currentUser };
        }
        return { success: false, error: 'Login failed. Please try again.' };
    } catch (error) {
        console.error('[SentryPulseAI Popup] Login error:', error);
        return { success: false, error: error.message };
    }
}

function getGoogleOAuthRedirectUrl() {
    if (typeof chrome !== 'undefined' && chrome.identity && chrome.identity.getRedirectURL) {
        return chrome.identity.getRedirectURL();
    }
    return null;
}

function buildGoogleAuthUrl(redirectTo) {
    // Use implicit token flow for Chrome extension OAuth callbacks.
    // The popup parser expects access_token/refresh_token in the URL hash.
    return SUPABASE_URL + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(redirectTo) + '&apikey=' + encodeURIComponent(SUPABASE_ANON_KEY);
}

async function signInWithGoogle() {
    var redirectUrl = getGoogleOAuthRedirectUrl();
    if (!redirectUrl) {
        return { success: false, error: 'OAuth is not available in this context.' };
    }
    var authUrl = buildGoogleAuthUrl(redirectUrl);
    return new Promise(function(resolve) {
        chrome.identity.launchWebAuthFlow(
            { url: authUrl, interactive: true },
            async function(callbackUrl) {
                if (chrome.runtime.lastError) {
                    var msg = (chrome.runtime.lastError.message || '').toLowerCase();
                    if (msg.indexOf('canceled') !== -1 || msg.indexOf('cancelled') !== -1) {
                        return resolve({ success: false, error: null });
                    }
                    if (msg.indexOf('authorization page') !== -1 || msg.indexOf('could not be loaded') !== -1) {
                        var fallbackUrl = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL
                            ? chrome.runtime.getURL('email-confirmed.html') : null;
                        if (fallbackUrl) {
                            try {
                                await chrome.tabs.create({ url: buildGoogleAuthUrl(fallbackUrl) });
                                return resolve({ success: true, openedTab: true });
                            } catch (e) {}
                        }
                    }
                    return resolve({ success: false, error: chrome.runtime.lastError.message || 'Google sign-in failed.' });
                }
                if (!callbackUrl) {
                    return resolve({ success: false, error: 'No response from sign-in.' });
                }
                var hash = callbackUrl.indexOf('#') !== -1 ? callbackUrl.split('#')[1] : '';
                var params = {};
                hash.split('&').forEach(function(pair) {
                    var idx = pair.indexOf('=');
                    if (idx !== -1) {
                        params[decodeURIComponent(pair.slice(0, idx))] = decodeURIComponent((pair.slice(idx + 1) || '').replace(/\+/g, ' '));
                    }
                });
                if (params.error) {
                    return resolve({ success: false, error: params.error_description || params.error || 'Sign-in failed.' });
                }
                var token = params.access_token;
                var refreshToken = params.refresh_token || null;
                var expiresIn = parseInt(params.expires_in, 10) || 3600;
                if (!token) {
                    return resolve({ success: false, error: params.error_description || 'No access token received.' });
                }
                try {
                    var userRes = await fetch(SUPABASE_URL + '/auth/v1/user', {
                        headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + token }
                    });
                    var userData = await userRes.json().catch(function() { return {}; });
                    if (!userRes.ok || !userData.id) {
                        return resolve({ success: false, error: userData.msg || userData.error_description || 'Failed to get user.' });
                    }
                    authToken = token;
                    currentUser = userData;
                    var expiresAt = Date.now() + (expiresIn * 1000);
                    await saveAuthState(authToken, currentUser, refreshToken, expiresAt);
                    return resolve({ success: true, user: currentUser });
                } catch (e) {
                    console.error('[SentryPulseAI Popup] Google OAuth error:', e);
                    return resolve({ success: false, error: e.message || 'Failed to complete sign-in.' });
                }
            }
        );
    });
}

async function signOut() {
    try {
        if (authToken) {
            await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
                method: 'POST',
                headers: {
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                }
            });
        }
    } catch (error) {
        console.error('[SentryPulseAI Popup] Logout error:', error);
    } finally {
        authToken = null;
        currentUser = null;
        await clearAuthState();
        chrome.storage.local.remove(POPUP_CACHE_KEY);
        currentStats = { pagesScanned: 0, incidentsToday: 0, isGamePage: true };
        updateDisplay();
        updateToxicMessagesDisplay({});
        updateAuthUI();
    }
}

async function saveAuthState(token, user, refreshToken = null, expiresAt = null) {
    return new Promise((resolve) => {
        chrome.storage.local.set({
            safeplayai_auth_token: token,
            safeplayai_user: user,
            safeplayai_refresh_token: refreshToken,
            safeplayai_session_expires: expiresAt || (Date.now() + (365 * 24 * 60 * 60 * 1000))
        }, resolve);
    });
}

async function loadAuthState() {
    return new Promise((resolve) => {
        chrome.storage.local.get([
            'safeplayai_auth_token', 
            'safeplayai_user', 
            'safeplayai_refresh_token',
            'safeplayai_session_expires'
        ], async (result) => {
            if (result.safeplayai_auth_token && result.safeplayai_user) {
                // Check if session is still valid (not expired)
                const expiresAt = result.safeplayai_session_expires || 0;
                const now = Date.now();
                
                if (expiresAt > now) {
                    // Session is still valid
                    authToken = result.safeplayai_auth_token;
                    currentUser = result.safeplayai_user;
                    
                    // Refresh token if it's close to expiring (refresh if less than 7 days left)
                    const daysUntilExpiry = (expiresAt - now) / (24 * 60 * 60 * 1000);
                    if (daysUntilExpiry < 7 && result.safeplayai_refresh_token) {
                        // Token is close to expiring, refresh it
                        await refreshAuthToken(result.safeplayai_refresh_token);
                    }
                } else {
                    // Session expired, try to refresh if we have a refresh token
                    if (result.safeplayai_refresh_token) {
                        const refreshed = await refreshAuthToken(result.safeplayai_refresh_token);
                        if (!refreshed) {
                            await clearAuthState();
                            currentUser = null;
                            authToken = null;
                        }
                    } else {
                        await clearAuthState();
                        currentUser = null;
                        authToken = null;
                    }
                }
            }
            resolve();
        });
    });
}

async function refreshAuthToken(refreshToken) {
    try {
        const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
            method: 'POST',
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                refresh_token: refreshToken
            })
        });

        const data = await response.json();
        
        if (response.ok && data.access_token) {
            authToken = data.access_token;
            const newRefreshToken = data.refresh_token || refreshToken;
            const expiresAt = Date.now() + (365 * 24 * 60 * 60 * 1000); // 1 year from now
            
            await saveAuthState(authToken, currentUser, newRefreshToken, expiresAt);
            console.log('[SentryPulseAI Popup] Token refreshed successfully');
            return true;
        }
        
        return false;
    } catch (error) {
        console.error('[SentryPulseAI Popup] Error refreshing token:', error);
        return false;
    }
}

async function clearAuthState() {
    return new Promise((resolve) => {
        chrome.storage.local.remove([
            'safeplayai_auth_token',
            'safeplayai_user',
            'safeplayai_refresh_token',
            'safeplayai_session_expires',
            'safeplayai_has_active_subscription'
        ], resolve);
    });
}

async function getSubscriptionStatus() {
    if (!currentUser || !authToken) return false;
    try {
        const res = await fetch(
            `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${currentUser.id}&select=status,current_period_end`,
            {
                headers: {
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                }
            }
        );
        if (!res.ok) return false;
        const rows = await res.json();
        if (!rows || rows.length === 0) return false;
        const sub = rows[0];
        if (sub.status !== 'active') return false;
        const end = sub.current_period_end ? new Date(sub.current_period_end).getTime() : 0;
        return end > Date.now();
    } catch (e) {
        console.error('[SentryPulseAI Popup] getSubscriptionStatus error:', e);
        return false;
    }
}

function persistSubscriptionToStorage(active) {
    chrome.storage.local.set({ safeplayai_has_active_subscription: !!active });
}

let subscriptionPlans = [];
let userPlan = null;
let isAdmin = false;
const POPUP_CACHE_KEY = 'safeplayai_popup_cache_v1';

function setAuthDetectionLoading(isLoading) {
    const authContainer = document.getElementById('auth-container');
    if (!authContainer) return;

    let loadingEl = document.getElementById('auth-detection-loading');
    if (isLoading) {
        if (!loadingEl) {
            loadingEl = document.createElement('div');
            loadingEl.id = 'auth-detection-loading';
            loadingEl.style.cssText = [
                'font-size: 11px',
                'opacity: 0.9',
                'padding: 10px 12px',
                'margin: 0 0 12px 0',
                'background: var(--card)',
                'border: 1px solid var(--border)',
                'border-radius: 10px'
            ].join(';');
            authContainer.insertBefore(loadingEl, authContainer.firstChild);
        }
        loadingEl.textContent = 'Detecting logged in user...';
        authContainer.style.opacity = '0.95';
    } else {
        if (loadingEl) loadingEl.remove();
        authContainer.style.opacity = '1';
    }
}

function loadPopupCache() {
    return new Promise((resolve) => {
        chrome.storage.local.get([POPUP_CACHE_KEY], (result) => {
            const cache = result && result[POPUP_CACHE_KEY] ? result[POPUP_CACHE_KEY] : null;
            resolve(cache);
        });
    });
}

function savePopupCache() {
    const cache = {
        hasActiveSubscription: !!hasActiveSubscription,
        subscriptionPlans: Array.isArray(subscriptionPlans) ? subscriptionPlans : [],
        userPlan: userPlan || null,
        isAdmin: !!isAdmin,
        currentStats: currentStats || null
    };
    chrome.storage.local.set({ [POPUP_CACHE_KEY]: cache });
}

function applyPopupCache(cache) {
    if (!cache || typeof cache !== 'object') return;
    if (typeof cache.hasActiveSubscription === 'boolean') {
        hasActiveSubscription = cache.hasActiveSubscription;
    }
    if (Array.isArray(cache.subscriptionPlans)) {
        subscriptionPlans = cache.subscriptionPlans;
    }
    if (cache.userPlan && typeof cache.userPlan === 'object') {
        userPlan = cache.userPlan;
    }
    if (typeof cache.isAdmin === 'boolean') {
        isAdmin = cache.isAdmin;
    }
    if (cache.currentStats && typeof cache.currentStats === 'object') {
        currentStats = cache.currentStats;
    }
}

async function fetchIsAdmin() {
    if (!currentUser || !authToken) return false;
    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/get-is-admin`, {
            headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${authToken}` }
        });
        if (!res.ok) return false;
        const data = await res.json().catch(() => ({}));
        isAdmin = !!data.is_admin;
        return isAdmin;
    } catch (e) {
        return false;
    }
}

async function fetchSubscriptionPlans() {
    try {
        const headers = { 'apikey': SUPABASE_ANON_KEY };
        if (authToken) headers['Authorization'] = 'Bearer ' + authToken;
        const res = await fetch(`${SUPABASE_URL}/functions/v1/get-subscription-plans`, { headers });
        const data = await res.json().catch(() => ({}));
        subscriptionPlans = (data.plans && Array.isArray(data.plans)) ? data.plans : [];
        return subscriptionPlans;
    } catch (e) {
        console.error('[SentryPulseAI Popup] fetchSubscriptionPlans error:', e);
        return [];
    }
}

async function fetchUserPlan() {
    if (!currentUser || !authToken) return null;
    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/get-user-plan`, {
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${authToken}`
            }
        });
        if (!res.ok) return null;
        const data = await res.json().catch(() => null);
        userPlan = data;
        return data;
    } catch (e) {
        console.error('[SentryPulseAI Popup] fetchUserPlan error:', e);
        return null;
    }
}

function formatPriceCents(cents) {
    if (cents == null || cents === undefined) return 'Free';
    return '$' + (cents / 100).toFixed(2);
}

async function createCheckoutSession(planKey) {
    const stored = await new Promise(function (resolve) {
        chrome.storage.local.get(['safeplayai_auth_token'], resolve);
    });
    const token = stored.safeplayai_auth_token || authToken;
    if (!token) throw new Error('Please log in again and try Subscribe.');
    let successUrl = (CONFIG.STRIPE_SUCCESS_URL || '').trim();
    let cancelUrl = (CONFIG.STRIPE_CANCEL_URL || '').trim();
    if (!successUrl || !cancelUrl || !successUrl.startsWith('https://') || !cancelUrl.startsWith('https://')) {
        throw new Error('Set STRIPE_SUCCESS_URL and STRIPE_CANCEL_URL in config.js to HTTPS URLs (e.g. your website).');
    }
    const extId = (chrome.runtime && chrome.runtime.id) ? encodeURIComponent(chrome.runtime.id) : '';
    if (extId) {
        successUrl += (successUrl.indexOf('?') >= 0 ? '&' : '?') + 'ext_id=' + extId;
        cancelUrl += (cancelUrl.indexOf('?') >= 0 ? '&' : '?') + 'ext_id=' + extId;
    }
    const res = await fetch(`${SUPABASE_URL}/functions/v1/stripe-create-checkout`, {
        method: 'POST',
        headers: {
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ plan_key: planKey || 'monthly', success_url: successUrl, cancel_url: cancelUrl })
    });
    const data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.detail || data.error || 'Checkout failed');
    if (!data.url) throw new Error('No checkout URL returned');
    return data.url;
}

function updateAuthUI() {
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    const forgotForm = document.getElementById('forgot-form');
    const userInfo = document.getElementById('user-info');
    const mainContent = document.getElementById('main-content');
    const stripeTestSection = document.getElementById('stripe-test-section');
    if (mainContent) mainContent.classList.add('active');
    const adminDashboardBtn = document.getElementById('admin-dashboard-button');
    if (adminDashboardBtn) adminDashboardBtn.style.display = (currentUser && authToken && isAdmin) ? 'block' : 'none';

    if (currentUser && authToken) {
        if (loginForm) loginForm.classList.remove('active');
        if (signupForm) signupForm.classList.remove('active');
        if (forgotForm) forgotForm.classList.remove('active');
        if (userInfo) userInfo.classList.add('active');
        document.getElementById('user-email').textContent = currentUser.email || 'User';
        if (stripeTestSection) stripeTestSection.style.display = 'block';
        updateStripeTestSection();
    } else {
        if (loginForm) loginForm.classList.add('active');
        if (signupForm) signupForm.classList.remove('active');
        if (forgotForm) forgotForm.classList.remove('active');
        if (userInfo) userInfo.classList.remove('active');
        if (stripeTestSection) stripeTestSection.style.display = 'none';
    }
}

async function refreshSubscriptionAndUI() {
    hasActiveSubscription = await getSubscriptionStatus();
    persistSubscriptionToStorage(hasActiveSubscription);
    await fetchUserPlan();
    await fetchSubscriptionPlans();
    await fetchIsAdmin();
    savePopupCache();
    updateAuthUI();
    updateStripeTestSection();
}

function updateStripeTestSection() {
    const statusEl = document.getElementById('stripe-status-text');
    const plansContainer = document.getElementById('plans-container');
    const monthlyBtn = document.getElementById('subscribe-monthly-btn');
    const yearlyBtn = document.getElementById('subscribe-yearly-btn');
    if (statusEl) {
        if (hasActiveSubscription && userPlan && (userPlan.plan_key === 'monthly' || userPlan.plan_key === 'yearly')) {
            statusEl.textContent = 'Plan: ' + (userPlan.plan_key === 'yearly' ? 'Yearly' : 'Monthly') + ' – Active';
        } else if (userPlan && userPlan.plan_key === 'basic' && userPlan.messages_used_this_month != null) {
            statusEl.textContent = 'Plan: Basic (' + userPlan.messages_used_this_month + '/' + userPlan.messages_per_month + ' messages this month)';
        } else if (hasActiveSubscription) {
            statusEl.textContent = 'Subscription: Active';
        } else {
            statusEl.textContent = '';
        }
    }
    if (plansContainer && subscriptionPlans.length) {
        const monthlyPlan = subscriptionPlans.find(function (p) { return p.plan_key === 'monthly'; });
        const yearlyPlan = subscriptionPlans.find(function (p) { return p.plan_key === 'yearly'; });
        if (monthlyBtn) {
            monthlyBtn.textContent = 'Monthly – ' + formatPriceCents(monthlyPlan && monthlyPlan.price_cents);
            monthlyBtn.style.display = hasActiveSubscription ? 'none' : 'block';
        }
        if (yearlyBtn) {
            yearlyBtn.textContent = 'Yearly – ' + formatPriceCents(yearlyPlan && yearlyPlan.price_cents);
            yearlyBtn.style.display = hasActiveSubscription ? 'none' : 'block';
        }
    }
}

// Attach event listeners to buttons
document.addEventListener('DOMContentLoaded', async function() {
    setAuthDetectionLoading(true);
    await ensureMonitoringInjectedIntoActiveTab();

    const cache = await loadPopupCache();
    applyPopupCache(cache);
    await loadAuthState();
    setAuthDetectionLoading(false);
    updateDisplay();
    updateAuthUI();
    updateStripeTestSection();
    savePopupCache();

    if (!currentUser || !authToken) {
        await ensureVisitorId();
    }
    requestStats();
    fetchUserStats().then(savePopupCache);
    fetchToxicMessagesByGame();
    (async function backgroundRefresh() {
        if (currentUser && authToken) {
            hasActiveSubscription = await getSubscriptionStatus();
            persistSubscriptionToStorage(hasActiveSubscription);
            await fetchSubscriptionPlans();
            await fetchUserPlan();
            await fetchIsAdmin();
            updateAuthUI();
            updateStripeTestSection();
            savePopupCache();
        }
    })();
    setInterval(function() {
        fetchUserStats().then(savePopupCache);
        fetchToxicMessagesByGame();
    }, 5000);
    window.addEventListener('focus', function() {
        fetchUserStats();
        fetchToxicMessagesByGame();
    });

    chrome.storage.local.get(['safeplayai_redirected_to_checkout'], function(result) {
        if (result.safeplayai_redirected_to_checkout) {
            chrome.storage.local.remove('safeplayai_redirected_to_checkout');
            const page = hasActiveSubscription ? 'stripe-success.html' : 'stripe-cancel.html';
            chrome.tabs.create({ url: chrome.runtime.getURL(page) });
        }
    });

    chrome.storage.local.get(['safeplayai_sensitivity_level'], function(r) {
        const level = typeof r.safeplayai_sensitivity_level === 'number' && r.safeplayai_sensitivity_level >= 1 && r.safeplayai_sensitivity_level <= 5
            ? r.safeplayai_sensitivity_level : 5;
        const el = document.getElementById('sensitivity-level-text');
        if (el) el.textContent = String(level);
    });
    const sensitivityLink = document.getElementById('sensitivity-dashboard-link');
    if (sensitivityLink) {
        sensitivityLink.addEventListener('click', function(e) { e.preventDefault(); openDashboard(); });
    }

    // Auth form handlers
    const loginBtn = document.getElementById('login-btn');
    const signupBtn = document.getElementById('signup-btn');
    const logoutBtn = document.getElementById('logout-btn');
    const showSignupBtn = document.getElementById('show-signup');
    const showLoginBtn = document.getElementById('show-login');
    
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    
    if (loginBtn) {
        loginBtn.addEventListener('click', async () => {
            const email = document.getElementById('login-email').value;
            const password = document.getElementById('login-password').value;
            const errorDiv = document.getElementById('login-error');
            const successDiv = document.getElementById('login-success');
            
            errorDiv.textContent = '';
            successDiv.textContent = '';
            
            if (!email || !password) {
                errorDiv.textContent = 'Please enter email and password';
                return;
            }
            
            loginBtn.disabled = true;
            loginBtn.textContent = 'Logging in...';
            
            const result = await signIn(email, password);
            
            if (result.success) {
                successDiv.textContent = 'Login successful!';
                await refreshSubscriptionAndUI();
                await fetchUserStats();
                fetchToxicMessagesByGame();
                setTimeout(() => {
                    errorDiv.textContent = '';
                    successDiv.textContent = '';
                }, 2000);
            } else {
                errorDiv.textContent = result.error || 'Login failed';
            }
            
            loginBtn.disabled = false;
            loginBtn.textContent = 'Login';
        });
    }

    const googleLoginBtn = document.getElementById('google-login-btn');
    if (googleLoginBtn) {
        googleLoginBtn.addEventListener('click', async () => {
            const errorDiv = document.getElementById('login-error');
            const successDiv = document.getElementById('login-success');
            errorDiv.textContent = '';
            successDiv.textContent = '';
            googleLoginBtn.disabled = true;
            googleLoginBtn.textContent = 'Opening Google...';
            const result = await signInWithGoogle();
            googleLoginBtn.disabled = false;
            googleLoginBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 18 18"><path fill="#4285F4" d="M16.51 8H8.98v3h4.3c-.18 1-.74 1.48-1.6 2.04v2.01h2.6a7.2 7.2 0 0 0 2.38-5.55c0-.57-.05-.66-.15-1.18z"/><path fill="#34A853" d="M8.98 17c2.16 0 3.97-.72 5.3-1.94l-2.6-2a4.4 4.4 0 0 1-2.7.9 4.5 4.5 0 0 1-4.2-3.1H1.83v2.07A7.5 7.5 0 0 0 8.98 17z"/><path fill="#FBBC05" d="M4.38 10.86a4.5 4.5 0 0 1 0-2.86V5.93H1.83a7.5 7.5 0 0 0 0 6.74l2.55-1.81z"/><path fill="#EA4335" d="M8.98 3.58c1.32 0 2.5.45 3.43 1.35l2.58-2.58C12.95.93 11.14 0 8.98 0A7.5 7.5 0 0 0 1.83 5.93l2.55 2.07a4.5 4.5 0 0 1 4.2-2.95z"/></svg> Sign in with Google';
            if (result.success) {
                if (result.openedTab) {
                    successDiv.textContent = 'Complete sign-in in the new tab, then reopen the extension.';
                } else {
                    successDiv.textContent = 'Signed in with Google.';
                    updateAuthUI();
                    await refreshSubscriptionAndUI();
                    await fetchUserStats();
                    fetchToxicMessagesByGame();
                }
                setTimeout(function() { successDiv.textContent = ''; }, 5000);
            } else if (result.error) {
                errorDiv.textContent = result.error;
            }
        });
    }
    
    if (signupBtn) {
        signupBtn.addEventListener('click', async () => {
            const email = document.getElementById('signup-email').value;
            const password = document.getElementById('signup-password').value;
            const errorDiv = document.getElementById('signup-error');
            const successDiv = document.getElementById('signup-success');
            
            errorDiv.textContent = '';
            successDiv.textContent = '';
            
            if (!email || !password) {
                errorDiv.textContent = 'Please enter email and password';
                return;
            }
            
            if (password.length < 6) {
                errorDiv.textContent = 'Password must be at least 6 characters';
                return;
            }
            
            signupBtn.disabled = true;
            signupBtn.textContent = 'Signing up...';
            
            const result = await signUp(email, password);
            
            if (result.success) {
                if (result.needsConfirmation) {
                    successDiv.textContent = 'Signup successful! Please check your email to verify your account. You can log in after confirming.';
                } else {
                    successDiv.textContent = 'Signup successful!';
                    await refreshSubscriptionAndUI();
                    await fetchUserStats();
                    fetchToxicMessagesByGame();
                }
                setTimeout(() => {
                    errorDiv.textContent = '';
                    successDiv.textContent = '';
                }, result.needsConfirmation ? 8000 : 2000);
            } else {
                errorDiv.textContent = result.error || 'Signup failed';
            }
            
            signupBtn.disabled = false;
            signupBtn.textContent = 'Sign Up';
        });
    }
    
    const subscribeErrorEl = document.getElementById('subscribe-error');
    const subscribeMonthlyBtn = document.getElementById('subscribe-monthly-btn');
    const subscribeYearlyBtn = document.getElementById('subscribe-yearly-btn');
    function handleSubscribe(planKey) {
        return async function () {
            subscribeErrorEl.textContent = '';
            const btn = planKey === 'yearly' ? subscribeYearlyBtn : subscribeMonthlyBtn;
            if (btn) { btn.disabled = true; btn.textContent = 'Opening...'; }
            try {
                chrome.storage.local.set({ safeplayai_redirected_to_checkout: true });
                const url = await createCheckoutSession(planKey);
                chrome.tabs.create({ url });
            } catch (e) {
                if (subscribeErrorEl) subscribeErrorEl.textContent = e.message || 'Failed to start checkout';
            }
            if (btn) { btn.disabled = false; updateStripeTestSection(); }
        };
    }
    if (subscribeMonthlyBtn) subscribeMonthlyBtn.addEventListener('click', handleSubscribe('monthly'));
    if (subscribeYearlyBtn) subscribeYearlyBtn.addEventListener('click', handleSubscribe('yearly'));
    
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            await signOut();
        });
    }
    
    const showForgotBtn = document.getElementById('show-forgot-password');
    const showLoginFromForgotBtn = document.getElementById('show-login-from-forgot');
    const forgotFormEl = document.getElementById('forgot-form');
    const forgotSubmitBtn = document.getElementById('forgot-submit-btn');
    
    if (showForgotBtn && forgotFormEl) {
        showForgotBtn.addEventListener('click', () => {
            loginForm.classList.remove('active');
            signupForm.classList.remove('active');
            forgotFormEl.classList.add('active');
        });
    }
    
    if (showLoginFromForgotBtn && forgotFormEl) {
        showLoginFromForgotBtn.addEventListener('click', () => {
            forgotFormEl.classList.remove('active');
            signupForm.classList.remove('active');
            loginForm.classList.add('active');
        });
    }
    
    if (forgotSubmitBtn) {
        forgotSubmitBtn.addEventListener('click', async () => {
            const email = document.getElementById('forgot-email').value.trim();
            const errorDiv = document.getElementById('forgot-error');
            const successDiv = document.getElementById('forgot-success');
            errorDiv.textContent = '';
            successDiv.textContent = '';
            if (!email) {
                errorDiv.textContent = 'Please enter your email';
                return;
            }
            forgotSubmitBtn.disabled = true;
            forgotSubmitBtn.textContent = 'Sending...';
            const result = await requestPasswordReset(email);
            forgotSubmitBtn.disabled = false;
            forgotSubmitBtn.textContent = 'Send reset link';
            if (result.success) {
                successDiv.textContent = 'Check your email for a link to reset your password.';
            } else {
                errorDiv.textContent = result.error || 'Failed to send reset email';
            }
        });
    }
    
    if (showSignupBtn) {
        showSignupBtn.addEventListener('click', () => {
            loginForm.classList.remove('active');
            if (forgotFormEl) forgotFormEl.classList.remove('active');
            signupForm.classList.add('active');
        });
    }
    
    if (showLoginBtn) {
        showLoginBtn.addEventListener('click', () => {
            signupForm.classList.remove('active');
            if (forgotFormEl) forgotFormEl.classList.remove('active');
            loginForm.classList.add('active');
        });
    }
    
    const dashboardButton = document.getElementById('dashboard-button');
    const adminDashboardButton = document.getElementById('admin-dashboard-button');
    const supportButton = document.getElementById('support-button');
    const settingsButton = document.getElementById('settings-button');
    
    if (dashboardButton) {
        dashboardButton.addEventListener('click', openDashboard);
    }
    if (adminDashboardButton) {
        adminDashboardButton.addEventListener('click', openAdminDashboard);
    }
    if (supportButton) {
        supportButton.addEventListener('click', openSupport);
    }
    if (settingsButton) {
        settingsButton.addEventListener('click', openSettings);
    }
}); 