// Runs in content script context after fp.umd.min.js. Sets visitor_id for anonymous users.
(function() {
  'use strict';
  console.log('[SentryPlusAI] fingerprint-init.js running');
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
    console.warn('[SentryPlusAI] fingerprint-init: no chrome.storage');
    return;
  }
  chrome.storage.local.get(['safeplayai_visitor_id', 'safeplayai_auth_token'], function(r) {
    if (r.safeplayai_auth_token || (r.safeplayai_visitor_id && String(r.safeplayai_visitor_id).trim())) {
      console.log('[SafePlayAI] fingerprint-init: already have visitor_id or auth');
      return;
    }
    var F = typeof window !== 'undefined' && (window.FingerprintJS || window.Fingerprintjs);
    if (!F || typeof F.load !== 'function') {
      console.warn('[SentryPlusAI] fingerprint-init: FingerprintJS not found on window');
      return;
    }
    F.load().then(function(fp) { return fp.get(); }).then(function(result) {
      if (result && result.visitorId) {
        var vid = String(result.visitorId).trim();
        if (vid) {
          chrome.storage.local.set({ safeplayai_visitor_id: vid });
          console.log('[SentryPlusAI] visitor_id set (FingerprintJS):', vid.substring(0, 12) + '...');
        } else {
          console.warn('[SentryPlusAI] fingerprint-init: visitorId empty');
        }
      } else {
        console.warn('[SentryPlusAI] fingerprint-init: no visitorId in result');
      }
    }).catch(function(e) {
      console.warn('[SentryPlusAI] FingerprintJS get error:', e);
    });
  });
})();
