# Set Supabase Secrets via Management API
$SUPABASE_ACCESS_TOKEN = "sbp_790b2a6289c0bcecea3ff186ce70672cec6bec9a"
$PROJECT_REF = "rfckejeoneliaxzsoffp"

$headers = @{
    "Authorization" = "Bearer $SUPABASE_ACCESS_TOKEN"
    "Content-Type" = "application/json"
}

Write-Host "Setting Supabase Secrets..." -ForegroundColor Cyan
Write-Host ""

# Set RESEND_API_KEY
Write-Host "Setting RESEND_API_KEY..." -ForegroundColor Yellow
$body1 = @{
    name = "RESEND_API_KEY"
    value = "re_7vY4LeCN_A2dxDbGz6d7nNV7xtDSvvsju"
} | ConvertTo-Json

try {
    $response1 = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$PROJECT_REF/secrets" -Method POST -Headers $headers -Body $body1
    Write-Host "  ✓ RESEND_API_KEY set" -ForegroundColor Green
} catch {
    Write-Host "  ✗ Error: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response.StatusCode -eq 409) {
        Write-Host "  (Secret may already exist)" -ForegroundColor Yellow
    }
}

# Set FROM_EMAIL
Write-Host "Setting FROM_EMAIL..." -ForegroundColor Yellow
$body2 = @{
    name = "FROM_EMAIL"
    value = "onboarding@resend.dev"
} | ConvertTo-Json

try {
    $response2 = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$PROJECT_REF/secrets" -Method POST -Headers $headers -Body $body2
    Write-Host "  ✓ FROM_EMAIL set" -ForegroundColor Green
} catch {
    Write-Host "  ✗ Error: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response.StatusCode -eq 409) {
        Write-Host "  (Secret may already exist)" -ForegroundColor Yellow
    }
}

# Set SUPABASE_URL
Write-Host "Setting SUPABASE_URL..." -ForegroundColor Yellow
$body3 = @{
    name = "SUPABASE_URL"
    value = "https://rfckejeoneliaxzsoffp.supabase.co"
} | ConvertTo-Json

try {
    $response3 = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$PROJECT_REF/secrets" -Method POST -Headers $headers -Body $body3
    Write-Host "  ✓ SUPABASE_URL set" -ForegroundColor Green
} catch {
    Write-Host "  ✗ Error: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response.StatusCode -eq 409) {
        Write-Host "  (Secret may already exist)" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "Note: You still need to set SUPABASE_SERVICE_ROLE_KEY manually" -ForegroundColor Yellow
Write-Host "Get it from: Supabase Dashboard - Settings - API - service_role" -ForegroundColor White
Write-Host ""

$setServiceKey = Read-Host "Set SUPABASE_SERVICE_ROLE_KEY now? (y/n)"
if ($setServiceKey -eq "y") {
    $serviceKey = Read-Host "Enter SUPABASE_SERVICE_ROLE_KEY"
    if ($serviceKey) {
        $body4 = @{
            name = "SUPABASE_SERVICE_ROLE_KEY"
            value = $serviceKey
        } | ConvertTo-Json
        
        try {
            $response4 = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$PROJECT_REF/secrets" -Method POST -Headers $headers -Body $body4
            Write-Host "  ✓ SUPABASE_SERVICE_ROLE_KEY set" -ForegroundColor Green
        } catch {
            Write-Host "  ✗ Error: $($_.Exception.Message)" -ForegroundColor Red
        }
    }
}

Write-Host ""
Write-Host "Done! Next: Deploy functions using Supabase CLI" -ForegroundColor Green
