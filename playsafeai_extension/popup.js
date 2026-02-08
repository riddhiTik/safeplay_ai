// SafePlayAI Popup JavaScript
console.log('[SafePlayAI Popup] Script loaded');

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
                console.error('[SafePlayAI Popup] FingerprintJS error:', e);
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
                    console.log('[SafePlayAI Popup] Got stats from content script:', currentStats);
                } else {
                    console.log('[SafePlayAI Popup] No response from content script, trying background');
                    // Fallback to background script
                    chrome.runtime.sendMessage({type: 'GET_STATS'}, function(bgResponse) {
                        if (bgResponse && bgResponse.data) {
                            currentStats = bgResponse.data;
                            updateDisplay();
                            console.log('[SafePlayAI Popup] Got stats from background:', currentStats);
                        }
                    });
                }
            });
        }
    });
}

function openDashboard() {
    // Open the local dashboard HTML file
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
}

function openSettings() {
    chrome.tabs.create({ url: 'https://riddhiTik.github.io/safeplayai-privacy/' });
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
            console.error('[SafePlayAI Popup] Error fetching user stats:', error);
            currentStats = { pagesScanned: 0, incidentsToday: 0, isGamePage: true };
            updateDisplay();
        }
        return;
    }
    const visitorId = await ensureVisitorId();
    if (!visitorId) {
        currentStats = { pagesScanned: 0, incidentsToday: 0, isGamePage: true };
        updateDisplay();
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
        console.error('[SafePlayAI Popup] Error fetching anonymous stats:', error);
        currentStats = { pagesScanned: 0, incidentsToday: 0, isGamePage: true };
        updateDisplay();
    }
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
        console.error('[SafePlayAI Popup] Signup error:', error);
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
        console.error('[SafePlayAI Popup] Password reset error:', error);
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
        console.error('[SafePlayAI Popup] Login error:', error);
        return { success: false, error: error.message };
    }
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
        console.error('[SafePlayAI Popup] Logout error:', error);
    } finally {
        authToken = null;
        currentUser = null;
        await clearAuthState();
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
                            // Refresh failed, clear auth state
                            await clearAuthState();
                        }
                    } else {
                        // No refresh token, clear auth state
                        await clearAuthState();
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
            console.log('[SafePlayAI Popup] Token refreshed successfully');
            return true;
        }
        
        return false;
    } catch (error) {
        console.error('[SafePlayAI Popup] Error refreshing token:', error);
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
        console.error('[SafePlayAI Popup] getSubscriptionStatus error:', e);
        return false;
    }
}

function persistSubscriptionToStorage(active) {
    chrome.storage.local.set({ safeplayai_has_active_subscription: !!active });
}

async function createCheckoutSession() {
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
        body: JSON.stringify({ success_url: successUrl, cancel_url: cancelUrl })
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
    updateAuthUI();
    updateStripeTestSection();
}

function updateStripeTestSection() {
    const el = document.getElementById('stripe-status-text');
    if (el) el.textContent = hasActiveSubscription ? 'Subscription: Active (test)' : '';
}

// Attach event listeners to buttons
document.addEventListener('DOMContentLoaded', async function() {
    await loadAuthState();
    hasActiveSubscription = await getSubscriptionStatus();
    persistSubscriptionToStorage(hasActiveSubscription);
    updateAuthUI();

    if (!currentUser || !authToken) {
        await ensureVisitorId();
    }
    await fetchUserStats();
    fetchToxicMessagesByGame();
    setInterval(function() {
        fetchUserStats();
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
    
    const subscribeBtn = document.getElementById('subscribe-btn');
    const subscribeErrorEl = document.getElementById('subscribe-error');
    if (subscribeBtn) {
        subscribeBtn.addEventListener('click', async () => {
            subscribeErrorEl.textContent = '';
            subscribeBtn.disabled = true;
            subscribeBtn.textContent = 'Opening...';
            try {
                chrome.storage.local.set({ safeplayai_redirected_to_checkout: true });
                const url = await createCheckoutSession();
                chrome.tabs.create({ url });
            } catch (e) {
                subscribeErrorEl.textContent = e.message || 'Failed to start checkout';
            }
            subscribeBtn.disabled = false;
            subscribeBtn.textContent = 'Subscribe (Test)';
        });
    }
    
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
    const settingsButton = document.getElementById('settings-button');
    
    if (dashboardButton) {
        dashboardButton.addEventListener('click', openDashboard);
    }
    
    if (settingsButton) {
        settingsButton.addEventListener('click', openSettings);
    }
}); 