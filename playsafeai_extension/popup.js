// SafePlayAI Popup JavaScript
console.log('[SafePlayAI Popup] Script loaded');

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
    chrome.tabs.create({ url: 'https://riddhiTik.github.io/safeplayai-privacy/' });
}

function openSettings() {
    chrome.tabs.create({ url: 'https://riddhiTik.github.io/safeplayai-privacy/' });
}

// Initialize display and request stats immediately
updateDisplay();
requestStats();

// Request stats every second to keep popup updated
setInterval(requestStats, 1000);

// Also request stats when popup gains focus
window.addEventListener('focus', requestStats);

// Make functions globally available for onclick handlers
window.openDashboard = openDashboard;
window.openSettings = openSettings; 