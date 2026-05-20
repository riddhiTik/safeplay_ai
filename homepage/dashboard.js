// SentryPulse AI Dashboard JavaScript
const SUPABASE_URL = CONFIG.SUPABASE_URL;
const SUPABASE_ANON_KEY = CONFIG.SUPABASE_ANON_KEY;

const CATEGORY_LABELS = ['Sexual content', 'Suicidal', 'Drugs', 'Watch for Predator', 'Porn', 'Violence', 'Hate speech', 'Other', 'Uncategorized'];

// Same patterns as background.js – messages that trigger real-time email alerts (self-harm, grooming, severe threats)
const HIGHLY_TOXIC_PATTERNS = [
    'kill yourself', 'kill urself', 'kys', 'kill myself', 'kms', 'want to kms', 'end yourself', 'go die', 'go kill yourself',
    'where do you live', "what's your address", 'whats your address',
    'can we meet', 'send me your', 'give me your number',
    'what city', 'which school', 'how old are you'
];

function isHighlyToxicMessage(msg) {
    const text = ((msg.message_text || msg.full_message || '') + ' ' + (msg.detected_word || '')).toLowerCase();
    return HIGHLY_TOXIC_PATTERNS.some(function (pattern) {
        return text.includes(pattern.toLowerCase());
    });
}

const SENSITIVITY_LEVEL_CATEGORIES = {
  1: ['Watch for Predator'],
  2: ['Suicidal', 'Watch for Predator'],
  3: ['Suicidal', 'Drugs', 'Watch for Predator', 'Violence'],
  4: ['Suicidal', 'Drugs', 'Watch for Predator', 'Violence', 'Hate speech', 'Other'],
  5: ['Sexual content', 'Suicidal', 'Drugs', 'Watch for Predator', 'Porn', 'Violence', 'Hate speech', 'Other']
};

let currentUser = null;
let authToken = null;
let lastMessages = [];
let userPlan = null;
let isAdmin = false;

function getFingerprintScriptUrl() {
    if (window.__SAFEPLAY_WEB__) return null;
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
    if (window.__SAFEPLAY_WEB__ && window.SafePlaySite && typeof SafePlaySite.ensureVisitorId === 'function') {
        return SafePlaySite.ensureVisitorId();
    }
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
                console.error('[Dashboard] FingerprintJS error:', e);
                resolve(null);
            }
        });
    });
}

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
        console.error('[Dashboard] Signup error:', error);
        return { success: false, error: error.message };
    }
}

async function requestPasswordReset(email) {
    try {
        const redirectTo = window.__SAFEPLAY_WEB__ && window.SafePlaySite
            ? SafePlaySite.resetPasswordUrl()
            : chrome.runtime.getURL('reset-password.html');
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
        console.error('[Dashboard] Password reset error:', error);
        return { success: false, error: error.message };
    }
}

function getGoogleOAuthRedirectUrl() {
    if (window.__SAFEPLAY_WEB__ && window.SafePlaySite) {
        return SafePlaySite.authCallbackUrl();
    }
    if (typeof chrome !== 'undefined' && chrome.identity && chrome.identity.getRedirectURL) {
        return chrome.identity.getRedirectURL();
    }
    return null;
}

function buildGoogleAuthUrl(redirectTo) {
    // Use implicit token flow for Chrome extension OAuth callbacks.
    // The dashboard parser expects access_token/refresh_token in the URL hash.
    return SUPABASE_URL + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(redirectTo) + '&apikey=' + encodeURIComponent(SUPABASE_ANON_KEY);
}

async function signInWithGoogle() {
    var redirectUrl = getGoogleOAuthRedirectUrl();
    if (!redirectUrl) {
        return { success: false, error: 'OAuth is not available in this context.' };
    }
    var authUrl = buildGoogleAuthUrl(redirectUrl);
    if (window.__SAFEPLAY_WEB__) {
        window.location.href = authUrl;
        return { success: false, pending: true };
    }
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
                    console.error('[Dashboard] Google OAuth error:', e);
                    return resolve({ success: false, error: e.message || 'Failed to complete sign-in.' });
                }
            }
        );
    });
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
        console.error('[Dashboard] Login error:', error);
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
        console.error('[Dashboard] Logout error:', error);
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
                    
                    console.log('[Dashboard] Loaded auth state:', { 
                        hasToken: !!authToken, 
                        userEmail: currentUser?.email,
                        expiresIn: Math.round((expiresAt - now) / (24 * 60 * 60 * 1000)) + ' days'
                    });
                    
                    // Refresh token if it's close to expiring (refresh if less than 7 days left)
                    const daysUntilExpiry = (expiresAt - now) / (24 * 60 * 60 * 1000);
                    if (daysUntilExpiry < 7 && result.safeplayai_refresh_token) {
                        // Token is close to expiring, refresh it
                        await refreshAuthToken(result.safeplayai_refresh_token);
                    }
                } else {
                    // Session expired, try to refresh if we have a refresh token
                    console.log('[Dashboard] Session expired, attempting refresh...');
                    if (result.safeplayai_refresh_token) {
                        const refreshed = await refreshAuthToken(result.safeplayai_refresh_token);
                        if (!refreshed) {
                            // Refresh failed, clear auth state
                            console.log('[Dashboard] Token refresh failed, clearing auth state');
                            await clearAuthState();
                        }
                    } else {
                        // No refresh token, clear auth state
                        console.log('[Dashboard] No refresh token, clearing auth state');
                        await clearAuthState();
                    }
                }
            } else {
                console.log('[Dashboard] No auth state found');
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
            console.log('[Dashboard] Token refreshed successfully');
            return true;
        }
        
        return false;
    } catch (error) {
        console.error('[Dashboard] Error refreshing token:', error);
        return false;
    }
}

async function clearAuthState() {
    return new Promise((resolve) => {
        chrome.storage.local.remove([
            'safeplayai_auth_token', 
            'safeplayai_user',
            'safeplayai_refresh_token',
            'safeplayai_session_expires'
        ], resolve);
    });
}

async function fetchUserPlan() {
    if (!currentUser || !authToken) return null;
    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/get-user-plan`, {
            headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${authToken}` }
        });
        if (!res.ok) return null;
        const data = await res.json().catch(() => null);
        userPlan = data;
        return data;
    } catch (e) {
        console.error('[Dashboard] fetchUserPlan error:', e);
        return null;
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
        console.error('[Dashboard] fetchIsAdmin error:', e);
        return false;
    }
}

function updatePlanBannerAndFeatures() {
    const banner = document.getElementById('plan-banner');
    const sensitivitySection = document.querySelector('.sensitivity-section');
    if (userPlan && userPlan.plan_key === 'basic' && banner) {
        const used = userPlan.messages_used_this_month != null ? userPlan.messages_used_this_month : 0;
        const limit = userPlan.messages_per_month || 10;
        banner.textContent = 'You\'re on Basic: ' + used + '/' + limit + ' messages this month. Upgrade for unlimited messages, full dashboard, toxicity control, and email reports.';
        banner.style.display = 'block';
    } else if (banner) {
        banner.style.display = 'none';
    }
    if (sensitivitySection && userPlan && !userPlan.control_toxicity) {
        sensitivitySection.style.opacity = '0.7';
        const label = sensitivitySection.querySelector('label');
        if (label) label.textContent = 'Capture sensitivity (upgrade to control)';
        const sel = document.getElementById('sensitivity-level-select');
        if (sel) sel.disabled = true;
    } else if (sensitivitySection) {
        sensitivitySection.style.opacity = '1';
        const sel = document.getElementById('sensitivity-level-select');
        if (sel) sel.disabled = false;
    }
}

function updateAuthUI() {
    const authContainer = document.getElementById('auth-container');
    const dashboardContent = document.getElementById('dashboard-content');
    const userEmailEl = document.getElementById('user-email');
    const logoutBtn = document.getElementById('logout-btn');

    if (currentUser && authToken) {
        dashboardContent.classList.add('active');
    } else {
        dashboardContent.classList.remove('active');
    }
    if (currentUser && authToken) {
        fetchUserPlan().then(function () {
            updatePlanBannerAndFeatures();
            loadDashboard();
        });
        fetchIsAdmin().then(function () {
            const adminLink = document.getElementById('admin-dashboard-link');
            if (adminLink) {
                adminLink.style.display = isAdmin ? 'inline-block' : 'none';
                if (window.__SAFEPLAY_WEB__) {
                    adminLink.style.display = 'none';
                } else {
                    adminLink.href = chrome.runtime.getURL('admin-dashboard.html');
                    adminLink.target = '_blank';
                }
            }
        });
    } else if (!window.__SAFEPLAY_WEB__) {
        loadDashboard();
    }

    if (currentUser && authToken) {
        authContainer.style.display = 'none';
        if (userEmailEl) userEmailEl.textContent = currentUser.email || 'User';
        if (logoutBtn) {
            logoutBtn.style.display = '';
            logoutBtn.textContent = 'Logout';
            logoutBtn.onclick = () => signOut();
        }
    } else {
        authContainer.style.display = 'block';
        if (userEmailEl) userEmailEl.textContent = '';
        if (logoutBtn) logoutBtn.style.display = 'none';
    }
}

async function loadDashboard() {
    if (currentUser && authToken) {
        try {
            const userId = currentUser.id;
            const userResponse = await fetch(
                `${SUPABASE_URL}/rest/v1/toxic_messages?user_id=eq.${userId}&order=created_at.desc`,
                {
                    headers: {
                        'apikey': SUPABASE_ANON_KEY,
                        'Authorization': `Bearer ${authToken}`,
                        'Content-Type': 'application/json'
                    }
                }
            );
            let messages = [];
            if (userResponse.ok) {
                const userRows = await userResponse.json().catch(() => []);
                messages = Array.isArray(userRows) ? userRows : [];
            }
            const visitorId = await ensureVisitorId();
            if (visitorId) {
                const edgeRes = await fetch(`${SUPABASE_URL}/functions/v1/anonymous-get-toxic-messages`, {
                    method: 'POST',
                    headers: { 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY, 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ visitor_id: visitorId })
                });
                if (edgeRes.ok) {
                    const edgeJson = await edgeRes.json().catch(() => ({}));
                    const visitorRows = (edgeJson.data && Array.isArray(edgeJson.data)) ? edgeJson.data : [];
                    const seen = new Set(messages.map(function(m) { return m.id; }));
                    visitorRows.forEach(function(r) {
                        if (!seen.has(r.id)) { seen.add(r.id); messages.push(r); }
                    });
                    messages.sort(function(a, b) {
                        return new Date(b.created_at || 0) - new Date(a.created_at || 0);
                    });
                }
            }
            lastMessages = messages;
            return processMessages(lastMessages);
        } catch (error) {
            console.error('Error loading dashboard:', error);
            document.getElementById('games-grid').innerHTML = '<div class="empty-state">Error loading data. Please try again.</div>';
            document.getElementById('messages-list').innerHTML = '<div class="empty-state">Error loading data. Please try again.</div>';
        }
        return;
    }
    const visitorId = await ensureVisitorId();
    if (!visitorId) {
        document.getElementById('games-grid').innerHTML = '<div class="empty-state">No toxic messages detected yet</div>';
        document.getElementById('messages-list').innerHTML = '<div class="empty-state">No toxic messages detected yet</div>';
        return;
    }
    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/anonymous-get-toxic-messages`, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY, 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ visitor_id: visitorId })
        });
        const json = await res.json().catch(() => ({}));
        const messages = (json.data && Array.isArray(json.data)) ? json.data : [];
        lastMessages = messages;
        processMessages(lastMessages);
    } catch (error) {
        console.error('Error loading anonymous dashboard:', error);
        document.getElementById('games-grid').innerHTML = '<div class="empty-state">Error loading data. Please try again.</div>';
        document.getElementById('messages-list').innerHTML = '<div class="empty-state">Error loading data. Please try again.</div>';
    }
}

function processMessages(messages) {
    const gameCounts = {};
    const categoryCounts = {};
    messages.forEach(msg => {
        const game = msg.game_name || 'Unknown';
        gameCounts[game] = (gameCounts[game] || 0) + 1;
        const cat = (msg.detected_category || '').trim() || 'Uncategorized';
        categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });
    
    document.getElementById('total-incidents').textContent = messages.length;
    document.getElementById('games-count').textContent = Object.keys(gameCounts).length;
    
    const gamesGrid = document.getElementById('games-grid');
    gamesGrid.innerHTML = '';
    
    if (Object.keys(gameCounts).length === 0) {
        gamesGrid.innerHTML = '<div class="empty-state">No toxic messages detected yet</div>';
    } else {
        Object.entries(gameCounts)
            .sort((a, b) => b[1] - a[1])
            .forEach(([game, count]) => {
                const card = document.createElement('div');
                card.className = 'game-card';
                card.innerHTML = `
                    <div class="game-name">${escapeHtml(game)}</div>
                    <div class="game-count">${count}</div>
                `;
                gamesGrid.appendChild(card);
            });
    }
    
    const categoryGrid = document.getElementById('category-grid');
    if (categoryGrid) {
        categoryGrid.innerHTML = '';
        const cats = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1]);
        if (cats.length === 0) {
            categoryGrid.innerHTML = '<div class="empty-state">No categories yet</div>';
        } else {
            cats.forEach(([cat, count]) => {
                const card = document.createElement('div');
                card.className = 'game-card';
                card.innerHTML = `
                    <div class="game-name">${escapeHtml(cat)}</div>
                    <div class="game-count">${count}</div>
                `;
                categoryGrid.appendChild(card);
            });
        }
    }
    
    const filterSelect = document.getElementById('category-filter-select');
    if (filterSelect) {
        const currentVal = filterSelect.value;
        filterSelect.innerHTML = '<option value="">All categories</option>';
        Object.keys(categoryCounts).sort().forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = cat + ' (' + categoryCounts[cat] + ')';
            if (cat === currentVal) opt.selected = true;
            filterSelect.appendChild(opt);
        });
    }
    
    const selectedCategory = (filterSelect && filterSelect.value) || '';
    const filtered = selectedCategory
        ? messages.filter(msg => ((msg.detected_category || '').trim() || 'Uncategorized') === selectedCategory)
        : messages;
    renderMessagesTable(filtered.slice(0, 100));

    const highlyToxic = messages.filter(isHighlyToxicMessage);
    renderHighlyToxicSection(highlyToxic);
}

function renderHighlyToxicSection(tableMessages) {
    const container = document.getElementById('highly-toxic-list');
    if (!container) return;
    container.innerHTML = '';

    if (tableMessages.length === 0) {
        container.innerHTML = '<div class="empty-state">No high-priority alerts in this period.</div>';
        return;
    }

    const table = document.createElement('table');
    table.className = 'messages-table';
    const showSendMail = userPlan && userPlan.email_report;
    const thead = document.createElement('thead');
    thead.innerHTML = `
        <tr>
            <th>Time</th>
            <th>Game</th>
            <th>Message</th>
            <th>Username</th>
            <th>Detected Word</th>
            <th>Category</th>
            <th>Source URL</th>
            ${showSendMail ? '<th>Send mail</th>' : ''}
        </tr>
    `;
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    tableMessages.forEach(function (msg) {
        const date = new Date(msg.created_at);
        const timeStr = date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const messageText = escapeHtml(msg.message_text || msg.full_message || 'No content');
        const truncatedMessage = messageText.length > 100 ? messageText.substring(0, 100) + '...' : messageText;
        const url = msg.url || msg.source_url || '#';
        const urlDisplay = url.length > 40 ? url.substring(0, 40) + '...' : url;
        const msgId = msg.id || '';
        const sendMailCell = showSendMail
            ? '<td class="table-send-mail"><button type="button" class="send-mail-btn" data-message-id="' + escapeHtml(msgId) + '" title="Send this message as email to your account">Send mail</button></td>'
            : '';
        const row = document.createElement('tr');
        row.innerHTML = `
            <td class="table-time">${timeStr}</td>
            <td class="table-game">${escapeHtml(msg.game_name || 'Unknown')}</td>
            <td class="table-message" title="${messageText}">${truncatedMessage}</td>
            <td class="table-username">${escapeHtml(msg.username || 'Unknown')}</td>
            <td><span class="badge table-detected">${escapeHtml((msg.detected_word || msg.message_text || msg.full_message || '').trim() || 'N/A')}</span></td>
            <td><span class="badge category-badge ${getCategoryBadgeClass(msg.detected_category)}">${escapeHtml((msg.detected_category || '').trim() || 'Uncategorized')}</span></td>
            <td class="table-url"><a href="${escapeHtml(url)}" target="_blank" title="${escapeHtml(url)}">${escapeHtml(urlDisplay)}</a></td>
            ${sendMailCell}
        `;
        tbody.appendChild(row);
    });

    tbody.querySelectorAll('.send-mail-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
            const id = this.getAttribute('data-message-id');
            if (id) sendMailForMessage(id, this);
        });
    });
    table.appendChild(tbody);
    container.appendChild(table);
}

function getCategoryBadgeClass(cat) {
    const c = (cat || '').trim() || 'Uncategorized';
    const map = {
        'Sexual content': 'cat-sexual',
        'Suicidal': 'cat-suicidal',
        'Drugs': 'cat-drugs',
        'Watch for Predator': 'cat-predator',
        'Porn': 'cat-porn',
        'Violence': 'cat-violence',
        'Hate speech': 'cat-hate',
        'Other': 'cat-other',
        'Uncategorized': 'cat-uncategorized'
    };
    return map[c] || 'cat-uncategorized';
}

function renderMessagesTable(tableMessages) {
    const messagesList = document.getElementById('messages-list');
    if (!messagesList) return;
    messagesList.innerHTML = '';
    
    if (tableMessages.length === 0) {
        messagesList.innerHTML = '<div class="empty-state">No toxic messages in this filter</div>';
    } else {
        const table = document.createElement('table');
        table.className = 'messages-table';
        
        const thead = document.createElement('thead');
        const showSendMail = userPlan && userPlan.email_report;
        thead.innerHTML = `
            <tr>
                <th>Time</th>
                <th>Game</th>
                <th>Message</th>
                <th>Username</th>
                <th>Detected Word</th>
                <th>Category</th>
                <th>Source URL</th>
                ${showSendMail ? '<th>Send mail</th>' : ''}
            </tr>
        `;
        table.appendChild(thead);
        
        const tbody = document.createElement('tbody');
        tableMessages.forEach(msg => {
            const date = new Date(msg.created_at);
            const timeStr = date.toLocaleString('en-US', { 
                month: 'short', 
                day: 'numeric', 
                hour: '2-digit', 
                minute: '2-digit' 
            });
            
            const messageText = escapeHtml(msg.message_text || msg.full_message || 'No content');
            const truncatedMessage = messageText.length > 100 ? messageText.substring(0, 100) + '...' : messageText;
            const url = msg.url || msg.source_url || '#';
            const urlDisplay = url.length > 40 ? url.substring(0, 40) + '...' : url;
            const msgId = msg.id || '';
            
            const row = document.createElement('tr');
            const sendMailCell = showSendMail
                ? '<td class="table-send-mail"><button type="button" class="send-mail-btn" data-message-id="' + escapeHtml(msgId) + '" title="Send this message as email to your account">Send mail</button></td>'
                : '';
            row.innerHTML = `
                <td class="table-time">${timeStr}</td>
                <td class="table-game">${escapeHtml(msg.game_name || 'Unknown')}</td>
                <td class="table-message" title="${messageText}">${truncatedMessage}</td>
                <td class="table-username">${escapeHtml(msg.username || 'Unknown')}</td>
                <td><span class="badge table-detected">${escapeHtml((msg.detected_word || msg.message_text || msg.full_message || '').trim() || 'N/A')}</span></td>
                <td><span class="badge category-badge ${getCategoryBadgeClass(msg.detected_category)}">${escapeHtml((msg.detected_category || '').trim() || 'Uncategorized')}</span></td>
                <td class="table-url"><a href="${escapeHtml(url)}" target="_blank" title="${escapeHtml(url)}">${escapeHtml(urlDisplay)}</a></td>
                ${sendMailCell}
            `;
            tbody.appendChild(row);
        });
        
        tbody.querySelectorAll('.send-mail-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const id = this.getAttribute('data-message-id');
                if (id) sendMailForMessage(id, this);
            });
        });
        
        table.appendChild(tbody);
        messagesList.appendChild(table);
    }
}

async function sendMailForMessage(messageId, buttonEl) {
    if (!authToken || !currentUser) return;
    const btn = buttonEl;
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Sending...';
    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/send-message-alert`, {
            method: 'POST',
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ message_id: messageId })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
            btn.textContent = 'Sent';
            btn.classList.add('send-mail-sent');
        } else {
            btn.textContent = data.error || 'Failed';
            btn.classList.add('send-mail-error');
            setTimeout(() => { btn.textContent = origText; btn.disabled = false; btn.classList.remove('send-mail-error'); }, 3000);
            return;
        }
    } catch (e) {
        btn.textContent = 'Error';
        btn.classList.add('send-mail-error');
        setTimeout(() => { btn.textContent = origText; btn.disabled = false; btn.classList.remove('send-mail-error'); }, 3000);
        return;
    }
    setTimeout(() => { btn.textContent = origText; btn.disabled = false; btn.classList.remove('send-mail-sent'); }, 3000);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Listen for storage changes (when user logs in from popup or another tab)
if (chrome.storage && chrome.storage.onChanged && typeof chrome.storage.onChanged.addListener === 'function') {
    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'local' && (changes.safeplayai_auth_token || changes.safeplayai_user)) {
            console.log('[Dashboard] Auth state changed, reloading...');
            loadAuthState().then(() => {
                updateAuthUI();
            });
        }
    });
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', async function() {
    if (window.__SAFEPLAY_WEB__ && window.SafePlaySite && window.location.hash.indexOf('access_token') !== -1) {
        var oauthParams = SafePlaySite.parseOAuthParams(window.location.hash);
        await SafePlaySite.saveSessionFromParams(oauthParams);
        history.replaceState(null, '', window.location.pathname);
    }

    // Load auth state with retry in case of timing issues
    await loadAuthState();
    
    // If no auth state found, try once more after a short delay
    if (!authToken || !currentUser) {
        console.log('[Dashboard] Retrying auth state load...');
        await new Promise(resolve => setTimeout(resolve, 200));
        await loadAuthState();
    }
    
    updateAuthUI();
    
    const categoryFilterSelect = document.getElementById('category-filter-select');
    if (categoryFilterSelect) {
        categoryFilterSelect.addEventListener('change', function() {
            const selected = (this.value || '').trim();
            const filtered = selected
                ? lastMessages.filter(msg => ((msg.detected_category || '').trim() || 'Uncategorized') === selected)
                : lastMessages;
            renderMessagesTable(filtered.slice(0, 100));
        });
    }

    function updateSensitivityDetail(level) {
        const el = document.getElementById('sensitivity-detail');
        if (!el) return;
        const cats = SENSITIVITY_LEVEL_CATEGORIES[level];
        el.textContent = cats ? 'Capturing: ' + cats.join(', ') : '';
    }
    const googleRedirectNote = document.getElementById('google-redirect-note');
    if (googleRedirectNote) {
        if (window.__SAFEPLAY_WEB__ && window.SafePlaySite) {
            googleRedirectNote.textContent = 'You will be redirected to Google, then back to ' + SafePlaySite.authCallbackUrl();
        } else if (chrome.identity && chrome.identity.getRedirectURL) {
            googleRedirectNote.textContent = 'Supabase Auth > URL Configuration > Redirect URLs: add ' + chrome.identity.getRedirectURL() + ' and (optional fallback) chrome-extension://' + (chrome.runtime && chrome.runtime.id || '') + '/email-confirmed.html';
        }
    }
    const googleSiteUrlNote = document.getElementById('google-site-url-note');
    if (googleSiteUrlNote && typeof SUPABASE_URL === 'string' && SUPABASE_URL) {
        var oauthCallback = SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/callback';
        googleSiteUrlNote.textContent = 'Supabase Site URL: https://www.sentrypulseai.com — Redirect URL in Supabase must include: ' + (window.SafePlaySite ? SafePlaySite.authCallbackUrl() : oauthCallback);
    }
    const sensitivitySelect = document.getElementById('sensitivity-level-select');
    if (sensitivitySelect) {
        chrome.storage.local.get(['safeplayai_sensitivity_level'], function(r) {
            const level = typeof r.safeplayai_sensitivity_level === 'number' && r.safeplayai_sensitivity_level >= 1 && r.safeplayai_sensitivity_level <= 5
                ? r.safeplayai_sensitivity_level : 5;
            sensitivitySelect.value = String(level);
            updateSensitivityDetail(level);
        });
        sensitivitySelect.addEventListener('change', function() {
            const level = parseInt(this.value, 10);
            if (level >= 1 && level <= 5) {
                chrome.storage.local.set({ safeplayai_sensitivity_level: level });
                updateSensitivityDetail(level);
            }
        });
    }
    
    // Auth form handlers
    const loginBtn = document.getElementById('login-btn');
    const signupBtn = document.getElementById('signup-btn');
    const logoutBtn = document.getElementById('logout-btn');
    const showSignupBtn = document.getElementById('show-signup');
    const showLoginBtn = document.getElementById('show-login');
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    const forgotFormEl = document.getElementById('forgot-form');
    const showForgotBtn = document.getElementById('show-forgot-password');
    const showLoginFromForgotBtn = document.getElementById('show-login-from-forgot');
    const forgotSubmitBtn = document.getElementById('forgot-submit-btn');
    
    async function handleLoginSubmit() {
        const email = (document.getElementById('login-email')?.value || '').trim();
        const password = document.getElementById('login-password')?.value || '';
        const errorDiv = document.getElementById('login-error');
        const successDiv = document.getElementById('login-success');
        if (!loginBtn || !errorDiv || !successDiv) return;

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
            updateAuthUI();
        } else {
            errorDiv.textContent = result.error || 'Login failed';
        }

        loginBtn.disabled = false;
        loginBtn.textContent = 'Login';
    }

    if (loginForm) {
        loginForm.addEventListener('submit', function (e) {
            e.preventDefault();
            handleLoginSubmit();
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
            const origHtml = googleLoginBtn.innerHTML;
            googleLoginBtn.innerHTML = 'Opening Google...';
            const result = await signInWithGoogle();
            googleLoginBtn.disabled = false;
            googleLoginBtn.innerHTML = origHtml;
            if (result.success) {
                if (result.openedTab) {
                    successDiv.textContent = 'Complete sign-in in the new tab. Then close that tab and refresh this page.';
                } else {
                    successDiv.textContent = 'Signed in with Google.';
                    updateAuthUI();
                }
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
                    updateAuthUI();
                }
            } else {
                errorDiv.textContent = result.error || 'Signup failed';
            }
            
            signupBtn.disabled = false;
            signupBtn.textContent = 'Sign Up';
        });
    }
    
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            await signOut();
        });
    }
    
    if (showForgotBtn && forgotFormEl) {
        showForgotBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (loginForm) loginForm.style.display = 'none';
            signupForm.style.display = 'none';
            forgotFormEl.style.display = 'block';
        });
    }
    
    if (showLoginFromForgotBtn && forgotFormEl) {
        showLoginFromForgotBtn.addEventListener('click', (e) => {
            e.preventDefault();
            forgotFormEl.style.display = 'none';
            signupForm.style.display = 'none';
            if (loginForm) loginForm.style.display = 'block';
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
        showSignupBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (loginForm) loginForm.style.display = 'none';
            if (forgotFormEl) forgotFormEl.style.display = 'none';
            signupForm.style.display = 'block';
        });
    }
    
    if (showLoginBtn) {
        showLoginBtn.addEventListener('click', (e) => {
            e.preventDefault();
            signupForm.style.display = 'none';
            if (forgotFormEl) forgotFormEl.style.display = 'none';
            if (loginForm) loginForm.style.display = 'block';
        });
    }
});

// Auto-refresh every 10 seconds (user or anonymous)
setInterval(() => {
    loadDashboard();
}, 10000);


