# Quick Setup Script for SafePlayAI Email Notifications
# Run this after installing Supabase CLI

Write-Host "Setting up Supabase secrets for email notifications..." -ForegroundColor Cyan
Write-Host ""

# Check if Supabase CLI is installed
try {
    $version = supabase --version 2>&1
    Write-Host "✓ Supabase CLI found" -ForegroundColor Green
} catch {
    Write-Host "✗ Supabase CLI not found!" -ForegroundColor Red
    Write-Host ""
    Write-Host "Please install it first:" -ForegroundColor Yellow
    Write-Host "  npm install -g supabase" -ForegroundColor White
    Write-Host ""
    Write-Host "Then run:" -ForegroundColor Yellow
    Write-Host "  supabase login" -ForegroundColor White
    Write-Host "  supabase link --project-ref rfckejeoneliaxzsoffp" -ForegroundColor White
    Write-Host ""
    exit 1
}

Write-Host ""
Write-Host "Setting secrets..." -ForegroundColor Yellow
Write-Host ""

# Set Resend API Key
Write-Host "Setting RESEND_API_KEY..." -ForegroundColor Cyan
supabase secrets set RESEND_API_KEY=re_7vY4LeCN_A2dxDbGz6d7nNV7xtDSvvsju
if ($LASTEXITCODE -eq 0) {
    Write-Host "  ✓ RESEND_API_KEY set" -ForegroundColor Green
} else {
    Write-Host "  ✗ Failed to set RESEND_API_KEY" -ForegroundColor Red
}

# Set From Email (using test domain)
Write-Host "Setting FROM_EMAIL..." -ForegroundColor Cyan
supabase secrets set FROM_EMAIL=onboarding@resend.dev
if ($LASTEXITCODE -eq 0) {
    Write-Host "  ✓ FROM_EMAIL set" -ForegroundColor Green
} else {
    Write-Host "  ✗ Failed to set FROM_EMAIL" -ForegroundColor Red
}

# Set Supabase URL
Write-Host "Setting SUPABASE_URL..." -ForegroundColor Cyan
supabase secrets set SUPABASE_URL=https://rfckejeoneliaxzsoffp.supabase.co
if ($LASTEXITCODE -eq 0) {
    Write-Host "  ✓ SUPABASE_URL set" -ForegroundColor Green
} else {
    Write-Host "  ✗ Failed to set SUPABASE_URL" -ForegroundColor Red
}

# Get Service Role Key from user
Write-Host ""
Write-Host "You need to set the SUPABASE_SERVICE_ROLE_KEY manually:" -ForegroundColor Yellow
Write-Host "  1. Go to Supabase Dashboard > Settings > API" -ForegroundColor White
Write-Host "  2. Copy the 'service_role' key (NOT the anon key)" -ForegroundColor White
Write-Host "  3. Run: supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your_key_here" -ForegroundColor White
Write-Host ""

$setServiceKey = Read-Host "Do you want to set the service role key now? (y/n)"
if ($setServiceKey -eq "y") {
    $serviceKey = Read-Host "Enter your SUPABASE_SERVICE_ROLE_KEY"
    if ($serviceKey) {
        Write-Host "Setting SUPABASE_SERVICE_ROLE_KEY..." -ForegroundColor Cyan
        supabase secrets set SUPABASE_SERVICE_ROLE_KEY=$serviceKey
        if ($LASTEXITCODE -eq 0) {
            Write-Host "  ✓ SUPABASE_SERVICE_ROLE_KEY set" -ForegroundColor Green
        } else {
            Write-Host "  ✗ Failed to set SUPABASE_SERVICE_ROLE_KEY" -ForegroundColor Red
        }
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Next Steps:" -ForegroundColor Yellow
Write-Host "  1. Deploy functions: supabase functions deploy daily-digest" -ForegroundColor White
Write-Host "  2. Deploy functions: supabase functions deploy realtime-alert" -ForegroundColor White
Write-Host "  3. Set up cron job (see supabase/migrations/setup_daily_digest_cron.sql)" -ForegroundColor White
Write-Host "========================================" -ForegroundColor Cyan
