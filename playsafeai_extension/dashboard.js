// SafePlayAI Dashboard JavaScript
const SUPABASE_URL = CONFIG.SUPABASE_URL;
const SUPABASE_ANON_KEY = CONFIG.SUPABASE_ANON_KEY;

let currentUser = null;
let authToken = null;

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

function updateAuthUI() {
    const authContainer = document.getElementById('auth-container');
    const dashboardContent = document.getElementById('dashboard-content');
    const userEmailEl = document.getElementById('user-email');
    const logoutBtn = document.getElementById('logout-btn');

    dashboardContent.classList.add('active');
    loadDashboard();

    if (currentUser && authToken) {
        authContainer.style.display = 'none';
        if (userEmailEl) userEmailEl.textContent = currentUser.email || 'User';
        if (logoutBtn) {
            logoutBtn.textContent = 'Logout';
            logoutBtn.onclick = () => signOut();
        }
    } else {
        authContainer.style.display = 'none';
        if (userEmailEl) userEmailEl.textContent = 'This device (anonymous)';
        if (logoutBtn) {
            logoutBtn.textContent = 'Sign in';
            logoutBtn.onclick = () => { authContainer.style.display = 'block'; };
        }
    }
}

async function loadDashboard() {
    if (currentUser && authToken) {
        try {
            const userId = currentUser.id;
            const response = await fetch(
                `${SUPABASE_URL}/rest/v1/toxic_messages?user_id=eq.${userId}&order=created_at.desc`,
                {
                    headers: {
                        'apikey': SUPABASE_ANON_KEY,
                        'Authorization': `Bearer ${authToken}`,
                        'Content-Type': 'application/json'
                    }
                }
            );
            if (!response.ok) {
                const fallbackResponse = await fetch(
                    `${SUPABASE_URL}/rest/v1/toxic_messages?order=created_at.desc`,
                    {
                        headers: {
                            'apikey': SUPABASE_ANON_KEY,
                            'Authorization': `Bearer ${authToken}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );
                if (!fallbackResponse.ok) throw new Error('Failed to fetch data');
                const allMessages = await fallbackResponse.json();
                const messages = allMessages.filter(msg => msg.user_id === userId);
                return processMessages(messages);
            }
            const allMessages = await response.json();
            return processMessages(allMessages);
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
        processMessages(messages);
    } catch (error) {
        console.error('Error loading anonymous dashboard:', error);
        document.getElementById('games-grid').innerHTML = '<div class="empty-state">Error loading data. Please try again.</div>';
        document.getElementById('messages-list').innerHTML = '<div class="empty-state">Error loading data. Please try again.</div>';
    }
}

function processMessages(messages) {
    const gameCounts = {};
    messages.forEach(msg => {
        const game = msg.game_name || 'Unknown';
        gameCounts[game] = (gameCounts[game] || 0) + 1;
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
    
    // Table shows only the most recent 100 messages (already ordered by created_at.desc)
    const tableMessages = messages.slice(0, 100);
    const messagesList = document.getElementById('messages-list');
    messagesList.innerHTML = '';
    
    if (tableMessages.length === 0) {
        messagesList.innerHTML = '<div class="empty-state">No toxic messages detected yet</div>';
    } else {
        const table = document.createElement('table');
        table.className = 'messages-table';
        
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
                <th>Send mail</th>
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
            row.innerHTML = `
                <td class="table-time">${timeStr}</td>
                <td class="table-game">${escapeHtml(msg.game_name || 'Unknown')}</td>
                <td class="table-message" title="${messageText}">${truncatedMessage}</td>
                <td class="table-username">${escapeHtml(msg.username || 'Unknown')}</td>
                <td><span class="badge table-detected">${escapeHtml(msg.detected_word || 'N/A')}</span></td>
                <td>${escapeHtml(msg.detected_category || 'N/A')}</td>
                <td class="table-url"><a href="${escapeHtml(url)}" target="_blank" title="${escapeHtml(url)}">${escapeHtml(urlDisplay)}</a></td>
                <td class="table-send-mail"><button type="button" class="send-mail-btn" data-message-id="${escapeHtml(msgId)}" title="Send this message as email to your account">Send mail</button></td>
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

// Listen for storage changes (when user logs in from popup)
chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && (changes.safeplayai_auth_token || changes.safeplayai_user)) {
        console.log('[Dashboard] Auth state changed, reloading...');
        loadAuthState().then(() => {
            updateAuthUI();
        });
    }
});

// Initialize on page load
document.addEventListener('DOMContentLoaded', async function() {
    // Load auth state with retry in case of timing issues
    await loadAuthState();
    
    // If no auth state found, try once more after a short delay
    if (!authToken || !currentUser) {
        console.log('[Dashboard] Retrying auth state load...');
        await new Promise(resolve => setTimeout(resolve, 200));
        await loadAuthState();
    }
    
    updateAuthUI();
    
    // Auth form handlers
    const loginBtn = document.getElementById('login-btn');
    const signupBtn = document.getElementById('signup-btn');
    const logoutBtn = document.getElementById('logout-btn');
    const showSignupBtn = document.getElementById('show-signup');
    const showLoginBtn = document.getElementById('show-login');
    const loginForm = document.querySelector('#auth-container .auth-form');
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
                updateAuthUI();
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
    
    if (showSignupBtn) {
        showSignupBtn.addEventListener('click', (e) => {
            e.preventDefault();
            loginForm.style.display = 'none';
            signupForm.style.display = 'block';
        });
    }
    
    if (showLoginBtn) {
        showLoginBtn.addEventListener('click', (e) => {
            e.preventDefault();
            signupForm.style.display = 'none';
            loginForm.style.display = 'block';
        });
    }
});

// Auto-refresh every 10 seconds (user or anonymous)
setInterval(() => {
    loadDashboard();
}, 10000);


