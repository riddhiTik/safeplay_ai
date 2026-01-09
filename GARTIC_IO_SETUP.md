# Gartic.io Extension Setup & Testing

## Issue Identified

The console logs show the extension is loading but using **old code**:
- ❌ `[SafePlayAI] Initializing for skribbl.io...` (old code)
- ❌ `[SafePlayAI] Not on skribbl.io, monitoring disabled` (old code)

The current code should show:
- ✅ `[SafePlayAI] Universal chat monitor loaded`
- ✅ `[SafePlayAI] Initializing universal chat monitor...`
- ✅ `[SafePlayAI] 🎮 Game detected: Gartic.io`

## Solution: Rebuild Extension

### Step 1: Rebuild the Extension

```bash
cd playsafeai_extension
npm run build
```

Or use the rebuild script:
```bash
cd playsafeai_extension
chmod +x rebuild.sh
./rebuild.sh
```

### Step 2: Reload Extension in Chrome

1. Go to `chrome://extensions/`
2. Find "SafePlayAI - Child Safety Monitor"
3. Click the **🔄 Reload** button
4. Refresh the gartic.io page

### Step 3: Verify It's Working

After reloading, check the console. You should see:
```
[SafePlayAI] Universal chat monitor loaded
[SafePlayAI] Initializing universal chat monitor...
[SafePlayAI] 🎮 Game detected: Gartic.io
[SafePlayAI] 🔍 Searching for chat container...
[SafePlayAI] ✅ Found chat container...
```

## Gartic.io Configuration

### Chat Container Structure
Based on your DOM path:
- Container: `div#answer > div.hi.tory > div.crollElement`
- Messages: `<div class="msg">User3070 hey</div>`
- Format: `"username message"` (space-separated)

### Current Configuration

```javascript
gartic: {
  name: 'Gartic.io',
  urlPatterns: ['gartic.io'],
  chatContainerSelectors: [
    'div#answer div[class*="history"]', // CHAT history container
    'div#answer div[class*="scroll"]',  // CHAT scroll container
    'div#answer div.crollElement',      // CHAT scroll element
    'div#answer',                       // Fallback
    // ... more fallbacks
  ],
  messageStructure: {
    type: 'text-based',
    containerTag: 'div',
    separator: ' ',           // "User3070 hey"
    messageClass: 'msg',      // <div class="msg">
  }
}
```

## Testing

1. **Join a game room** on gartic.io
2. **Open console** (F12)
3. **Check for logs**:
   - Game detection
   - Chat container found
   - Messages extracted
4. **Send a test message** with toxic content (e.g., "fuck you")
5. **Verify**:
   - Message should have red border
   - Message should have light red background
   - Message should show "⚠️ TOXIC" badge

## Troubleshooting

### Extension not loading
- Check `manifest.json` references `content-bundle.js` (not `content.js`)
- Verify `content-bundle.js` exists in the extension folder
- Check for errors in `chrome://extensions/` → Errors

### Chat container not found
- Wait for page to fully load
- Check if you're in a game room (not just the lobby)
- Verify selectors match the actual DOM structure

### Messages not detected
- Check console for extraction logs
- Verify messages are in `<div class="msg">` format
- Check if messages have space separator (username message)
