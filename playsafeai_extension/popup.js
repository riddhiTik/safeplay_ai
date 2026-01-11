// SafePlayAI Popup JavaScript
console.log('[SafePlayAI Popup] Script loaded');

// Supabase configuration
const SUPABASE_URL = 'https://rfckejeoneliaxzsoffp.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJmY2tlamVvbmVsaWF4enNvZmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgwNDE0MjYsImV4cCI6MjA4MzYxNzQyNn0.sl1NqFg_YUgGVPwYcF6qif5yURWpYEquFo1oLKcowp0';

// Initialize stats
let currentStats = {
    pagesScanned: 0,
    incidentsToday: 0,
    isGamePage: false
};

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

// Initialize display and request stats immediately
updateDisplay();
requestStats();

// Setup buttons when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupButtons);
} else {
    setupButtons();
}

// Request stats every 2 seconds to keep popup updated
setInterval(requestStats, 2000);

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