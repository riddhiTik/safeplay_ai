# SafePlayAI Setup with Supabase Access Token
# This script helps set up email notifications using your Supabase access token

$SUPABASE_ACCESS_TOKEN = "sbp_790b2a6289c0bcecea3ff186ce70672cec6bec9a"
$PROJECT_REF = "rfckejeoneliaxzsoffp"
$RESEND_API_KEY = "re_7vY4LeCN_A2dxDbGz6d7nNV7xtDSvvsju"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "SafePlayAI Email Notifications Setup" -ForegroundColor Cyan
Write-Host "Using Supabase Access Token" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if Supabase CLI is installed
Write-Host "Checking Supabase CLI..." -ForegroundColor Yellow
try {
    $version = supabase --version 2>&1
    Write-Host "✓ Supabase CLI found" -ForegroundColor Green
} catch {
    Write-Host "✗ Supabase CLI not found!" -ForegroundColor Red
    Write-Host ""
    Write-Host "Installing Supabase CLI..." -ForegroundColor Yellow
    npm install -g supabase
    if ($LASTEXITCODE -ne 0) {
        Write-Host "✗ Failed to install Supabase CLI" -ForegroundColor Red
        exit 1
    }
    Write-Host "✓ Supabase CLI installed" -ForegroundColor Green
}

Write-Host ""
Write-Host "Step 1: Authenticating with Supabase..." -ForegroundColor Cyan

# Set access token as environment variable for Supabase CLI
$env:SUPABASE_ACCESS_TOKEN = $SUPABASE_ACCESS_TOKEN

# Try to login with access token
Write-Host "  Attempting to link project..." -ForegroundColor Yellow

# Link project (this might prompt for database password)
Write-Host "  Run this command manually:" -ForegroundColor Yellow
Write-Host "    supabase link --project-ref $PROJECT_REF" -ForegroundColor White
Write-Host ""
$link = Read-Host "  Have you linked the project? (y/n)"
if ($link -ne "y") {
    Write-Host "  Please run: supabase link --project-ref $PROJECT_REF" -ForegroundColor Yellow
    Write-Host "  You may need your database password from Supabase Dashboard" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "Step 2: Setting Supabase Secrets..." -ForegroundColor Cyan
Write-Host ""

# Set secrets using Supabase CLI
Write-Host "  Setting RESEND_API_KEY..." -ForegroundColor Yellow
supabase secrets set RESEND_API_KEY=$RESEND_API_KEY
if ($LASTEXITCODE -eq 0) {
    Write-Host "    ✓ RESEND_API_KEY set" -ForegroundColor Green
} else {
    Write-Host "    ✗ Failed" -ForegroundColor Red
}

Write-Host "  Setting FROM_EMAIL..." -ForegroundColor Yellow
supabase secrets set FROM_EMAIL=onboarding@resend.dev
if ($LASTEXITCODE -eq 0) {
    Write-Host "    ✓ FROM_EMAIL set" -ForegroundColor Green
} else {
    Write-Host "    ✗ Failed" -ForegroundColor Red
}

Write-Host "  Setting SUPABASE_URL..." -ForegroundColor Yellow
supabase secrets set SUPABASE_URL=https://$PROJECT_REF.supabase.co
if ($LASTEXITCODE -eq 0) {
    Write-Host "    ✓ SUPABASE_URL set" -ForegroundColor Green
} else {
    Write-Host "    ✗ Failed" -ForegroundColor Red
}

Write-Host ""
Write-Host "  You still need to set SUPABASE_SERVICE_ROLE_KEY:" -ForegroundColor Yellow
Write-Host "    1. Go to Supabase Dashboard > Settings > API" -ForegroundColor White
Write-Host "    2. Copy the 'service_role' key" -ForegroundColor White
Write-Host "    3. Run: supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your_key" -ForegroundColor White
Write-Host ""

$setServiceKey = Read-Host "  Set service role key now? (y/n)"
if ($setServiceKey -eq "y") {
    $serviceKey = Read-Host "  Enter SUPABASE_SERVICE_ROLE_KEY"
    if ($serviceKey) {
        supabase secrets set SUPABASE_SERVICE_ROLE_KEY=$serviceKey
        if ($LASTEXITCODE -eq 0) {
            Write-Host "    ✓ SUPABASE_SERVICE_ROLE_KEY set" -ForegroundColor Green
        } else {
            Write-Host "    ✗ Failed" -ForegroundColor Red
        }
    }
}

Write-Host ""
Write-Host "Step 3: Deploying Edge Functions..." -ForegroundColor Cyan
Write-Host ""

$deploy = Read-Host "  Deploy functions now? (y/n)"
if ($deploy -eq "y") {
    Write-Host "  Deploying daily-digest..." -ForegroundColor Yellow
    supabase functions deploy daily-digest
    if ($LASTEXITCODE -eq 0) {
        Write-Host "    ✓ daily-digest deployed" -ForegroundColor Green
    } else {
        Write-Host "    ✗ Failed to deploy daily-digest" -ForegroundColor Red
    }
    
    Write-Host "  Deploying realtime-alert..." -ForegroundColor Yellow
    supabase functions deploy realtime-alert
    if ($LASTEXITCODE -eq 0) {
        Write-Host "    ✓ realtime-alert deployed" -ForegroundColor Green
    } else {
        Write-Host "    ✗ Failed to deploy realtime-alert" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Setup Complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next Steps:" -ForegroundColor Yellow
Write-Host "  1. Set up cron job (see supabase/migrations/setup_daily_digest_cron.sql)" -ForegroundColor White
Write-Host "  2. Test real-time alerts by sending a highly toxic message" -ForegroundColor White
Write-Host "  3. Test daily digest manually or wait for scheduled run" -ForegroundColor White
Write-Host ""
