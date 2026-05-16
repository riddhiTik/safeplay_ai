// SafePlayAI Admin Dashboard – plan pricing (admin only)
const SUPABASE_URL = CONFIG.SUPABASE_URL;
const SUPABASE_ANON_KEY = CONFIG.SUPABASE_ANON_KEY;

let currentUser = null;
let authToken = null;
let isAdmin = false;
let subscriptionPlans = [];

async function loadAuthState() {
    return new Promise((resolve) => {
        chrome.storage.local.get([
            'safeplayai_auth_token',
            'safeplayai_user',
            'safeplayai_refresh_token',
            'safeplayai_session_expires'
        ], async (result) => {
            if (result.safeplayai_auth_token && result.safeplayai_user) {
                const expiresAt = result.safeplayai_session_expires || 0;
                if (expiresAt > Date.now()) {
                    authToken = result.safeplayai_auth_token;
                    currentUser = result.safeplayai_user;
                } else if (result.safeplayai_refresh_token) {
                    const refreshed = await refreshAuthToken(result.safeplayai_refresh_token);
                    if (!refreshed) await clearAuthState();
                } else {
                    await clearAuthState();
                }
            }
            resolve();
        });
    });
}

async function refreshAuthToken(refreshToken) {
    try {
        const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
            method: 'POST',
            headers: { 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: refreshToken })
        });
        const data = await response.json();
        if (response.ok && data.access_token) {
            authToken = data.access_token;
            currentUser = data.user;
            await saveAuthState(authToken, currentUser, data.refresh_token || refreshToken, Date.now() + (365 * 24 * 60 * 60 * 1000));
            return true;
        }
        return false;
    } catch (e) {
        return false;
    }
}

function saveAuthState(token, user, refreshToken, expiresAt) {
    return new Promise((resolve) => {
        chrome.storage.local.set({
            safeplayai_auth_token: token,
            safeplayai_user: user,
            safeplayai_refresh_token: refreshToken || null,
            safeplayai_session_expires: expiresAt || (Date.now() + (365 * 24 * 60 * 60 * 1000))
        }, resolve);
    });
}

async function clearAuthState() {
    authToken = null;
    currentUser = null;
    return new Promise((resolve) => {
        chrome.storage.local.remove([
            'safeplayai_auth_token',
            'safeplayai_user',
            'safeplayai_refresh_token',
            'safeplayai_session_expires'
        ], resolve);
    });
}

async function signIn(email, password) {
    try {
        const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
            method: 'POST',
            headers: { 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await response.json();
        if (!response.ok) {
            const msg = (data.error_description || data.message || '').toLowerCase();
            if (msg.indexOf('email not confirmed') !== -1) {
                return { success: false, error: 'Please confirm your email first.' };
            }
            return { success: false, error: data.error_description || data.message || 'Login failed' };
        }
        if (data.user) {
            authToken = data.access_token;
            currentUser = data.user;
            await saveAuthState(authToken, currentUser, data.refresh_token, Date.now() + (365 * 24 * 60 * 60 * 1000));
            return { success: true, user: currentUser };
        }
        return { success: false, error: 'Login failed.' };
    } catch (e) {
        return { success: false, error: e.message };
    }
}

async function signOut() {
    try {
        if (authToken) {
            await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
                method: 'POST',
                headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${authToken}`, 'Content-Type': 'application/json' }
            });
        }
    } catch (e) {}
    await clearAuthState();
    currentUser = null;
    authToken = null;
    updateUI();
}

async function fetchIsAdmin() {
    if (!currentUser || !authToken) return false;
    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/get-is-admin`, {
            headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${authToken}` }
        });
        if (!res.ok) return false;
        const data = await res.json().catch(() => ({}));
        isAdmin = !!data.is_admin;
        return isAdmin;
    } catch (e) {
        return false;
    }
}

async function fetchSubscriptionPlans() {
    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/get-subscription-plans`, {
            headers: { 'apikey': SUPABASE_ANON_KEY }
        });
        const data = await res.json().catch(() => ({}));
        subscriptionPlans = (data.plans && Array.isArray(data.plans)) ? data.plans : [];
        return subscriptionPlans;
    } catch (e) {
        return [];
    }
}

function loadAdminPlansForm() {
    const monthlyPlan = subscriptionPlans.find(function (p) { return p.plan_key === 'monthly'; });
    const yearlyPlan = subscriptionPlans.find(function (p) { return p.plan_key === 'yearly'; });
    const monthlyCents = document.getElementById('admin-monthly-cents');
    const monthlyStripeId = document.getElementById('admin-monthly-stripe-id');
    const yearlyCents = document.getElementById('admin-yearly-cents');
    const yearlyStripeId = document.getElementById('admin-yearly-stripe-id');
    if (monthlyCents) monthlyCents.value = (monthlyPlan && monthlyPlan.price_cents != null) ? String(monthlyPlan.price_cents) : '';
    if (monthlyStripeId) monthlyStripeId.value = (monthlyPlan && monthlyPlan.stripe_price_id) ? monthlyPlan.stripe_price_id : '';
    if (yearlyCents) yearlyCents.value = (yearlyPlan && yearlyPlan.price_cents != null) ? String(yearlyPlan.price_cents) : '';
    if (yearlyStripeId) yearlyStripeId.value = (yearlyPlan && yearlyPlan.stripe_price_id) ? yearlyPlan.stripe_price_id : '';
}

async function saveAdminPlan(planKey) {
    const centsEl = planKey === 'monthly' ? document.getElementById('admin-monthly-cents') : document.getElementById('admin-yearly-cents');
    const stripeEl = planKey === 'monthly' ? document.getElementById('admin-monthly-stripe-id') : document.getElementById('admin-yearly-stripe-id');
    const msgEl = document.getElementById('admin-message');
    const priceCents = centsEl && centsEl.value !== '' ? parseInt(centsEl.value, 10) : undefined;
    const stripePriceId = stripeEl ? stripeEl.value.trim() : '';
    const body = { plan_key: planKey };
    if (priceCents !== undefined && !isNaN(priceCents)) body.price_cents = priceCents;
    if (stripePriceId !== undefined) body.stripe_price_id = stripePriceId;
    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-update-plan-pricing`, {
            method: 'POST',
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
        });
        const data = await res.json().catch(() => ({}));
        if (msgEl) msgEl.textContent = res.ok ? 'Saved.' : (data.error || 'Failed to save');
        if (res.ok) {
            await fetchSubscriptionPlans();
            loadAdminPlansForm();
        }
    } catch (e) {
        if (msgEl) msgEl.textContent = e.message || 'Request failed';
    }
}

function readToxicityAlgoStorageValue(v) {
    if (v === 'v1' || v === '1' || v === 'hybrid' || v === 'original') return 'v1';
    if (v === 'v2' || v === '2' || v === 'semantic-v2') return 'v2';
    return 'v2';
}

function loadAdminToxicityAlgoForm() {
    var sel = document.getElementById('admin-toxicity-algo');
    if (!sel || !chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.get(['safeplayai_toxicity_algorithm_version'], function (r) {
        sel.value = readToxicityAlgoStorageValue(r.safeplayai_toxicity_algorithm_version);
    });
}

function openParentDashboard() {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
}

function updateUI() {
    const authContainer = document.getElementById('auth-container');
    const accessDenied = document.getElementById('access-denied');
    const adminContent = document.getElementById('admin-content');

    if (!currentUser || !authToken) {
        authContainer.classList.add('active');
        accessDenied.style.display = 'none';
        adminContent.classList.remove('active');
        return;
    }

    authContainer.classList.remove('active');
    fetchIsAdmin().then(function () {
        if (!isAdmin) {
            accessDenied.style.display = 'block';
            adminContent.classList.remove('active');
        } else {
            accessDenied.style.display = 'none';
            adminContent.classList.add('active');
            const emailEl = document.getElementById('admin-user-email');
            if (emailEl) emailEl.textContent = currentUser.email || 'User';
            fetchSubscriptionPlans().then(loadAdminPlansForm);
            loadAdminToxicityAlgoForm();
        }
    });
}

document.addEventListener('DOMContentLoaded', async function () {
    await loadAuthState();
    updateUI();

    document.getElementById('open-parent-dashboard').addEventListener('click', function (e) {
        e.preventDefault();
        openParentDashboard();
    });
    document.getElementById('open-parent-dashboard-2').addEventListener('click', function (e) {
        e.preventDefault();
        openParentDashboard();
    });
    document.getElementById('admin-open-parent').addEventListener('click', function (e) {
        e.preventDefault();
        openParentDashboard();
    });

    document.getElementById('login-btn').addEventListener('click', async function () {
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        const errorEl = document.getElementById('login-error');
        errorEl.textContent = '';
        if (!email || !password) {
            errorEl.textContent = 'Enter email and password';
            return;
        }
        this.disabled = true;
        this.textContent = 'Logging in...';
        const result = await signIn(email, password);
        this.disabled = false;
        this.textContent = 'Login';
        if (result.success) {
            updateUI();
        } else {
            errorEl.textContent = result.error || 'Login failed';
        }
    });

    document.getElementById('admin-logout').addEventListener('click', function () {
        signOut();
    });

    document.getElementById('admin-save-monthly').addEventListener('click', function () {
        saveAdminPlan('monthly');
    });
    document.getElementById('admin-save-yearly').addEventListener('click', function () {
        saveAdminPlan('yearly');
    });

    var saveToxBtn = document.getElementById('admin-save-toxicity-algo');
    if (saveToxBtn) {
        saveToxBtn.addEventListener('click', function () {
            var sel = document.getElementById('admin-toxicity-algo');
            var msg = document.getElementById('admin-toxicity-msg');
            var val = (sel && sel.value === 'v2') ? 'v2' : 'v1';
            chrome.storage.local.set({ safeplayai_toxicity_algorithm_version: val }, function () {
                if (msg) {
                    msg.textContent = 'Saved. Open or reload monitored tabs so the content script reloads with the new engine.';
                }
            });
        });
    }
});
