# Simple SafePlayAI Development Server Startup
Write-Host "🚀 Starting SafePlayAI Development Server" -ForegroundColor Green

# Navigate to parent-app directory
Set-Location "parent-app"

# Install dependencies if needed
if (-not (Test-Path "node_modules")) {
    Write-Host "📦 Installing dependencies..." -ForegroundColor Blue
    npm install
}

# Create .env file if it doesn't exist
if (-not (Test-Path ".env")) {
    Write-Host "📝 Creating .env file..." -ForegroundColor Blue
    $envContent = "VITE_SUPABASE_URL=https://fkriutxzvkahljyrovvh.supabase.co`nVITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY`nVITE_BACKEND_URL=https://safeplayai-backend-v83k.onrender.com`nVITE_DEV_MODE=true"
    $envContent | Out-File -FilePath ".env" -Encoding UTF8
    Write-Host "✅ .env file created" -ForegroundColor Green
}

# Start development server
Write-Host "🚀 Starting server at http://localhost:5173" -ForegroundColor Cyan
npm run dev 