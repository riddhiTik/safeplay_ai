# Complete SafePlayAI Email Notifications Setup
$SUPABASE_ACCESS_TOKEN = "sbp_790b2a6289c0bcecea3ff186ce70672cec6bec9a"
$PROJECT_REF = "rfckejeoneliaxzsoffp"
$RESEND_API_KEY = "re_7vY4LeCN_A2dxDbGz6d7nNV7xtDSvvsju"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "SafePlayAI Complete Setup" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Check Supabase CLI
Write-Host "Step 1: Checking Supabase CLI..." -ForegroundColor Cyan
$cliExists = $false
$null = supabase --version 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Success: Supabase CLI found" -ForegroundColor Green
    $cliExists = $true
} else {
    Write-Host "  Warning: Supabase CLI not found" -ForegroundColor Yellow
    Write-Host "  Please install using Scoop:" -ForegroundColor White
    Write-Host "    Run: .\install_supabase_cli.ps1" -ForegroundColor White
    Write-Host "  Or manually:" -ForegroundColor White
    Write-Host "    scoop bucket add supabase https://github.com/supabase/scoop-bucket.git" -ForegroundColor White
    Write-Host "    scoop install supabase" -ForegroundColor White
}

if (-not $cliExists) {
    Write-Host ""
    Write-Host "Cannot proceed without Supabase CLI" -ForegroundColor Red
    Write-Host "Run .\install_supabase_cli.ps1 first" -ForegroundColor Yellow
    exit 1
}

# Step 2: Set access token
Write-Host ""
Write-Host "Step 2: Setting up authentication..." -ForegroundColor Cyan
$env:SUPABASE_ACCESS_TOKEN = $SUPABASE_ACCESS_TOKEN
Write-Host "  Access token set" -ForegroundColor Green

# Step 3: Link project
Write-Host ""
Write-Host "Step 3: Linking project..." -ForegroundColor Cyan
Write-Host "  Note: You may need to provide database password" -ForegroundColor Yellow
$linkOutput = supabase link --project-ref $PROJECT_REF 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Success: Project linked" -ForegroundColor Green
} else {
    Write-Host "  Warning: Project linking may have failed" -ForegroundColor Yellow
    Write-Host "  You may need to run: supabase link --project-ref $PROJECT_REF" -ForegroundColor White
}

# Step 4: Set secrets
Write-Host ""
Write-Host "Step 4: Setting secrets..." -ForegroundColor Cyan

Write-Host "  Setting RESEND_API_KEY..." -ForegroundColor Yellow
$null = supabase secrets set RESEND_API_KEY=$RESEND_API_KEY 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "    Success: RESEND_API_KEY set" -ForegroundColor Green
} else {
    Write-Host "    Failed: May need to link project first" -ForegroundColor Red
}

Write-Host "  Setting FROM_EMAIL..." -ForegroundColor Yellow
$null = supabase secrets set FROM_EMAIL=onboarding@resend.dev 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "    Success: FROM_EMAIL set" -ForegroundColor Green
} else {
    Write-Host "    Failed" -ForegroundColor Red
}

Write-Host "  Setting SUPABASE_URL..." -ForegroundColor Yellow
$null = supabase secrets set SUPABASE_URL=https://$PROJECT_REF.supabase.co 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "    Success: SUPABASE_URL set" -ForegroundColor Green
} else {
    Write-Host "    Failed" -ForegroundColor Red
}

Write-Host ""
Write-Host "  Important: Set SUPABASE_SERVICE_ROLE_KEY:" -ForegroundColor Yellow
Write-Host "    supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your_key" -ForegroundColor White

# Step 5: Deploy functions
Write-Host ""
Write-Host "Step 5: Deploying functions..." -ForegroundColor Cyan

if (Test-Path "supabase\functions\daily-digest") {
    Write-Host "  Deploying daily-digest..." -ForegroundColor Yellow
    supabase functions deploy daily-digest
    if ($LASTEXITCODE -eq 0) {
        Write-Host "    Success: daily-digest deployed" -ForegroundColor Green
    } else {
        Write-Host "    Failed to deploy daily-digest" -ForegroundColor Red
    }
} else {
    Write-Host "  Error: Function directory not found" -ForegroundColor Red
}

if (Test-Path "supabase\functions\realtime-alert") {
    Write-Host "  Deploying realtime-alert..." -ForegroundColor Yellow
    supabase functions deploy realtime-alert
    if ($LASTEXITCODE -eq 0) {
        Write-Host "    Success: realtime-alert deployed" -ForegroundColor Green
    } else {
        Write-Host "    Failed to deploy realtime-alert" -ForegroundColor Red
    }
} else {
    Write-Host "  Error: Function directory not found" -ForegroundColor Red
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Setup Complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next: Set SUPABASE_SERVICE_ROLE_KEY and cron job" -ForegroundColor Yellow
