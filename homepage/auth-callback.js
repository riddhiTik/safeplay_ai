(function () {
  "use strict";

  var titleEl = document.getElementById("status-title");
  var descEl = document.getElementById("status-desc");
  var errorEl = document.getElementById("status-error");
  var backLink = document.getElementById("back-link");

  function fail(msg) {
    if (titleEl) titleEl.textContent = "Sign-in failed";
    if (descEl) descEl.textContent = "We could not complete your login.";
    if (errorEl) {
      errorEl.style.display = "block";
      errorEl.textContent = msg || "Unknown error";
    }
    if (backLink) backLink.style.display = "inline-flex";
  }

  var hashParams = SafePlaySite.parseOAuthParams(window.location.hash);
  var queryParams = SafePlaySite.parseOAuthParams(window.location.search);
  var params = Object.assign({}, queryParams, hashParams);

  if (params.error || params.error_description) {
    fail(params.error_description || params.error);
    return;
  }

  SafePlaySite.saveSessionFromParams(params).then(function (result) {
    if (result.success) {
      window.location.replace("dashboard.html");
      return;
    }
    fail(result.error || "Could not save session");
  });
})();
