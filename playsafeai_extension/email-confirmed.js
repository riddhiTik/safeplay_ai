function parseParams(searchOrHash) {
    var params = {};
    var str = (searchOrHash || '').replace(/^[?#]/, '');
    str.split('&').forEach(function(pair) {
        var idx = pair.indexOf('=');
        if (idx !== -1) {
            params[decodeURIComponent(pair.slice(0, idx).replace(/\+/g, ' '))] = decodeURIComponent((pair.slice(idx + 1) || '').replace(/\+/g, ' '));
        }
    });
    return params;
}

function run() {
    var queryParams = parseParams(window.location.search);
    var hashParams = parseParams(window.location.hash);
    var params = Object.assign({}, queryParams, hashParams);
    var accessToken = params.access_token;
    var type = params.type;
    var errorDesc = params.error_description;
    var errorCode = params.error_code;

    var headerDesc = document.getElementById('header-desc');
    var recoveryForm = document.getElementById('recovery-form');
    var recoverySuccess = document.getElementById('recovery-success');
    var confirmedState = document.getElementById('confirmed-state');
    var invalidState = document.getElementById('invalid-state');
    var invalidText = document.querySelector('#invalid-state .state-message p');

    if (params.error || params.error_code || params.error_description) {
        if (headerDesc) headerDesc.textContent = 'Sign-in issue';
        var message = errorDesc || 'This link is invalid or has expired. Request a new link from the extension.';
        var isStateError = errorCode === 'bad_oauth_callback' || (errorDesc && (errorDesc.indexOf('state') !== -1 || errorDesc.indexOf('OAuth') !== -1));
        var hasTokens = !!accessToken;

        // Some providers can still return usable tokens in the hash while Supabase reports a state warning.
        // If tokens are present, complete extension sign-in and show success state.
        if (hasTokens) {
            completeOAuthSignIn(params);
            if (headerDesc) headerDesc.textContent = 'Sign-in successful';
            if (confirmedState) confirmedState.style.display = 'block';
            var openConfirmed = document.getElementById('open-extension-confirmed');
            if (openConfirmed) {
                openConfirmed.addEventListener('click', function(e) {
                    e.preventDefault();
                    try { chrome.runtime.sendMessage({ type: 'OPEN_POPUP' }); } catch (err) {}
                    window.close();
                });
            }
            return;
        }

        if (isStateError) {
            message = 'Google sign-in could not complete (security state was missing or invalid). Add the redirect URL below to Supabase, then try again.';
        }
        var msgEl = document.getElementById('invalid-state-message');
        if (msgEl) msgEl.textContent = message;
        if (invalidText) invalidText.textContent = message;
        if (invalidState) invalidState.style.display = 'block';
        if (isStateError) {
            var fixEl = document.getElementById('invalid-state-fix');
            var urlDisplay = document.getElementById('redirect-url-display');
            var copyBtn = document.getElementById('copy-redirect-url-btn');
            if (fixEl) fixEl.style.display = 'block';
            var redirectUrl = null;
            if (typeof chrome !== 'undefined' && chrome.identity && chrome.identity.getRedirectURL) {
                redirectUrl = chrome.identity.getRedirectURL();
            } else if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
                redirectUrl = 'https://' + chrome.runtime.id + '.chromiumapp.org/';
            }
            if (urlDisplay && redirectUrl) {
                urlDisplay.textContent = redirectUrl;
                if (copyBtn) {
                    copyBtn.onclick = function() {
                        navigator.clipboard.writeText(redirectUrl).then(function() {
                            copyBtn.textContent = 'Copied!';
                            setTimeout(function() { copyBtn.textContent = 'Copy redirect URL'; }, 2000);
                        }).catch(function() {
                            copyBtn.textContent = 'Select and copy the URL above';
                        });
                    };
                }
            }
        }
        return;
    }

    if (type === 'recovery' && accessToken) {
        if (headerDesc) headerDesc.textContent = 'Set a new password';
        if (recoveryForm) recoveryForm.style.display = 'block';

        document.getElementById('open-extension-recovery').addEventListener('click', function(e) {
            e.preventDefault();
            try { chrome.runtime.sendMessage({ type: 'OPEN_POPUP' }); } catch (err) {}
            window.close();
        });

        document.getElementById('submit-btn').addEventListener('click', async function() {
            var newPassword = document.getElementById('new-password').value;
            var confirmPassword = document.getElementById('confirm-password').value;
            var errorEl = document.getElementById('form-error');
            var successEl = document.getElementById('form-success');
            var btn = document.getElementById('submit-btn');
            errorEl.textContent = '';
            successEl.textContent = '';

            if (!newPassword || newPassword.length < 6) {
                errorEl.textContent = 'Password must be at least 6 characters';
                return;
            }
            if (newPassword !== confirmPassword) {
                errorEl.textContent = 'Passwords do not match';
                return;
            }

            btn.disabled = true;
            btn.textContent = 'Updating...';
            try {
                var res = await fetch(CONFIG.SUPABASE_URL + '/auth/v1/user', {
                    method: 'PUT',
                    headers: {
                        'apikey': CONFIG.SUPABASE_ANON_KEY,
                        'Authorization': 'Bearer ' + accessToken,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ password: newPassword })
                });
                var data = await res.json().catch(function() { return {}; });
                if (!res.ok) {
                    throw new Error(data.msg || data.error_description || data.message || 'Failed to update password');
                }
                recoveryForm.style.display = 'none';
                recoverySuccess.style.display = 'block';
            } catch (err) {
                errorEl.textContent = err.message || 'Failed to update password';
            }
            btn.disabled = false;
            btn.textContent = 'Update password';
        });
        return;
    }

    if ((type === 'signup' || type === 'email') && accessToken) {
        completeOAuthSignIn(params);
        if (headerDesc) headerDesc.textContent = 'Email confirmed';
        if (confirmedState) confirmedState.style.display = 'block';
        document.getElementById('open-extension-confirmed').addEventListener('click', function(e) {
            e.preventDefault();
            try { chrome.runtime.sendMessage({ type: 'OPEN_POPUP' }); } catch (err) {}
            window.close();
        });
        return;
    }

    if (accessToken && !params.error) {
        completeOAuthSignIn(params);
        if (headerDesc) headerDesc.textContent = 'Sign-in successful';
        if (confirmedState) confirmedState.style.display = 'block';
        document.getElementById('open-extension-confirmed').addEventListener('click', function(e) {
            e.preventDefault();
            try { chrome.runtime.sendMessage({ type: 'OPEN_POPUP' }); } catch (err) {}
            window.close();
        });
        return;
    }

    if (headerDesc) headerDesc.textContent = 'Link invalid or expired';
    if (invalidState) invalidState.style.display = 'block';
}

function completeOAuthSignIn(params) {
    var accessToken = params.access_token;
    var refreshToken = params.refresh_token;
    var expiresIn = parseInt(params.expires_in, 10) || 3600;
    if (!accessToken || typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return;
    try {
        chrome.runtime.sendMessage({
            type: 'OAUTH_CALLBACK',
            access_token: accessToken,
            refresh_token: refreshToken || null,
            expires_in: expiresIn
        });
    } catch (err) {}
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
} else {
    run();
}
