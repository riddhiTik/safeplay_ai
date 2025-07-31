# Restart Development Server Script
# This script will stop any running dev servers and restart them fresh

Write-Host "🔄 Restarting SafePlayAI Development Server..." -ForegroundColor Yellow

# Kill any existing Node.js processes (optional - be careful with this)
Write-Host "Stopping any existing Node.js processes..." -ForegroundColor Cyan
taskkill /f /im node.exe 2>$null

# Navigate to parent-app directory
Write-Host "Navigating to parent-app directory..." -ForegroundColor Cyan
Set-Location "parent-app"

# Clear npm cache
Write-Host "Clearing npm cache..." -ForegroundColor Cyan
npm cache clean --force

# Clear node_modules and reinstall (optional - uncomment if needed)
# Write-Host "Removing node_modules..." -ForegroundColor Cyan
# Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
# Write-Host "Reinstalling dependencies..." -ForegroundColor Cyan
# npm install

# Start the development server
Write-Host "Starting development server..." -ForegroundColor Green
npm run dev

Write-Host "✅ Development server should now be running at http://localhost:5173" -ForegroundColor Green
Write-Host "If you see any errors, please report them." -ForegroundColor Yellow 