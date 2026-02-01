# SafePlayAI Setup via Supabase Management API
# Uses your access token to set secrets and deploy functions directly

$SUPABASE_ACCESS_TOKEN = "sbp_790b2a6289c0bcecea3ff186ce70672cec6bec9a"
$PROJECT_REF = "rfckejeoneliaxzsoffp"
$RESEND_API_KEY = "re_7vY4LeCN_A2dxDbGz6d7nNV7xtDSvvsju"
$SUPABASE_URL = "https://rfckejeoneliaxzsoffp.supabase.co"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "SafePlayAI Setup via Supabase API" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Function to set a secret via Management API
function Set-SupabaseSecret {
    param(
        [string]$Key,
        [string]$Value
    )
    
    $headers = @{
        "Authorization" = "Bearer $SUPABASE_ACCESS_TOKEN"
        "Content-Type" = "application/json"
    }
    
    $body = @{
        name = $Key
        value = $Value
    } | ConvertTo-Json
    
    try {
        $response = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$PROJECT_REF/secrets" `
            -Method POST `
            -Headers $headers `
            -Body $body
        
        Write-Host "  ✓ $Key set successfully" -ForegroundColor Green
        return $true
    } catch {
        Write-Host "  ✗ Failed to set $Key" -ForegroundColor Red
        Write-Host "    Error: $($_.Exception.Message)" -ForegroundColor Yellow
        return $false
    }
}

# Function to deploy edge function
function Deploy-EdgeFunction {
    param(
        [string]$FunctionName
    )
    
    Write-Host "  Deploying $FunctionName..." -ForegroundColor Yellow
    
    # Check if function directory exists
    $functionPath = "supabase\functions\$FunctionName"
    if (-not (Test-Path $functionPath)) {
        Write-Host "    ✗ Function directory not found: $functionPath" -ForegroundColor Red
        return $false
    }
    
    # Use Supabase CLI to deploy (requires CLI to be installed)
    try {
        $env:SUPABASE_ACCESS_TOKEN = $SUPABASE_ACCESS_TOKEN
        $output = supabase functions deploy $FunctionName 2>&1
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "    ✓ $FunctionName deployed successfully" -ForegroundColor Green
            return $true
        } else {
            Write-Host "    ✗ Failed to deploy $FunctionName" -ForegroundColor Red
            Write-Host "    Output: $output" -ForegroundColor Yellow
            return $false
        }
    }
    catch {
        Write-Host "    ✗ Error deploying $FunctionName" -ForegroundColor Red
        Write-Host "    Error: $($_.Exception.Message)" -ForegroundColor Yellow
        Write-Host "    Note: Supabase CLI is required for function deployment" -ForegroundColor Yellow
        return $false
    }
}

Write-Host "Step 1: Setting Secrets via Management API..." -ForegroundColor Cyan
Write-Host ""

# Set secrets
$secretsSet = $true
$secretsSet = (Set-SupabaseSecret -Key "RESEND_API_KEY" -Value $RESEND_API_KEY) -and $secretsSet
$secretsSet = (Set-SupabaseSecret -Key "FROM_EMAIL" -Value "onboarding@resend.dev") -and $secretsSet
$secretsSet = (Set-SupabaseSecret -Key "SUPABASE_URL" -Value $SUPABASE_URL) -and $secretsSet

Write-Host ""
Write-Host "  You still need to set SUPABASE_SERVICE_ROLE_KEY:" -ForegroundColor Yellow
Write-Host "    1. Get it from Supabase Dashboard > Settings > API" -ForegroundColor White
Write-Host "    2. Run: Set-SupabaseSecret -Key 'SUPABASE_SERVICE_ROLE_KEY' -Value 'your_key'" -ForegroundColor White
Write-Host ""

$setServiceKey = Read-Host "  Set service role key now? (y/n)"
if ($setServiceKey -eq "y") {
    $serviceKey = Read-Host "  Enter SUPABASE_SERVICE_ROLE_KEY"
    if ($serviceKey) {
        Set-SupabaseSecret -Key "SUPABASE_SERVICE_ROLE_KEY" -Value $serviceKey
    }
}

Write-Host ""
Write-Host "Step 2: Deploying Edge Functions..." -ForegroundColor Cyan
Write-Host ""

# Check if Supabase CLI is available
try {
    $cliVersion = supabase --version 2>&1
    Write-Host "  ✓ Supabase CLI found" -ForegroundColor Green
    Write-Host ""
    
    # Set access token for CLI
    $env:SUPABASE_ACCESS_TOKEN = $SUPABASE_ACCESS_TOKEN
    
    $deploy = Read-Host "  Deploy functions now? (y/n)"
    if ($deploy -eq "y") {
        Deploy-EdgeFunction -FunctionName "daily-digest"
        Deploy-EdgeFunction -FunctionName "realtime-alert"
    }
} catch {
    Write-Host "  ✗ Supabase CLI not found" -ForegroundColor Red
    Write-Host ""
    Write-Host "  To deploy functions, you need to:" -ForegroundColor Yellow
    Write-Host "    1. Install: npm install -g supabase" -ForegroundColor White
    Write-Host "    2. Link: supabase link --project-ref $PROJECT_REF" -ForegroundColor White
    Write-Host "    3. Deploy: supabase functions deploy daily-digest" -ForegroundColor White
    Write-Host "    4. Deploy: supabase functions deploy realtime-alert" -ForegroundColor White
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Setup Status" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next Steps:" -ForegroundColor Yellow
Write-Host "  1. Set up cron job (see supabase/migrations/setup_daily_digest_cron.sql)" -ForegroundColor White
Write-Host "  2. Test real-time alerts" -ForegroundColor White
Write-Host "  3. Test daily digest" -ForegroundColor White
Write-Host ""
