# 🎮 SafePlayAI - skribbl.io Setup Guide

## Quick Start

### 1. Install the Extension

1. Open Chrome and go to `chrome://extensions/`
2. Enable **"Developer mode"** (toggle in top-right)
3. Click **"Load unpacked"**
4. Select: `/Users/siddhantgupta/code/safeplay_ai/playsafeai_extension`
5. Extension should appear with SafePlayAI icon

### 2. Test on skribbl.io

1. Navigate to: https://skribbl.io/
2. Join or create a game
3. The extension will automatically:
   - Detect you're on skribbl.io
   - Find the chat container
   - Start monitoring chat in real-time

### 3. How It Works

**Real-time Monitoring:**
- Uses `MutationObserver` to watch for new chat messages
- Detects messages as they appear (no delay)
- Processes each message only once (deduplication)

**Toxicity Detection:**
- Scans for profanity, threats, bullying, gaming toxicity
- Highlights toxic messages on the page (red border)
- Shows browser notifications
- Updates incident counter in popup

**Chat Container Detection:**
- Automatically finds chat container using multiple strategies
- Works with skribbl.io's dynamic chat structure
- Adapts to page changes/navigation

## Features

✅ **Real-time Detection** - No polling, instant detection
✅ **Visual Indicators** - Toxic messages highlighted on page
✅ **Browser Notifications** - Alerts when toxicity detected
✅ **Deduplication** - Won't flag same message twice
✅ **Auto-recovery** - Restarts monitoring on page navigation
✅ **Stats Tracking** - Counts incidents and pages scanned

## Testing

### Console Commands

Open browser console (F12) and try:

```javascript
// Test detection on specific text
testDetection("fuck you noob")

// Simulate an incident
simulateIncident("you suck at this game")

// Reset stats
resetStats()

// Restart monitoring (if chat not detected)
restartMonitoring()
```

### Manual Testing

1. Join a skribbl.io game
2. Type a toxic message in chat (e.g., "fuck you")
3. Watch for:
   - Console log: `[SafePlayAI] 🚨 TOXIC CONTENT DETECTED`
   - Message highlighted with red border
   - Browser notification
   - Popup counter increases

## Troubleshooting

### Chat Not Detected

If chat monitoring doesn't start:

1. Check console for errors
2. Run `restartMonitoring()` in console
3. Verify you're in an active game (chat must be visible)
4. Refresh the page

### Messages Not Being Detected

1. Check if chat container is found (console log)
2. Verify messages are appearing in chat
3. Try `restartMonitoring()` to reset
4. Check if messages are in iframe (may need additional handling)

### Performance Issues

- Extension uses minimal resources
- MutationObserver is efficient
- Only processes new messages
- If issues occur, check console for errors

## Technical Details

**Chat Detection Strategy:**
1. Tries common selectors (`#chat`, `.chat`, etc.)
2. Searches for chat-like content patterns
3. Looks for message containers
4. Falls back to text node extraction

**Message Processing:**
- Each message is hashed for deduplication
- Only new messages are checked
- Toxic messages are highlighted visually
- Notifications sent to background script

**Monitoring:**
- Starts automatically on skribbl.io
- Handles page navigation (SPA)
- Recovers from errors gracefully
- Logs all activity to console

## Next Steps

- Test on multiple skribbl.io games
- Verify detection accuracy
- Adjust toxicity word list if needed
- Add more game sites (Roblox, etc.)
