// SafePlayAI Authentication Module
const SUPABASE_URL = 'https://rfckejeoneliaxzsoffp.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJmY2tlamVvbmVsaWF4enNvZmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgwNDE0MjYsImV4cCI6MjA4MzYxNzQyNn0.sl1NqFg_YUgGVPwYcF6qif5yURWpYEquFo1oLKcowp0';

class AuthManager {
    constructor() {
        this.url = SUPABASE_URL;
        this.key = SUPABASE_ANON_KEY;
        this.currentUser = null;
        this.session = null;
    }

    // Initialize auth state from storage
    async init() {
        try {
            const result = await chrome.storage.local.get(['auth_session', 'auth_user']);
            if (result.auth_session && result.auth_user) {
                this.session = result.auth_session;
                this.currentUser = result.auth_user;
                // Verify session is still valid
                const isValid = await this.verifySession();
                if (!isValid) {
                    await this.clearAuth();
                }
            }
        } catch (error) {
            console.error('[Auth] Error initializing:', error);
            await this.clearAuth();
        }
    }

    // Verify session is still valid
    async verifySession() {
        if (!this.session?.access_token) return false;
        
        try {
            const response = await fetch(`${this.url}/auth/v1/user`, {
                headers: {
                    'apikey': this.key,
                    'Authorization': `Bearer ${this.session.access_token}`
                }
            });
            return response.ok;
        } catch (error) {
            console.error('[Auth] Session verification failed:', error);
            return false;
        }
    }

    // Sign up new user
    async signUp(email, password) {
        try {
            const response = await fetch(`${this.url}/auth/v1/signup`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.key
                },
                body: JSON.stringify({
                    email: email,
                    password: password,
                    data: {} // Optional user metadata
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error?.message || data.msg || 'Sign up failed');
            }

            // Supabase signup may return user without session if email confirmation is required
            // Or it may return both user and session
            if (data.user) {
                this.currentUser = data.user;
                
                // If session is provided, use it
                if (data.session) {
                    this.session = data.session;
                    await this.saveAuth();
                    return { success: true, user: data.user };
                } else {
                    // No session in signup response - try to sign in to get session
                    console.log('[Auth] Signup successful but no session, attempting sign in...');
                    try {
                        const signInResult = await this.signIn(email, password);
                        return { success: true, user: this.currentUser };
                    } catch (signInError) {
                        // If sign in fails, user still created but needs email confirmation
                        // Save user info anyway so they can see they're registered
                        await this.saveAuth();
                        throw new Error('Account created! Please check your email to confirm your account, then log in.');
                    }
                }
            }

            throw new Error('Sign up completed but no user data received');
        } catch (error) {
            console.error('[Auth] Sign up error:', error);
            throw error;
        }
    }

    // Sign in existing user
    async signIn(email, password) {
        try {
            const response = await fetch(`${this.url}/auth/v1/token?grant_type=password`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.key
                },
                body: JSON.stringify({
                    email: email,
                    password: password
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error_description || data.error?.message || 'Login failed');
            }

            if (data.user && data.access_token) {
                this.currentUser = data.user;
                this.session = {
                    access_token: data.access_token,
                    refresh_token: data.refresh_token,
                    expires_at: data.expires_at || Date.now() + (data.expires_in * 1000)
                };
                await this.saveAuth();
                return { success: true, user: data.user };
            }

            throw new Error('Login failed - invalid response');
        } catch (error) {
            console.error('[Auth] Sign in error:', error);
            throw error;
        }
    }

    // Sign out
    async signOut() {
        try {
            if (this.session?.access_token) {
                await fetch(`${this.url}/auth/v1/logout`, {
                    method: 'POST',
                    headers: {
                        'apikey': this.key,
                        'Authorization': `Bearer ${this.session.access_token}`
                    }
                });
            }
        } catch (error) {
            console.error('[Auth] Sign out error:', error);
        } finally {
            await this.clearAuth();
        }
    }

    // Save auth state to storage
    async saveAuth() {
        try {
            await chrome.storage.local.set({
                auth_session: this.session,
                auth_user: this.currentUser
            });
            // Also store in sync storage for content script access
            await chrome.storage.sync.set({
                user_id: this.currentUser?.id || null
            });
        } catch (error) {
            console.error('[Auth] Error saving auth:', error);
        }
    }

    // Clear auth state
    async clearAuth() {
        this.currentUser = null;
        this.session = null;
        try {
            await chrome.storage.local.remove(['auth_session', 'auth_user']);
            await chrome.storage.sync.remove(['user_id']);
        } catch (error) {
            console.error('[Auth] Error clearing auth:', error);
        }
    }

    // Get current user ID
    getUserId() {
        return this.currentUser?.id || null;
    }

    // Get access token
    getAccessToken() {
        return this.session?.access_token || null;
    }

    // Check if user is authenticated
    isAuthenticated() {
        return !!this.currentUser && !!this.session?.access_token;
    }
}

// Global auth manager instance
const authManager = new AuthManager();

// Initialize on load
authManager.init().then(() => {
    // Dispatch custom event when auth is ready
    window.dispatchEvent(new CustomEvent('authReady', { detail: authManager }));
});

