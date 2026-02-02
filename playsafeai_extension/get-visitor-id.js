(function() {
  function run() {
    var F = window.FingerprintJS || window.Fingerprintjs;
    if (!F || typeof F.load !== 'function') {
      setTimeout(run, 50);
      return;
    }
    F.load().then(function(fp) { return fp.get(); }).then(function(r) {
      window.postMessage({ type: 'SAFEPLAYAI_VISITOR_ID', visitorId: (r && r.visitorId) ? r.visitorId : null }, '*');
    }).catch(function(e) {
      window.postMessage({ type: 'SAFEPLAYAI_VISITOR_ID', visitorId: null }, '*');
    });
  }
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run);
})();
