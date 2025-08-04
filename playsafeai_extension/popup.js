// SafePlayAI Popup JavaScript - SIMPLE RELIABLE VERSION
console.log('[SafePlayAI Popup] Simple reliable version loaded');

// Initialize stats
let currentStats = {
    pagesScanned: 0,
    incidentsToday: 0,
    isGamePage: false,
    enhancedDetectionActive: true
};

// Update popup display
function updateDisplay() {
    document.getElementById('incidents-count').textContent = currentStats.incidentsToday;
    document.getElementById('pages-count').textContent = currentStats.pagesScanned;
    
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    const statusDetail = document.getElementById('status-detail');
    
    // Update detection method status
    const aiStatus = document.getElementById('ai-status');
    const ruleStatus = document.getElementById('rule-status');
    const patternStatus = document.getElementById('pattern-status');
    
    // Rule-based is always active
    ruleStatus.textContent = 'ACTIVE';
    ruleStatus.className = 'method-status method-active';
    
    // Pattern matching is always active
    patternStatus.textContent = 'ACTIVE';
    patternStatus.className = 'method-status method-active';
    
    // Enhanced detection is always active
    aiStatus.textContent = 'ACTIVE';
    aiStatus.className = 'method-status method-active';
    
    if (currentStats.isGamePage) {
        statusIndicator.style.background = '#4CAF50';
        statusText.textContent = 'Active & Monitoring';
        statusDetail.textContent = 'Enhanced rule-based detection active (100+ patterns)';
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
                    console.log('[SafePlayAI Popup] Got stats:', currentStats);
                } else {
                    console.log('[SafePlayAI Popup] No response from content script');
                    // Use default stats
                    updateDisplay();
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

// Request stats every 2 seconds to keep popup updated
setInterval(requestStats, 2000);

// Also request stats when popup gains focus
window.addEventListener('focus', requestStats);

// Make functions globally available for onclick handlers
window.openDashboard = openDashboard;
window.openSettings = openSettings; 