# 🚀 SafePlayAI - Server Start Commands

## Quick Start (All Servers)

### Option 1: Use the startup script
```bash
cd /Users/siddhantgupta/code/safeplay_ai
./start_servers.sh
```

### Option 2: Start individually in separate terminals

**Terminal 1 - Backend Server:**
```bash
cd /Users/siddhantgupta/code/safeplay_ai
source venv/bin/activate
python backend_server.py
```

**Terminal 2 - Test Page Server:**
```bash
cd /Users/siddhantgupta/code/safeplay_ai/playsafeai_extension
python3 -m http.server 8080
```

## Individual Commands

### Backend Server Only
```bash
cd /Users/siddhantgupta/code/safeplay_ai
source venv/bin/activate
python backend_server.py
```
- **URL**: http://localhost:5000
- **Health Check**: http://localhost:5000/api/health

### Test Page Server Only
```bash
cd /Users/siddhantgupta/code/safeplay_ai/playsafeai_extension
python3 -m http.server 8080
```
- **URL**: http://localhost:8080/test-page.html

## Verify Servers Are Running

```bash
# Check backend
curl http://localhost:5000/api/health

# Check test page
curl http://localhost:8080/test-page.html
```

## Stop Servers

Press `Ctrl+C` in the terminal where servers are running, or:

```bash
# Kill backend (port 5000)
lsof -ti:5000 | xargs kill

# Kill test page server (port 8080)
lsof -ti:8080 | xargs kill
```



