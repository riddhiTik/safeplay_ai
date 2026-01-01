# 🔍 Debug Checklist - Where to Find Console Logs

## ✅ What You're Seeing (Background Script)

**Location:** `chrome://extensions/` → Your Extension → Click "service worker" link

**Your Logs Show:**
- ✅ Background script loaded
- ✅ Stats being updated
- ✅ `isGamePage: true` (extension knows you're on skribbl.io)
- ✅ `pagesScanned: 1` (monitoring started)

**This means:** Extension is loaded and working! ✅

---

## 🔍 What You Need to Check (Content Script)

**Location:** On skribbl.io page → Press **F12** → **Console tab**

### Step-by-Step:

1. **Go to skribbl.io**
   - Navigate to https://skribbl.io/
   - Join or create a game

2. **Open Page Console**
   - Press **F12** (or right-click → Inspect)
   - Click **Console** tab
   - **Important:** This is different from the background console!

3. **Look for These Logs:**

```
[SafePlayAI] Real-time chat monitor loaded
[SafePlayAI] Initializing for skribbl.io...
[SafePlayAI] skribbl.io detected!
[SafePlayAI] Starting real-time chat monitoring...
[SafePlayAI] Found chat container: ...
[SafePlayAI] ✅ Real-time chat monitoring active
```

4. **Test Detection:**
   - Type in console: `testDetection("what the fuck")`
   - Should return detection results

---

## 🧪 Quick Test Commands

**In the PAGE console (F12 on skribbl.io):**

```javascript
// Check if extension is loaded
typeof window.testDetection !== 'undefined'
// Should return: true

// Test detection
testDetection("what the fuck")
// Should return: [{word: "what the fuck", ...}]

// Check if monitoring is active
// Look for: [SafePlayAI] ✅ Real-time chat monitoring active
```

---

## 🐛 Troubleshooting

### Issue: No content script logs in page console

**Check 1: Extension Errors**
- Go to `chrome://extensions/`
- Find your extension
- Look for red error messages
- Click "Errors" if visible

**Check 2: Content Script Injection**
- In page console, type: `typeof window.testDetection`
- If `undefined`: Content script not injected
- **Fix:** Reload extension and refresh page

**Check 3: Page Context**
- Make sure you're on the **skribbl.io** page
- Not on `chrome://extensions/` or other pages
- Content scripts only run on matching pages

**Check 4: Manifest Permissions**
- Verify `manifest.json` has:
  - `"host_permissions": ["<all_urls>"]`
  - `"content_scripts"` with `"matches": ["<all_urls>"]`

---

## 📊 Summary

| Console Type | Location | What It Shows |
|-------------|----------|--------------|
| **Background** | `chrome://extensions/` → service worker | Extension lifecycle, stats |
| **Content Script** | Page console (F12) | Chat detection, toxic alerts |
| **Popup** | Right-click icon → Inspect popup | Popup UI logs |

---

## ✅ Success Indicators

You'll know it's working when you see in **page console (F12)**:

1. ✅ `[SafePlayAI] Real-time chat monitor loaded`
2. ✅ `[SafePlayAI] skribbl.io detected!`
3. ✅ `[SafePlayAI] ✅ Real-time chat monitoring active`
4. ✅ When you type a toxic message: `[SafePlayAI] 🚨 TOXIC CONTENT DETECTED`

---

## 🎯 Next Steps

1. Open skribbl.io in a new tab
2. Join/create a game
3. Press **F12** to open page console
4. Share the logs you see (or lack thereof)
5. We'll debug from there!
