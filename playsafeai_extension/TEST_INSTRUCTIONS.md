# Gartic.io Testing Instructions

## Quick Test Checklist

### 1. Reload Extension
- Go to `chrome://extensions/`
- Find "SafePlayAI - Child Safety Monitor"
- Click the **reload button** (circular arrow icon)

### 2. Navigate to Gartic.io
- Open a new tab
- Go to `https://gartic.io/room`
- Join a room (or create one)

### 3. Check Console Logs
Open Developer Console (F12 or Cmd+Option+I) and look for:

**Expected Initial Logs:**
```
[SafePlayAI] Universal chat monitor loaded
[SafePlayAI] 🎮 Detected game: Gartic.io
[SafePlayAI] Starting chat monitoring for Gartic.io...
[SafePlayAI] 🔍 Searching for chat container...
[SafePlayAI] ✅ Found chat container by messageClass: X messages found
[SafePlayAI] 📊 Chat container verified: X messages found
[SafePlayAI] 🔍 Found X elements with class="msg"
[SafePlayAI] ✅✅✅ NEW CHAT MESSAGE DETECTED ✅✅✅: "username message"
[SafePlayAI] 📍 Observing container: [object HTMLDivElement]
[SafePlayAI] ✅ Real-time chat monitoring active
```

**When New Messages Appear:**
```
[SafePlayAI] 🆕 Detected new message element added: "username message"
[SafePlayAI] 📨📨📨 NEW MESSAGE DETECTED VIA MUTATION 📨📨📨: "username message"
```

**For Toxic Messages:**
```
[SafePlayAI] 🚨🚨🚨 TOXIC CONTENT DETECTED! 🚨🚨🚨
[SafePlayAI] Message: username fuck you
[SafePlayAI] Detected: fuck
[SafePlayAI] 🎨 Flagging toxic message in DOM...
[SafePlayAI] ✅✅✅ Toxic message flagged in DOM! ✅✅✅
```

### 4. Test Scenarios

#### Test 1: Existing Messages
- After joining a room, check if existing messages are detected
- Look for logs showing "Found X existing user messages to process"

#### Test 2: New Messages
- Type a message in the chat (e.g., "hello")
- Check console for "📨📨📨 NEW MESSAGE DETECTED"
- Verify the message appears in logs

#### Test 3: Toxic Messages
- Type a toxic message (e.g., "fuck you" or "wth")
- Check console for "🚨🚨🚨 TOXIC CONTENT DETECTED!"
- **Visual Check:** The message should have:
  - Red border (2px solid #f44336)
  - Light red background (#ffebee)
  - "⚠️ TOXIC" badge in top-right corner

#### Test 4: System Messages
- Wait for system messages like "hit!" or "The answer was:"
- These should be filtered out (not flagged)
- Look for "⏭️ Filtered system message" logs

### 5. Troubleshooting

**If messages aren't detected:**
1. Check if container is found: Look for "✅ Found chat container"
2. If you see "⚠️ Using document.body as chat container (fallback)":
   - The container selector isn't working
   - Check if `div.scrollElements` exists on the page
   - Open Elements tab and search for "scrollElements"

**If new messages aren't detected:**
1. Check MutationObserver is active: Look for "✅ Real-time chat monitoring active"
2. Check periodic backup: Should see logs every 1 second
3. Verify container: Check "📍 Observing container" log

**If toxic messages aren't flagged:**
1. Check detection logs: Should see "🚨🚨🚨 TOXIC CONTENT DETECTED!"
2. Check DOM flagging: Should see "🎨 Flagging toxic message in DOM..."
3. Inspect element: Right-click message → Inspect → Check for:
   - `class="safeplayai-toxic-flagged"`
   - Red border style
   - Badge element with "⚠️ TOXIC"

### 6. Manual Test Script

If you want to test the logic manually, you can inject this script in the console:

```javascript
// Copy and paste this into the browser console on gartic.io/room
(function() {
  const container = document.querySelector('div.scrollElements') || 
                    document.querySelector('div[class*="scrollElements"]');
  if (!container) {
    console.log('❌ Container not found');
    return;
  }
  
  const messages = Array.from(container.querySelectorAll('.msg'));
  console.log(`Found ${messages.length} messages`);
  
  messages.forEach((msg, i) => {
    const strong = msg.querySelector('strong');
    const username = strong ? strong.textContent : '';
    const text = msg.textContent.trim();
    console.log(`${i + 1}. ${username}: "${text}"`);
  });
})();
```

## Expected Behavior Summary

✅ **Container Detection:** Should find `div.scrollElements` or parent with most `.msg` elements
✅ **Message Extraction:** Should extract username from `<strong>` and message text after it
✅ **System Message Filtering:** Should filter out "hit!", "The answer was:", etc.
✅ **New Message Detection:** Should detect via MutationObserver when new `div.msg` is added
✅ **Toxic Detection:** Should detect words like "fuck", "wth", "shit", etc.
✅ **DOM Flagging:** Should add red border, background, and badge to toxic messages
✅ **Periodic Backup:** Should check every 1 second for missed messages

## Current Configuration

- **Container Selectors:** `div.scrollElements`, `div[class*="scrollElements"]`, `div#answer`
- **Message Class:** `msg`
- **Username Selector:** `strong`
- **Message Type:** `structured`
- **System Patterns:** `hit!`, `turn of`, `the answer was`, `interval`, etc.
