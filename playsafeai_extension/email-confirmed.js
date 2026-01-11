// Email Confirmation Page Script
// Handle auth redirect and extension opening

// Check if we're in a chrome-extension context (user clicked from extension)
if (window.location.protocol === 'chrome-extension:') {
    // We're already in the extension, handle auth token and redirect
    const hash = window.location.hash;
    
    // Check for errors first
    if (hash.includes('error=')) {
        const params = new URLSearchParams(hash.substring(1));
        const error = params.get('error');
        const errorDescription = params.get('error_description') || 'An error occurred';
        
        // Show error message
        const container = document.querySelector('.container');
        if (container) {
            container.innerHTML = `
                <div class="success-icon" style="background: #ff6b6b;">⚠️</div>
                <h1>Link Expired</h1>
                <p>${errorDescription.replace(/\+/g, ' ')}</p>
                <div class="instructions">
                    <h3>What to do:</h3>
                    <ol>
                        <li>Open the SafePlayAI extension</li>
                        <li>Try logging in with your email and password</li>
                        <li>If login fails, request a new confirmation email</li>
                    </ol>
                </div>
            `;
        }
    } else if (hash.includes('access_token')) {
        // This is an auth redirect, handle it
        try {
            const params = new URLSearchParams(hash.substring(1));
            const accessToken = params.get('access_token');
            const refreshToken = params.get('refresh_token');
            const expiresAt = params.get('expires_at');
            
            if (accessToken && typeof chrome !== 'undefined' && chrome.storage) {
                const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJmY2tlamVvbmVsaWF4enNvZmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgwNDE0MjYsImV4cCI6MjA4MzYxNzQyNn0.sl1NqFg_YUgGVPwYcF6qif5yURWpYEquFo1oLKcowp0';
                
                // Store session
                chrome.storage.local.set({
                    auth_session: {
                        access_token: accessToken,
                        refresh_token: refreshToken,
                        expires_at: expiresAt ? parseInt(expiresAt) * 1000 : Date.now() + 3600000
                    }
                }, async () => {
                    // Get user info
                    try {
                        const response = await fetch('https://rfckejeoneliaxzsoffp.supabase.co/auth/v1/user', {
                            headers: {
                                'apikey': SUPABASE_ANON_KEY,
                                'Authorization': `Bearer ${accessToken}`
                            }
                        });
                        
                        if (response.ok) {
                            const user = await response.json();
                            await chrome.storage.local.set({ auth_user: user });
                            await chrome.storage.sync.set({ user_id: user.id });
                        }
                    } catch (error) {
                        console.error('Error fetching user:', error);
                    }
                    
                    // Redirect to dashboard
                    window.location.href = chrome.runtime.getURL('parent-dashboard.html');
                });
            }
        } catch (error) {
            console.error('Error handling auth redirect:', error);
        }
    }
}

// Handle error messages and auth redirects
document.addEventListener('DOMContentLoaded', () => {
    // Check for errors in URL (for web-hosted version)
    const hash = window.location.hash;
    if (hash.includes('error=')) {
        const params = new URLSearchParams(hash.substring(1));
        const error = params.get('error');
        const errorDescription = params.get('error_description') || 'An error occurred';
        
        // Show error message
        const container = document.querySelector('.container');
        if (container) {
            const title = document.querySelector('h1');
            const message = document.querySelector('p');
            const instructions = document.querySelector('.instructions');
            
            if (title) title.textContent = '⚠️ Link Expired';
            if (message) message.textContent = errorDescription.replace(/\+/g, ' ');
            if (instructions) {
                instructions.innerHTML = `
                    <h3>What to do:</h3>
                    <ol>
                        <li>Open the SafePlayAI extension from your browser toolbar</li>
                        <li>Try logging in with your email and password</li>
                        <li>If login fails, you may need to request a new confirmation email</li>
                    </ol>
                `;
            }
        }
    }
});

