# Set Supabase Secrets via Management API
$SUPABASE_ACCESS_TOKEN = "sbp_790b2a6289c0bcecea3ff186ce70672cec6bec9a"
$PROJECT_REF = "rfckejeoneliaxzsoffp"

$headers = @{
    "Authorization" = "Bearer $SUPABASE_ACCESS_TOKEN"
    "Content-Type" = "application/json"
}

Write-Host "Setting Supabase Secrets via Management API..." -ForegroundColor Cyan
Write-Host ""

# Set RESEND_API_KEY
Write-Host "Setting RESEND_API_KEY..." -ForegroundColor Yellow
$body1 = '{"name":"RESEND_API_KEY","value":"re_7vY4LeCN_A2dxDbGz6d7nNV7xtDSvvsju"}'
try {
    $response1 = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$PROJECT_REF/secrets" -Method POST -Headers $headers -Body $body1
    Write-Host "  Success: RESEND_API_KEY set" -ForegroundColor Green
} catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 409) {
        Write-Host "  Info: RESEND_API_KEY already exists" -ForegroundColor Yellow
    } else {
        Write-Host "  Error: $($_.Exception.Message)" -ForegroundColor Red
    }
}

# Set FROM_EMAIL
Write-Host "Setting FROM_EMAIL..." -ForegroundColor Yellow
$body2 = '{"name":"FROM_EMAIL","value":"onboarding@resend.dev"}'
try {
    $response2 = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$PROJECT_REF/secrets" -Method POST -Headers $headers -Body $body2
    Write-Host "  Success: FROM_EMAIL set" -ForegroundColor Green
} catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 409) {
        Write-Host "  Info: FROM_EMAIL already exists" -ForegroundColor Yellow
    } else {
        Write-Host "  Error: $($_.Exception.Message)" -ForegroundColor Red
    }
}

# Set SUPABASE_URL
Write-Host "Setting SUPABASE_URL..." -ForegroundColor Yellow
$body3 = '{"name":"SUPABASE_URL","value":"https://rfckejeoneliaxzsoffp.supabase.co"}'
try {
    $response3 = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$PROJECT_REF/secrets" -Method POST -Headers $headers -Body $body3
    Write-Host "  Success: SUPABASE_URL set" -ForegroundColor Green
} catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 409) {
        Write-Host "  Info: SUPABASE_URL already exists" -ForegroundColor Yellow
    } else {
        Write-Host "  Error: $($_.Exception.Message)" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "Secrets setup complete!" -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "  1. Set SUPABASE_SERVICE_ROLE_KEY (get from Supabase Dashboard)" -ForegroundColor White
Write-Host "  2. Deploy functions: supabase functions deploy daily-digest" -ForegroundColor White
Write-Host "  3. Deploy functions: supabase functions deploy realtime-alert" -ForegroundColor White
