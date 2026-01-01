#!/bin/bash

# SafePlayAI - Start Backend and Frontend Servers

echo "🚀 Starting SafePlayAI Servers..."

# Activate virtual environment
source venv/bin/activate

# Start backend server in background
echo "📡 Starting backend server on port 5000..."
python backend_server.py &
BACKEND_PID=$!

# Wait a moment for backend to start
sleep 2

# Start test page server in background
echo "🌐 Starting test page server on port 8080..."
cd playsafeai_extension
python3 -m http.server 8080 &
FRONTEND_PID=$!
cd ..

echo ""
echo "✅ Servers started!"
echo "   Backend API: http://localhost:5000"
echo "   Test Page: http://localhost:8080/test-page.html"
echo ""
echo "Press Ctrl+C to stop all servers"
echo ""

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Stopping servers..."
    kill $BACKEND_PID 2>/dev/null
    kill $FRONTEND_PID 2>/dev/null
    exit
}

# Trap Ctrl+C
trap cleanup SIGINT SIGTERM

# Wait for processes
wait



