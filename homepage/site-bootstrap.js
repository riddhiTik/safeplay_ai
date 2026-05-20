/**
 * Web site bootstrap: localStorage-backed chrome.storage + runtime URL helpers.
 * Load before dashboard.js on https://www.sentrypulseai.com
 */
(function () {
  "use strict";

  window.__SAFEPLAY_WEB__ = true;

  function readKey(key) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null) return undefined;
      return JSON.parse(raw);
    } catch (_) {
      return localStorage.getItem(key);
    }
  }

  function writeKey(key, value) {
    if (value === undefined) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  }

  var onChangedListeners = [];

  function notifyStorageChanged(changes) {
    onChangedListeners.forEach(function (cb) {
      try {
        cb(changes, "local");
      } catch (err) {
        console.error("[SafePlaySite] storage.onChanged listener error:", err);
      }
    });
  }

  var storageLocal = {
    get: function (keys, callback) {
      var result = {};
      var list = Array.isArray(keys) ? keys : typeof keys === "object" && keys ? Object.keys(keys) : [keys];
      if (!Array.isArray(keys) && typeof keys === "object" && keys) {
        list.forEach(function (k) {
          var v = readKey(k);
          result[k] = v !== undefined ? v : keys[k];
        });
      } else {
        list.forEach(function (k) {
          var v = readKey(k);
          if (v !== undefined) result[k] = v;
        });
      }
      if (typeof callback === "function") callback(result);
    },
    set: function (items, callback) {
      var changes = {};
      Object.keys(items || {}).forEach(function (k) {
        var oldValue = readKey(k);
        var newValue = items[k];
        writeKey(k, newValue);
        changes[k] = { oldValue: oldValue, newValue: newValue };
      });
      if (typeof callback === "function") callback();
      if (Object.keys(changes).length) notifyStorageChanged(changes);
    },
    remove: function (keys, callback) {
      var list = Array.isArray(keys) ? keys : [keys];
      var changes = {};
      list.forEach(function (k) {
        var oldValue = readKey(k);
        localStorage.removeItem(k);
        changes[k] = { oldValue: oldValue, newValue: undefined };
      });
      if (typeof callback === "function") callback();
      if (Object.keys(changes).length) notifyStorageChanged(changes);
    }
  };

  window.chrome = window.chrome || {};
  window.chrome.storage = window.chrome.storage || {};
  window.chrome.storage.local = storageLocal;
  window.chrome.storage.onChanged = {
    addListener: function (callback) {
      if (typeof callback === "function") onChangedListeners.push(callback);
    },
    removeListener: function (callback) {
      var idx = onChangedListeners.indexOf(callback);
      if (idx !== -1) onChangedListeners.splice(idx, 1);
    }
  };
  window.chrome.runtime = window.chrome.runtime || {
    getURL: function (path) {
      return new URL(path, window.location.origin).href;
    }
  };

  window.SafePlaySite = {
    origin: window.location.origin,
    authCallbackUrl: function () {
      return window.location.origin + "/auth-callback.html";
    },
    resetPasswordUrl: function () {
      return window.location.origin + "/reset-password.html";
    },
    parseOAuthParams: function (searchOrHash) {
      var params = {};
      var str = (searchOrHash || "").replace(/^[?#]/, "");
      if (!str) return params;
      str.split("&").forEach(function (pair) {
        var idx = pair.indexOf("=");
        if (idx === -1) return;
        params[decodeURIComponent(pair.slice(0, idx))] = decodeURIComponent(
          (pair.slice(idx + 1) || "").replace(/\+/g, " ")
        );
      });
      return params;
    },
    saveSessionFromParams: function (params) {
      var token = params.access_token;
      if (!token) return Promise.resolve({ success: false, error: "No access token" });
      var refreshToken = params.refresh_token || null;
      var expiresIn = parseInt(params.expires_in, 10) || 3600;
      return fetch(CONFIG.SUPABASE_URL + "/auth/v1/user", {
        headers: {
          apikey: CONFIG.SUPABASE_ANON_KEY,
          Authorization: "Bearer " + token
        }
      })
        .then(function (res) {
          return res.json().then(function (user) {
            return { res: res, user: user };
          });
        })
        .then(function (out) {
          if (!out.res.ok || !out.user || !out.user.id) {
            return { success: false, error: (out.user && (out.user.msg || out.user.error_description)) || "Failed to load user" };
          }
          var expiresAt = Date.now() + expiresIn * 1000;
          return new Promise(function (resolve) {
            storageLocal.set(
              {
                safeplayai_auth_token: token,
                safeplayai_user: out.user,
                safeplayai_refresh_token: refreshToken,
                safeplayai_session_expires: expiresAt
              },
              function () {
                resolve({ success: true, user: out.user });
              }
            );
          });
        })
        .catch(function (e) {
          return { success: false, error: e.message || "Sign-in failed" };
        });
    },
    ensureVisitorId: function () {
      return new Promise(function (resolve) {
        storageLocal.get(["safeplayai_visitor_id", "safeplayai_auth_token"], function (r) {
          if (r.safeplayai_auth_token) {
            resolve(r.safeplayai_visitor_id || null);
            return;
          }
          if (r.safeplayai_visitor_id) {
            resolve(r.safeplayai_visitor_id);
            return;
          }
          var id = "web_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
          storageLocal.set({ safeplayai_visitor_id: id }, function () {
            resolve(id);
          });
        });
      });
    }
  };
})();
