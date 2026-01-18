// SafePlayAI Popup JavaScript
console.log('[SafePlayAI Popup] Script loaded');

// Supabase configuration
const SUPABASE_URL = 'https://fkriutxzvkahljyrovvh.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY';

// Initialize stats
let currentStats = {
    pagesScanned: 0,
    incidentsToday: 0,
    isGamePage: true  // Always true - we monitor all pages now
};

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
        const today = new Date().toISOString().split('T')[0];
        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/toxic_messages?select=game&created_at=gte.${today}`,
            {
                headers: {
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );
        
        if (!response.ok) {
            console.error('[SafePlayAI Popup] Failed to fetch toxic messages:', response.status);
            return;
        }
        
        const data = await response.json();
        const gameCounts = {};
        data.forEach(msg => {
            const game = msg.game || 'Unknown';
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

// Make functions globally available for onclick handlers
window.openDashboard = openDashboard;
window.openSettings = openSettings; 