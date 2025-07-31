# SafePlayAI Development Environment Startup Script
# This script fixes the PowerShell command issues and starts the development server

Write-Host "🚀 Starting SafePlayAI Development Environment" -ForegroundColor Green
Write-Host "================================================" -ForegroundColor Green

# Check if we're in the right directory
if (-not (Test-Path "parent-app")) {
    Write-Host "❌ Error: parent-app directory not found!" -ForegroundColor Red
    Write-Host "Please run this script from the SafePlayAI root directory." -ForegroundColor Yellow
    exit 1
}

# Check if Node.js is installed
try {
    $nodeVersion = node --version
    Write-Host "✅ Node.js version: $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Error: Node.js is not installed!" -ForegroundColor Red
    Write-Host "Please install Node.js from https://nodejs.org/" -ForegroundColor Yellow
    exit 1
}

# Check if npm is installed
try {
    $npmVersion = npm --version
    Write-Host "✅ npm version: $npmVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Error: npm is not installed!" -ForegroundColor Red
    exit 1
}

# Navigate to parent-app directory
Write-Host "📁 Navigating to parent-app directory..." -ForegroundColor Blue
Set-Location "parent-app"

# Check if package.json exists
if (-not (Test-Path "package.json")) {
    Write-Host "❌ Error: package.json not found in parent-app directory!" -ForegroundColor Red
    exit 1
}

# Check if node_modules exists, if not install dependencies
if (-not (Test-Path "node_modules")) {
    Write-Host "📦 Installing dependencies..." -ForegroundColor Blue
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ Error: Failed to install dependencies!" -ForegroundColor Red
        exit 1
    }
    Write-Host "✅ Dependencies installed successfully!" -ForegroundColor Green
} else {
    Write-Host "✅ Dependencies already installed" -ForegroundColor Green
}

# Check if .env file exists, if not create from example
if (-not (Test-Path ".env")) {
    Write-Host "📝 Creating .env file from example..." -ForegroundColor Blue
    if (Test-Path "env.example") {
        Copy-Item "env.example" ".env"
        Write-Host "✅ .env file created from example" -ForegroundColor Green
        Write-Host "⚠️ Please update the .env file with your actual API keys!" -ForegroundColor Yellow
    } else {
        Write-Host "⚠️ Warning: No env.example file found. Creating basic .env file..." -ForegroundColor Yellow
        $envContent = @"
# Supabase Configuration
VITE_SUPABASE_URL=https://fkriutxzvkahljyrovvh.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY

# Stripe Configuration (Test Keys)
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_publishable_key_here

# Backend API URL
VITE_BACKEND_URL=https://safeplayai-backend-v83k.onrender.com

# Development Settings
VITE_DEV_MODE=true
VITE_ENABLE_MOCK_DATA=true
"@
        $envContent | Out-File -FilePath ".env" -Encoding UTF8
        Write-Host "✅ Basic .env file created" -ForegroundColor Green
        Write-Host "⚠️ Please update the .env file with your actual API keys!" -ForegroundColor Yellow
    }
} else {
    Write-Host "✅ .env file already exists" -ForegroundColor Green
}

# Start the development server
Write-Host "🚀 Starting development server..." -ForegroundColor Blue
Write-Host "The app will be available at: http://localhost:5173" -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop the server" -ForegroundColor Yellow
Write-Host ""

try {
    npm run dev
} catch {
    Write-Host "❌ Error: Failed to start development server!" -ForegroundColor Red
    Write-Host "Error details: $_" -ForegroundColor Red
    exit 1
} 