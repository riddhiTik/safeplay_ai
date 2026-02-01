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

// Update popup display
function updateDisplay() {
    document.getElementById('incidents-count').textContent = currentStats.incidentsToday;
    document.getElementById('pages-count').textContent = currentStats.pagesScanned;
    
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    const statusDetail = document.getElementById('status-detail');
    
    // Always show active monitoring - we monitor all pages now
    statusIndicator.style.background = '#4CAF50';
    statusText.textContent = 'Active & Monitoring';
    statusDetail.textContent = 'Scanning for toxic content...';
}

// Listen for stats updates from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('[SafePlayAI Popup] Received message:', message);
    if (message.type === 'UPDATE_STATS') {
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

// Fetch toxic messages by game from Supabase
async function fetchToxicMessagesByGame() {
    try {
        // Fetch all messages - use actual column name game_name
        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/toxic_messages?select=game_name`,
            {
                headers: {
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('[SafePlayAI Popup] Failed to fetch toxic messages:', response.status, errorText);
            return;
        }
        
        const data = await response.json();
        const gameCounts = {};
        
        // Count by game (all messages, not just today)
        data.forEach(msg => {
            const game = msg.game_name || 'Unknown';
            gameCounts[game] = (gameCounts[game] || 0) + 1;
        });
        
        updateToxicMessagesDisplay(gameCounts);
    } catch (error) {
        console.error('[SafePlayAI Popup] Error fetching toxic messages:', error);
    }
}

function updateToxicMessagesDisplay(gameCounts) {
    const section = document.getElementById('toxic-messages-section');
    const gamesList = document.getElementById('games-list');
    
    if (!section || !gamesList) return;
    
    const games = Object.keys(gameCounts);
    if (games.length === 0) {
        section.style.display = 'none';
        return;
    }
    
    section.style.display = 'block';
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

// Initialize display and request stats immediately
updateDisplay();
requestStats();
fetchToxicMessagesByGame();

// Request stats every second to keep popup updated
setInterval(requestStats, 1000);
// Refresh toxic messages every 5 seconds
setInterval(fetchToxicMessagesByGame, 5000);

// Also request stats when popup gains focus
window.addEventListener('focus', requestStats);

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

        if (data.user) {
            authToken = data.access_token || data.session?.access_token;
            const refreshToken = data.refresh_token || data.session?.refresh_token;
            currentUser = data.user;
            
            // Calculate expiration date (1 year from now)
            const expiresAt = Date.now() + (365 * 24 * 60 * 60 * 1000); // 1 year in milliseconds
            
            await saveAuthState(authToken, currentUser, refreshToken, expiresAt);
            return { success: true, user: currentUser };
        }
        
        throw new Error('Signup successful but no user data returned');
    } catch (error) {
        console.error('[SafePlayAI Popup] Signup error:', error);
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
            throw new Error(data.error_description || data.message || 'Login failed');
        }

        if (data.user) {
            authToken = data.access_token;
            const refreshToken = data.refresh_token || data.session?.refresh_token;
            currentUser = data.user;
            
            // Calculate expiration date (1 year from now)
            const expiresAt = Date.now() + (365 * 24 * 60 * 60 * 1000); // 1 year in milliseconds
            
            await saveAuthState(authToken, currentUser, refreshToken, expiresAt);
            return { success: true, user: currentUser };
        }
        
        throw new Error('Login successful but no user data returned');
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
    const userInfo = document.getElementById('user-info');
    const mainContent = document.getElementById('main-content');
    const stripeTestSection = document.getElementById('stripe-test-section');
    
    if (currentUser && authToken) {
        loginForm.classList.remove('active');
        signupForm.classList.remove('active');
        userInfo.classList.add('active');
        mainContent.classList.add('active');
        document.getElementById('user-email').textContent = currentUser.email || 'User';
        if (stripeTestSection) stripeTestSection.style.display = 'block';
        updateStripeTestSection();
    } else {
        if (loginForm) loginForm.classList.add('active');
        if (signupForm) signupForm.classList.remove('active');
        if (userInfo) userInfo.classList.remove('active');
        if (mainContent) mainContent.classList.remove('active');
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
                successDiv.textContent = 'Signup successful!';
                await refreshSubscriptionAndUI();
                setTimeout(() => {
                    errorDiv.textContent = '';
                    successDiv.textContent = '';
                }, 2000);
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
    
    if (showSignupBtn) {
        showSignupBtn.addEventListener('click', () => {
            loginForm.classList.remove('active');
            signupForm.classList.add('active');
        });
    }
    
    if (showLoginBtn) {
        showLoginBtn.addEventListener('click', () => {
            signupForm.classList.remove('active');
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