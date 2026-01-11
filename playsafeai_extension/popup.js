// SafePlayAI Popup JavaScript
console.log('[SafePlayAI Popup] Script loaded');

// Note: SUPABASE_URL and SUPABASE_ANON_KEY are defined in auth.js
// We'll define them locally in functions that need them to avoid conflicts

// Initialize stats
let currentStats = {
    pagesScanned: 0,
    incidentsToday: 0,
    isGamePage: false
};

// Auth state
let isAuthenticated = false;

// Update UI based on auth state
function updateAuthUI() {
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    const userInfo = document.getElementById('user-info');
    const mainStatus = document.getElementById('main-status');
    const mainStats = document.getElementById('main-stats');
    const gameStats = document.getElementById('game-stats-container');
    const dashboardBtn = document.getElementById('dashboard-btn');
    
    if (authManager.isAuthenticated()) {
        // Show user info, hide forms
        loginForm.classList.remove('active');
        signupForm.classList.remove('active');
        userInfo.classList.add('show');
        document.getElementById('user-email').textContent = authManager.currentUser?.email || 'User';
        
        // Show main content
        if (mainStatus) mainStatus.style.display = 'block';
        if (mainStats) mainStats.style.display = 'grid';
        if (gameStats) gameStats.style.display = 'block';
        if (dashboardBtn) dashboardBtn.disabled = false;
        
        isAuthenticated = true;
    } else {
        // Show login form, hide user info
        loginForm.classList.add('active');
        signupForm.classList.remove('active');
        userInfo.classList.remove('show');
        
        // Hide main content until logged in
        if (mainStatus) mainStatus.style.display = 'none';
        if (mainStats) mainStats.style.display = 'none';
        if (gameStats) gameStats.style.display = 'none';
        if (dashboardBtn) dashboardBtn.disabled = true;
        
        isAuthenticated = false;
    }
}

// Setup auth event handlers
function setupAuthHandlers() {
    console.log('[SafePlayAI Popup] Setting up auth handlers...');
    
    // Wait for auth to be ready
    window.addEventListener('authReady', () => {
        console.log('[SafePlayAI Popup] Auth ready event received');
        updateAuthUI();
    });
    
    // Also check immediately in case auth is already ready
    if (typeof authManager !== 'undefined' && authManager) {
        console.log('[SafePlayAI Popup] Auth manager already available');
        updateAuthUI();
    }
    
    // Wait for DOM elements to be available
    const loginBtn = document.getElementById('login-btn');
    const signupBtn = document.getElementById('signup-btn');
    const showSignupBtn = document.getElementById('show-signup');
    const showLoginBtn = document.getElementById('show-login');
    const logoutBtn = document.getElementById('logout-btn');
    
    if (!loginBtn || !signupBtn || !showSignupBtn || !showLoginBtn || !logoutBtn) {
        console.error('[SafePlayAI Popup] Auth elements not found, retrying in 100ms...');
        setTimeout(setupAuthHandlers, 100);
        return;
    }
    
    console.log('[SafePlayAI Popup] All auth elements found, attaching listeners');
    
    // Login form
    loginBtn.addEventListener('click', async () => {
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        const errorDiv = document.getElementById('login-error');
        const successDiv = document.getElementById('login-success');
        
        errorDiv.classList.remove('show');
        successDiv.classList.remove('show');
        
        if (!email || !password) {
            errorDiv.textContent = 'Please enter email and password';
            errorDiv.classList.add('show');
            return;
        }
        
        try {
            await authManager.signIn(email, password);
            successDiv.textContent = 'Login successful!';
            successDiv.classList.add('show');
            updateAuthUI();
            setTimeout(() => {
                successDiv.classList.remove('show');
            }, 2000);
        } catch (error) {
            errorDiv.textContent = error.message || 'Login failed';
            errorDiv.classList.add('show');
        }
    });
    
    // Signup form
    document.getElementById('signup-btn').addEventListener('click', async () => {
        const email = document.getElementById('signup-email').value;
        const password = document.getElementById('signup-password').value;
        const errorDiv = document.getElementById('signup-error');
        const successDiv = document.getElementById('signup-success');
        
        errorDiv.classList.remove('show');
        successDiv.classList.remove('show');
        
        if (!email || !password) {
            errorDiv.textContent = 'Please enter email and password';
            errorDiv.classList.add('show');
            return;
        }
        
        if (password.length < 6) {
            errorDiv.textContent = 'Password must be at least 6 characters';
            errorDiv.classList.add('show');
            return;
        }
        
        try {
            await authManager.signUp(email, password);
            successDiv.textContent = 'Account created! You are now logged in.';
            successDiv.classList.add('show');
            updateAuthUI();
            setTimeout(() => {
                successDiv.classList.remove('show');
            }, 2000);
        } catch (error) {
            errorDiv.textContent = error.message || 'Sign up failed';
            errorDiv.classList.add('show');
        }
    });
    
    // Form toggles
    showSignupBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        console.log('[SafePlayAI Popup] Show signup clicked');
        document.getElementById('login-form').classList.remove('active');
        document.getElementById('signup-form').classList.add('active');
        document.getElementById('login-error').classList.remove('show');
        document.getElementById('login-success').classList.remove('show');
    });
    
    showLoginBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        console.log('[SafePlayAI Popup] Show login clicked');
        document.getElementById('signup-form').classList.remove('active');
        document.getElementById('login-form').classList.add('active');
        document.getElementById('signup-error').classList.remove('show');
        document.getElementById('signup-success').classList.remove('show');
    });
    
    // Logout
    logoutBtn.addEventListener('click', async () => {
        await authManager.signOut();
        updateAuthUI();
        // Clear forms
        document.getElementById('login-email').value = '';
        document.getElementById('login-password').value = '';
        document.getElementById('signup-email').value = '';
        document.getElementById('signup-password').value = '';
    });
}

// Update popup display
function updateDisplay() {
    document.getElementById('incidents-count').textContent = currentStats.incidentsToday;
    document.getElementById('pages-count').textContent = currentStats.pagesScanned;
    
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    const statusDetail = document.getElementById('status-detail');
    
    if (currentStats.isGamePage) {
        statusIndicator.style.background = '#4CAF50';
        statusText.textContent = 'Active & Monitoring';
        statusDetail.textContent = 'Scanning for toxic content...';
    } else {
        statusIndicator.style.background = '#FF9800';
        statusText.textContent = 'Standby Mode';
        statusDetail.textContent = 'Not a game page - monitoring disabled';
    }
}

// Fetch and display game stats from Supabase
async function fetchGameStats() {
    try {
        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/toxic_messages?select=game_name&order=created_at.desc`,
            {
                method: 'GET',
                headers: {
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
                    'Range': '0-9999'
                }
            }
        );

        if (!response.ok) {
            throw new Error(`Supabase query failed: ${response.status}`);
        }

        const data = await response.json();
        
        // Aggregate by game name
        const counts = {};
        if (Array.isArray(data)) {
            data.forEach(record => {
                const gameName = record.game_name || 'Unknown';
                counts[gameName] = (counts[gameName] || 0) + 1;
            });
        }

        // Display stats
        const statsList = document.getElementById('game-stats-list');
        if (Object.keys(counts).length === 0) {
            statsList.innerHTML = '<div style="opacity: 0.6; font-style: italic;">No toxic messages detected yet</div>';
        } else {
            const sortedGames = Object.entries(counts)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 10); // Show top 10 games
            
            statsList.innerHTML = sortedGames.map(([gameName, count]) => `
                <div class="game-stat-item">
                    <span class="game-name">${gameName}</span>
                    <span class="game-count">${count}</span>
                </div>
            `).join('');
        }
    } catch (error) {
        console.error('[SafePlayAI Popup] Error fetching game stats:', error);
        document.getElementById('game-stats-list').innerHTML = 
            '<div style="opacity: 0.6; font-style: italic;">Unable to load stats</div>';
    }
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
    
    // Fetch game stats from Supabase
    fetchGameStats();
}

let isOpeningDashboard = false;

function openDashboard() {
    // Prevent duplicate calls
    if (isOpeningDashboard) {
        console.log('[SafePlayAI Popup] Dashboard already opening, ignoring duplicate call');
        return;
    }
    
    isOpeningDashboard = true;
    console.log('[SafePlayAI Popup] openDashboard called');
    
    try {
        // Open the parent dashboard - use chrome-extension:// URL
        const dashboardUrl = chrome.runtime.getURL('parent-dashboard.html');
        console.log('[SafePlayAI Popup] Dashboard URL:', dashboardUrl);
        console.log('[SafePlayAI Popup] chrome.tabs available:', typeof chrome.tabs !== 'undefined');
        
        if (typeof chrome.tabs === 'undefined') {
            alert('Tabs API not available. Please check extension permissions.');
            isOpeningDashboard = false;
            return;
        }
        
        chrome.tabs.create({ url: dashboardUrl }, (tab) => {
            isOpeningDashboard = false; // Reset flag after tab creation
            if (chrome.runtime.lastError) {
                console.error('[SafePlayAI Popup] Error opening dashboard:', chrome.runtime.lastError);
                alert('Error opening dashboard: ' + chrome.runtime.lastError.message);
            } else {
                console.log('[SafePlayAI Popup] Dashboard opened successfully, tab ID:', tab.id);
            }
        });
    } catch (error) {
        isOpeningDashboard = false; // Reset flag on error
        console.error('[SafePlayAI Popup] Error in openDashboard:', error);
        alert('Error opening dashboard: ' + error.message);
    }
}

function openSettings() {
    chrome.tabs.create({ url: 'https://riddhiTik.github.io/safeplayai-privacy/' });
}

// Set up button event listeners (only once)
let buttonsSetup = false;
function setupButtons() {
    if (buttonsSetup) {
        console.log('[SafePlayAI Popup] Buttons already setup, skipping');
        return;
    }
    
    const dashboardBtn = document.getElementById('dashboard-btn');
    const settingsBtn = document.getElementById('settings-btn');
    
    if (dashboardBtn) {
        dashboardBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            console.log('[SafePlayAI Popup] Dashboard button clicked');
            openDashboard();
        });
        console.log('[SafePlayAI Popup] Dashboard button listener attached');
    } else {
        console.error('[SafePlayAI Popup] Dashboard button not found!');
    }
    
    if (settingsBtn) {
        settingsBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            console.log('[SafePlayAI Popup] Settings button clicked');
            openSettings();
        });
    }
    
    buttonsSetup = true;
}

// Make functions globally available (but don't use onclick in HTML)
window.openDashboard = openDashboard;
window.openSettings = openSettings;

// Initialize auth handlers
setupAuthHandlers();

// Initialize display and request stats (only if authenticated)
if (authManager.isAuthenticated()) {
    updateDisplay();
    requestStats();
}

// Setup buttons when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupButtons);
} else {
    setupButtons();
}

// Request stats every 5 seconds to keep popup updated (reduced frequency to avoid spam)
setInterval(requestStats, 5000);

// Also request stats when popup gains focus
window.addEventListener('focus', requestStats);

// Also set up event listeners for buttons (more reliable than onclick)
document.addEventListener('DOMContentLoaded', () => {
    const dashboardBtn = document.getElementById('dashboard-btn');
    const settingsBtn = document.getElementById('settings-btn');
    
    if (dashboardBtn) {
        dashboardBtn.addEventListener('click', () => {
            console.log('[SafePlayAI Popup] Dashboard button clicked');
            openDashboard();
        });
    }
    
    if (settingsBtn) {
        settingsBtn.addEventListener('click', () => {
            console.log('[SafePlayAI Popup] Settings button clicked');
            openSettings();
        });
    }
}); 