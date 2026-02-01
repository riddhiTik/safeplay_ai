# SafePlayAI Email Notifications Setup Script
# PowerShell script to help set up email notifications

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "SafePlayAI Email Notifications Setup" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if Supabase CLI is installed
Write-Host "Checking Supabase CLI..." -ForegroundColor Yellow
try {
    $supabaseVersion = supabase --version
    Write-Host "✓ Supabase CLI found: $supabaseVersion" -ForegroundColor Green
} catch {
    Write-Host "✗ Supabase CLI not found!" -ForegroundColor Red
    Write-Host "  Install with: npm install -g supabase" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "Step 1: Login to Supabase" -ForegroundColor Cyan
Write-Host "  Run: supabase login" -ForegroundColor Yellow
$login = Read-Host "  Have you logged in? (y/n)"
if ($login -ne "y") {
    Write-Host "  Please run 'supabase login' first" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "Step 2: Link Project" -ForegroundColor Cyan
Write-Host "  Run: supabase link --project-ref rfckejeoneliaxzsoffp" -ForegroundColor Yellow
$linked = Read-Host "  Have you linked the project? (y/n)"
if ($linked -ne "y") {
    Write-Host "  Please run 'supabase link --project-ref rfckejeoneliaxzsoffp' first" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "Step 3: Set Environment Variables" -ForegroundColor Cyan
Write-Host "  You'll need:" -ForegroundColor Yellow
Write-Host "  1. RESEND_API_KEY (from resend.com)" -ForegroundColor White
Write-Host "  2. FROM_EMAIL (onboarding@resend.dev for testing)" -ForegroundColor White
Write-Host "  3. SUPABASE_SERVICE_ROLE_KEY (from Supabase Dashboard)" -ForegroundColor White
Write-Host ""

$resendKey = Read-Host "  Enter RESEND_API_KEY (or press Enter to skip)"
$fromEmail = Read-Host "  Enter FROM_EMAIL (default: onboarding@resend.dev)"
if ([string]::IsNullOrEmpty($fromEmail)) {
    $fromEmail = "onboarding@resend.dev"
}
$serviceKey = Read-Host "  Enter SUPABASE_SERVICE_ROLE_KEY (or press Enter to skip)"

if (-not [string]::IsNullOrEmpty($resendKey)) {
    Write-Host "  Setting RESEND_API_KEY..." -ForegroundColor Yellow
    supabase secrets set RESEND_API_KEY=$resendKey
}

Write-Host "  Setting FROM_EMAIL..." -ForegroundColor Yellow
supabase secrets set FROM_EMAIL=$fromEmail

Write-Host "  Setting SUPABASE_URL..." -ForegroundColor Yellow
supabase secrets set SUPABASE_URL=https://rfckejeoneliaxzsoffp.supabase.co

if (-not [string]::IsNullOrEmpty($serviceKey)) {
    Write-Host "  Setting SUPABASE_SERVICE_ROLE_KEY..." -ForegroundColor Yellow
    supabase secrets set SUPABASE_SERVICE_ROLE_KEY=$serviceKey
}

Write-Host ""
Write-Host "Step 4: Deploy Functions" -ForegroundColor Cyan
$deploy = Read-Host "  Deploy functions now? (y/n)"
if ($deploy -eq "y") {
    Write-Host "  Deploying daily-digest..." -ForegroundColor Yellow
    supabase functions deploy daily-digest
    
    Write-Host "  Deploying realtime-alert..." -ForegroundColor Yellow
    supabase functions deploy realtime-alert
    
    Write-Host ""
    Write-Host "✓ Functions deployed!" -ForegroundColor Green
}

Write-Host ""
Write-Host "Step 5: Setup Cron Job" -ForegroundColor Cyan
Write-Host "  Next steps:" -ForegroundColor Yellow
Write-Host "  1. Go to Supabase Dashboard > SQL Editor" -ForegroundColor White
Write-Host "  2. Open supabase/migrations/setup_daily_digest_cron.sql" -ForegroundColor White
Write-Host "  3. Replace YOUR_SERVICE_ROLE_KEY with your actual key" -ForegroundColor White
Write-Host "  4. Run the SQL query" -ForegroundColor White

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Setup Complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next: Test the functions and set up the cron job" -ForegroundColor Yellow
Write-Host "See SETUP_EMAIL_NOTIFICATIONS.md for detailed instructions" -ForegroundColor Yellow
