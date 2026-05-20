// Runs in content script context after fp.umd.min.js. Sets visitor_id for anonymous users.
(function() {
  'use strict';
  console.log('[SentryPulseAI] fingerprint-init.js running');
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
    console.warn('[SentryPulseAI] fingerprint-init: no chrome.storage');
    return;
  }
  chrome.storage.local.get(['safeplayai_visitor_id', 'safeplayai_auth_token'], function(r) {
    if (r.safeplayai_auth_token || (r.safeplayai_visitor_id && String(r.safeplayai_visitor_id).trim())) {
      console.log('[SafePlayAI] fingerprint-init: already have visitor_id or auth');
      return;
    }
    var F = typeof window !== 'undefined' && (window.FingerprintJS || window.Fingerprintjs);
    if (!F || typeof F.load !== 'function') {
      console.warn('[SentryPulseAI] fingerprint-init: FingerprintJS not found on window');
      return;
    }
    F.load().then(function(fp) { return fp.get(); }).then(function(result) {
      if (result && result.visitorId) {
        var vid = String(result.visitorId).trim();
        if (vid) {
          chrome.storage.local.set({ safeplayai_visitor_id: vid });
          console.log('[SentryPulseAI] visitor_id set (FingerprintJS):', vid.substring(0, 12) + '...');
        } else {
          console.warn('[SentryPulseAI] fingerprint-init: visitorId empty');
        }
      } else {
        console.warn('[SentryPulseAI] fingerprint-init: no visitorId in result');
      }
    }).catch(function(e) {
      console.warn('[SentryPulseAI] FingerprintJS get error:', e);
    });
  });
})();
