// Supabase configuration
const SUPABASE_URL = 'https://rfckejeoneliaxzsoffp.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJmY2tlamVvbmVsaWF4enNvZmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgwNDE0MjYsImV4cCI6MjA4MzYxNzQyNn0.sl1NqFg_YUgGVPwYcF6qif5yURWpYEquFo1oLKcowp0';

let allMessages = [];
let allGames = [];

// Load messages from Supabase
async function loadMessages(refresh = false) {
    const messagesList = document.getElementById('messages-list');
    const errorMsg = document.getElementById('error-message');
    errorMsg.innerHTML = '';

    messagesList.innerHTML = '<div class="loading">Loading messages...</div>';

    try {
        const gameFilter = document.getElementById('game-filter').value;
        const dateFrom = document.getElementById('date-from').value;
        const dateTo = document.getElementById('date-to').value;
        const limit = parseInt(document.getElementById('limit').value);

        // Build query
        let query = `${SUPABASE_URL}/rest/v1/toxic_messages?select=*&order=created_at.desc&limit=${limit}`;

        if (gameFilter) {
            query += `&game_name=eq.${encodeURIComponent(gameFilter)}`;
        }

        if (dateFrom) {
            query += `&created_at=gte.${dateFrom}T00:00:00Z`;
        }

        if (dateTo) {
            query += `&created_at=lte.${dateTo}T23:59:59Z`;
        }

        const response = await fetch(query, {
            method: 'GET',
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
                'Prefer': 'return=representation'
            }
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Failed to fetch messages: ${response.status} - ${errorText}`);
        }

        const messages = await response.json();
        allMessages = messages;

        displayMessages(messages);
        updateStats(messages);
        if (refresh || allGames.length === 0) {
            await loadGameList();
        }
    } catch (error) {
        console.error('Error loading messages:', error);
        errorMsg.innerHTML = `<div class="error">Error loading messages: ${error.message}</div>`;
        messagesList.innerHTML = '<div class="error">Failed to load messages. Please try again.</div>';
    }
}

// Load list of games for filter
async function loadGameList() {
    try {
        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/toxic_messages?select=game_name&order=game_name.asc`,
            {
                method: 'GET',
                headers: {
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
                    'Range': '0-9999'
                }
            }
        );

        if (response.ok) {
            const data = await response.json();
            const games = [...new Set(data.map(r => r.game_name).filter(Boolean))].sort();
            allGames = games;

            const gameFilter = document.getElementById('game-filter');
            gameFilter.innerHTML = '<option value="">All Games</option>';
            games.forEach(game => {
                const option = document.createElement('option');
                option.value = game;
                option.textContent = game;
                gameFilter.appendChild(option);
            });
        }
    } catch (error) {
        console.error('Error loading games:', error);
    }
}

// Display messages
function displayMessages(messages) {
    const messagesList = document.getElementById('messages-list');
    const messagesCount = document.getElementById('messages-count');

    messagesCount.textContent = `${messages.length} message${messages.length !== 1 ? 's' : ''}`;

    if (messages.length === 0) {
        messagesList.innerHTML = `
            <div class="no-messages">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <h3>No toxic messages found</h3>
                <p>Great! No toxic content has been detected with the current filters.</p>
            </div>
        `;
        return;
    }

    messagesList.innerHTML = '<div class="message-list"></div>';
    const listContainer = messagesList.querySelector('.message-list');

    messages.forEach(msg => {
        const card = document.createElement('div');
        card.className = 'message-card';

        const date = new Date(msg.created_at || msg.timestamp);
        const dateStr = date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

                card.innerHTML = `
            <div class="message-header">
                <div class="message-info">
                    <span class="message-game">${escapeHtml(msg.game_name || 'Unknown')}</span>
                    <span class="message-username">👤 ${escapeHtml(msg.username || 'Unknown User')}</span>
                </div>
                <span style="font-size: 0.75em; color: #999;">📅 ${dateStr}</span>
            </div>
            <div class="message-text">
                ${escapeHtml(msg.full_message || msg.message_text || '')}
            </div>
            <div class="message-meta">
                ${msg.detected_word ? `<span>🚨 <span class="detected-word">${escapeHtml(msg.detected_word)}</span></span>` : ''}
                ${msg.detected_category ? `<span>📂 ${escapeHtml(msg.detected_category)}</span>` : ''}
                ${msg.url ? `<span>🔗 <a href="${escapeHtml(msg.url)}" target="_blank" style="color: #667eea; text-decoration: none;">View Source</a></span>` : ''}
            </div>
        `;

        listContainer.appendChild(card);
    });
}

// Update statistics
function updateStats(messages) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayMessages = messages.filter(msg => {
        const msgDate = new Date(msg.created_at || msg.timestamp);
        msgDate.setHours(0, 0, 0, 0);
        return msgDate.getTime() === today.getTime();
    });

    const uniqueGames = new Set(messages.map(m => m.game_name).filter(Boolean));
    const uniqueUsers = new Set(messages.map(m => m.username).filter(Boolean));

    document.getElementById('total-messages').textContent = allMessages.length;
    document.getElementById('today-messages').textContent = todayMessages.length;
    document.getElementById('unique-games').textContent = uniqueGames.size;
    document.getElementById('unique-users').textContent = uniqueUsers.size;
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Set default date to today
function setDefaultDates() {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    document.getElementById('date-to').value = todayStr;

    // Set date from to 7 days ago
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString().split('T')[0];
    document.getElementById('date-from').value = weekAgoStr;
}

// Expose loadMessages to window for onclick handlers
window.loadMessages = loadMessages;

// Initialize
window.addEventListener('DOMContentLoaded', () => {
    setDefaultDates();
    loadMessages();
    
    // Set up button event listeners
    document.getElementById('filter-btn').addEventListener('click', () => loadMessages(false));
    document.getElementById('refresh-btn').addEventListener('click', () => loadMessages(true));
});

