// Game Settings UI Logic

// Built-in games (will be loaded from content.js)
const BUILT_IN_GAMES = {
    skribbl: {
        name: 'skribbl.io',
        urlPatterns: ['skribbl.io'],
        chatContainerSelectors: ['div.chat-content', '[class*="chat-content"]'],
        messageStructure: {
            type: 'structured',
            containerTag: 'p',
            usernameSelector: 'b',
            messageSelector: 'span',
            separator: ':'
        },
        systemMessagePatterns: ['drawing now', 'joined the room', 'left the room']
    },
    gartic: {
        name: 'Gartic.io',
        urlPatterns: ['gartic.io'],
        chatContainerSelectors: ['div#answer div.scrollElements', 'div.scrollElements'],
        messageStructure: {
            type: 'structured',
            containerTag: 'div',
            messageClass: 'msg',
            usernameSelector: 'strong',
            messageSelector: null,
            separator: null
        },
        systemMessagePatterns: ['turn of', 'the answer was', 'joined', 'left']
    },
    krunker: {
        name: 'Krunker.io',
        urlPatterns: ['krunker.io', 'krunker.com'],
        chatContainerSelectors: ['div#chatContainer', 'div[class*="chatContainer"]'],
        messageStructure: {
            type: 'structured',
            containerTag: 'div',
            usernameSelector: 'span[class*="name"], strong, b',
            messageSelector: 'span[class*="text"], span[class*="message"]',
            separator: ':'
        },
        systemMessagePatterns: ['joined', 'left', 'kicked', 'banned']
    },
    amongus: {
        name: 'Among Us',
        urlPatterns: ['among.us', 'amongusgame.com', 'amongus.io'],
        chatContainerSelectors: ['div[class*="chat"]', 'div[id*="chat"]'],
        messageStructure: {
            type: 'structured',
            containerTag: 'div',
            usernameSelector: 'span[class*="name"], strong, b',
            messageSelector: 'span[class*="text"], span[class*="message"]',
            separator: ':'
        },
        systemMessagePatterns: ['joined', 'left', 'voted', 'ejected']
    }
};

let currentEditingKey = null;

// Initialize
async function init() {
    await gameConfigManager.init(BUILT_IN_GAMES);
    setupTabs();
    setupForm();
    loadGamesList();
    setupImportExport();
}

// Setup tab switching
function setupTabs() {
    const tabs = document.querySelectorAll('.tab');
    const contents = document.querySelectorAll('.tab-content');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const targetTab = tab.dataset.tab;
            
            // Update active states
            tabs.forEach(t => t.classList.remove('active'));
            contents.forEach(c => c.classList.remove('active'));
            
            tab.classList.add('active');
            document.getElementById(`${targetTab}-tab`).classList.add('active');
        });
    });
}

// Load and display games list
async function loadGamesList() {
    const gamesList = document.getElementById('games-list');
    const allGames = gameConfigManager.getAllGames();

    if (Object.keys(allGames).length === 0) {
        gamesList.innerHTML = '<div class="empty-state"><h3>No games configured</h3><p>Add a game to get started</p></div>';
        return;
    }

    gamesList.innerHTML = '';

    // Separate built-in and custom
    const builtIn = [];
    const custom = [];

    Object.entries(allGames).forEach(([key, game]) => {
        if (game.isCustom) {
            custom.push({ key, game });
        } else {
            builtIn.push({ key, game });
        }
    });

    // Display custom games first
    custom.forEach(({ key, game }) => {
        gamesList.appendChild(createGameCard(key, game, true));
    });

    // Then built-in games
    builtIn.forEach(({ key, game }) => {
        gamesList.appendChild(createGameCard(key, game, false));
    });
}

// Create game card element
function createGameCard(key, game, isCustom) {
    const card = document.createElement('div');
    card.className = `game-card ${isCustom ? 'custom' : ''}`;
    
    card.innerHTML = `
        <div class="game-info">
            <h3>
                ${escapeHtml(game.name)}
                <span class="game-badge ${isCustom ? 'custom' : ''}">${isCustom ? 'Custom' : 'Built-in'}</span>
            </h3>
            <p><strong>URLs:</strong> ${game.urlPatterns.join(', ')}</p>
            <p><strong>Selectors:</strong> ${game.chatContainerSelectors.length} configured</p>
            <p><strong>Type:</strong> ${game.messageStructure.type}</p>
        </div>
        <div class="game-actions">
            ${isCustom ? `
                <button class="btn btn-primary" onclick="editGame('${key}')">Edit</button>
                <button class="btn btn-danger" onclick="deleteGame('${key}')">Delete</button>
            ` : `
                <button class="btn btn-secondary" disabled>Built-in</button>
            `}
        </div>
    `;
    
    return card;
}

// Setup form handlers
function setupForm() {
    const form = document.getElementById('game-form');
    
    // Add URL pattern
    document.getElementById('add-url-pattern').addEventListener('click', () => {
        addArrayItem('url-patterns-list', 'url-pattern', 'URL Pattern');
    });

    // Add selector
    document.getElementById('add-selector').addEventListener('click', () => {
        addArrayItem('selectors-list', 'selector', 'CSS Selector');
    });

    // Add system pattern
    document.getElementById('add-system-pattern').addEventListener('click', () => {
        addArrayItem('system-patterns-list', 'system-pattern', 'System Message Pattern');
    });

    // Reset form
    document.getElementById('reset-form').addEventListener('click', () => {
        form.reset();
        document.getElementById('url-patterns-list').innerHTML = '';
        document.getElementById('selectors-list').innerHTML = '';
        document.getElementById('system-patterns-list').innerHTML = '';
        currentEditingKey = null;
    });

    // Form submit
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveGame();
    });
}

// Add array input item
function addArrayItem(containerId, namePrefix, label) {
    const container = document.getElementById(containerId);
    const div = document.createElement('div');
    div.className = 'array-input';
    div.innerHTML = `
        <input type="text" name="${namePrefix}[]" placeholder="${label}" required>
        <button type="button" onclick="this.parentElement.remove()">Remove</button>
    `;
    container.appendChild(div);
}

// Save game
async function saveGame() {
    const form = document.getElementById('game-form');
    const formData = new FormData(form);

    const gameKey = document.getElementById('game-key').value.trim().toLowerCase().replace(/\s+/g, '_');
    
    // Collect array values
    const urlPatterns = Array.from(document.querySelectorAll('#url-patterns-list input')).map(i => i.value.trim()).filter(v => v);
    const selectors = Array.from(document.querySelectorAll('#selectors-list input')).map(i => i.value.trim()).filter(v => v);
    const systemPatterns = Array.from(document.querySelectorAll('#system-patterns-list input')).map(i => i.value.trim()).filter(v => v);

    const gameConfig = {
        name: document.getElementById('game-name').value.trim(),
        urlPatterns: urlPatterns,
        chatContainerSelectors: selectors,
        messageStructure: {
            type: document.getElementById('message-type').value,
            containerTag: document.getElementById('container-tag').value.trim(),
            messageClass: document.getElementById('message-class').value.trim() || null,
            usernameSelector: document.getElementById('username-selector').value.trim() || null,
            messageSelector: document.getElementById('message-selector').value.trim() || null,
            separator: document.getElementById('separator').value.trim() || null
        },
        systemMessagePatterns: systemPatterns
    };

    try {
        if (currentEditingKey) {
            // Update existing
            await gameConfigManager.removeCustomGame(currentEditingKey);
        }
        await gameConfigManager.addCustomGame(gameKey, gameConfig);
        showAlert('Game saved successfully!', 'success');
        loadGamesList();
        form.reset();
        document.getElementById('url-patterns-list').innerHTML = '';
        document.getElementById('selectors-list').innerHTML = '';
        document.getElementById('system-patterns-list').innerHTML = '';
        currentEditingKey = null;
        
        // Switch to games tab
        document.querySelector('[data-tab="games"]').click();
    } catch (error) {
        showAlert('Error saving game: ' + error.message, 'error');
    }
}

// Edit game
async function editGame(key) {
    const game = gameConfigManager.getGame(key);
    if (!game || !game.isCustom) return;

    // Populate form
    document.getElementById('game-key').value = key;
    document.getElementById('game-name').value = game.name;
    document.getElementById('message-type').value = game.messageStructure.type;
    document.getElementById('container-tag').value = game.messageStructure.containerTag;
    document.getElementById('message-class').value = game.messageStructure.messageClass || '';
    document.getElementById('username-selector').value = game.messageStructure.usernameSelector || '';
    document.getElementById('message-selector').value = game.messageStructure.messageSelector || '';
    document.getElementById('separator').value = game.messageStructure.separator || '';

    // Populate arrays
    populateArray('url-patterns-list', game.urlPatterns, 'url-pattern', 'URL Pattern');
    populateArray('selectors-list', game.chatContainerSelectors, 'selector', 'CSS Selector');
    populateArray('system-patterns-list', game.systemMessagePatterns, 'system-pattern', 'System Message Pattern');

    currentEditingKey = key;
    
    // Switch to add tab
    document.querySelector('[data-tab="add"]').click();
}

// Populate array inputs
function populateArray(containerId, values, namePrefix, label) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';
    values.forEach(value => {
        const div = document.createElement('div');
        div.className = 'array-input';
        div.innerHTML = `
            <input type="text" name="${namePrefix}[]" placeholder="${label}" value="${escapeHtml(value)}" required>
            <button type="button" onclick="this.parentElement.remove()">Remove</button>
        `;
        container.appendChild(div);
    });
}

// Delete game
async function deleteGame(key) {
    if (!confirm(`Are you sure you want to delete "${gameConfigManager.getGame(key)?.name}"?`)) {
        return;
    }

    try {
        await gameConfigManager.removeCustomGame(key);
        showAlert('Game deleted successfully!', 'success');
        loadGamesList();
    } catch (error) {
        showAlert('Error deleting game: ' + error.message, 'error');
    }
}

// Setup import/export
function setupImportExport() {
    // Export
    document.getElementById('export-btn').addEventListener('click', () => {
        const exportData = gameConfigManager.exportGames();
        document.getElementById('export-output').value = exportData;
    });

    // Import
    document.getElementById('import-btn').addEventListener('click', async () => {
        const importData = document.getElementById('import-input').value.trim();
        if (!importData) {
            showAlert('Please enter JSON data to import', 'error');
            return;
        }

        const result = await gameConfigManager.importGames(importData);
        if (result.success) {
            showAlert(`Successfully imported ${result.imported} game(s)!`, 'success');
            loadGamesList();
            document.getElementById('import-input').value = '';
        } else {
            showAlert('Import failed: ' + result.error, 'error');
        }
    });
}

// Show alert
function showAlert(message, type) {
    const container = document.getElementById('alert-container');
    const alert = document.createElement('div');
    alert.className = `alert alert-${type} show`;
    alert.textContent = message;
    container.innerHTML = '';
    container.appendChild(alert);

    setTimeout(() => {
        alert.classList.remove('show');
        setTimeout(() => alert.remove(), 300);
    }, 3000);
}

// Escape HTML
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Make functions global for onclick handlers
window.editGame = editGame;
window.deleteGame = deleteGame;

// Initialize on load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}





