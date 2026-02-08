function run() {
    var hash = window.location.hash || '';
    var params = {};
    hash.replace(/^#/, '').split('&').forEach(function(pair) {
        var idx = pair.indexOf('=');
        if (idx !== -1) {
            params[decodeURIComponent(pair.slice(0, idx))] = decodeURIComponent(pair.slice(idx + 1));
        }
    });
    var accessToken = params.access_token;
    var type = params.type;
    var errorDesc = params.error_description;

    var headerDesc = document.getElementById('header-desc');
    var recoveryForm = document.getElementById('recovery-form');
    var recoverySuccess = document.getElementById('recovery-success');
    var confirmedState = document.getElementById('confirmed-state');
    var invalidState = document.getElementById('invalid-state');
    var invalidText = document.querySelector('#invalid-state .state-message p');

    if (params.error || params.error_code || params.error_description) {
        if (headerDesc) headerDesc.textContent = 'Link invalid or expired';
        if (invalidText) invalidText.textContent = errorDesc || 'This link is invalid or has expired. Request a new link from the extension.';
        if (invalidState) invalidState.style.display = 'block';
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
        if (headerDesc) headerDesc.textContent = 'Email confirmed';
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

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
} else {
    run();
}
