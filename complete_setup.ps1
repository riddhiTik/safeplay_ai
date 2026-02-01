# Complete SafePlayAI Email Notifications Setup
# This script automates the entire setup process

$SUPABASE_ACCESS_TOKEN = "sbp_790b2a6289c0bcecea3ff186ce70672cec6bec9a"
$PROJECT_REF = "rfckejeoneliaxzsoffp"
$RESEND_API_KEY = "re_7vY4LeCN_A2dxDbGz6d7nNV7xtDSvvsju"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "SafePlayAI Complete Setup" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Check/Install Supabase CLI
Write-Host "Step 1: Checking Supabase CLI..." -ForegroundColor Cyan
$cliInstalled = $false
try {
    $version = supabase --version 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  ✓ Supabase CLI found" -ForegroundColor Green
        $cliInstalled = $true
    }
} catch {
    $cliInstalled = $false
}

if (-not $cliInstalled) {
    Write-Host "  ✗ Supabase CLI not found" -ForegroundColor Red
    Write-Host "  Installing Supabase CLI..." -ForegroundColor Yellow
    npm install -g supabase
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  ✗ Failed to install. Please run: npm install -g supabase" -ForegroundColor Red
        exit 1
    }
    Write-Host "  ✓ Supabase CLI installed" -ForegroundColor Green
}

Write-Host ""
Write-Host "Step 2: Setting up authentication..." -ForegroundColor Cyan
$env:SUPABASE_ACCESS_TOKEN = $SUPABASE_ACCESS_TOKEN

Write-Host "  Attempting to link project..." -ForegroundColor Yellow
Write-Host "  You may be prompted for your database password." -ForegroundColor Yellow
Write-Host "  Get it from: Supabase Dashboard - Settings - Database" -ForegroundColor White
Write-Host ""

# Try to link (non-interactive if possible)
$linkResult = supabase link --project-ref $PROJECT_REF 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "  ✓ Project linked successfully" -ForegroundColor Green
} else {
    Write-Host "  ⚠ Project linking may require database password" -ForegroundColor Yellow
    Write-Host "  Please run manually: supabase link --project-ref $PROJECT_REF" -ForegroundColor White
}

Write-Host ""
Write-Host "Step 3: Setting secrets..." -ForegroundColor Cyan

# Set secrets using CLI
Write-Host "  Setting RESEND_API_KEY..." -ForegroundColor Yellow
supabase secrets set RESEND_API_KEY=$RESEND_API_KEY 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Host "    ✓ RESEND_API_KEY set" -ForegroundColor Green
} else {
    Write-Host "    ✗ Failed (may need to link project first)" -ForegroundColor Red
}

Write-Host "  Setting FROM_EMAIL..." -ForegroundColor Yellow
supabase secrets set FROM_EMAIL=onboarding@resend.dev 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Host "    ✓ FROM_EMAIL set" -ForegroundColor Green
} else {
    Write-Host "    ✗ Failed" -ForegroundColor Red
}

Write-Host "  Setting SUPABASE_URL..." -ForegroundColor Yellow
supabase secrets set SUPABASE_URL=https://$PROJECT_REF.supabase.co 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Host "    ✓ SUPABASE_URL set" -ForegroundColor Green
} else {
    Write-Host "    ✗ Failed" -ForegroundColor Red
}

Write-Host ""
Write-Host "  ⚠ You need to set SUPABASE_SERVICE_ROLE_KEY:" -ForegroundColor Yellow
Write-Host "    Get from: Supabase Dashboard - Settings - API - service_role" -ForegroundColor White
Write-Host "    Run: supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your_key" -ForegroundColor White

Write-Host ""
Write-Host "Step 4: Deploying functions..." -ForegroundColor Cyan

# Check if function directories exist
if (Test-Path "supabase\functions\daily-digest") {
    Write-Host "  Deploying daily-digest..." -ForegroundColor Yellow
    supabase functions deploy daily-digest 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "    ✓ daily-digest deployed" -ForegroundColor Green
    } else {
        Write-Host "    ✗ Failed to deploy daily-digest" -ForegroundColor Red
    }
} else {
    Write-Host "  ✗ Function directory not found: supabase\functions\daily-digest" -ForegroundColor Red
}

if (Test-Path "supabase\functions\realtime-alert") {
    Write-Host "  Deploying realtime-alert..." -ForegroundColor Yellow
    supabase functions deploy realtime-alert 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "    ✓ realtime-alert deployed" -ForegroundColor Green
    } else {
        Write-Host "    ✗ Failed to deploy realtime-alert" -ForegroundColor Red
    }
} else {
    Write-Host "  ✗ Function directory not found: supabase\functions\realtime-alert" -ForegroundColor Red
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Setup Summary" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Remaining steps:" -ForegroundColor Yellow
Write-Host "  1. Set SUPABASE_SERVICE_ROLE_KEY (if not done)" -ForegroundColor White
Write-Host "  2. Set up cron job (see supabase/migrations/setup_daily_digest_cron.sql)" -ForegroundColor White
Write-Host "  3. Test the functions" -ForegroundColor White
Write-Host ""
