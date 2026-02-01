# Run after: supabase login, supabase link --project-ref rfckejeoneliaxzsoffp
# Optional env before running: $env:STRIPE_SECRET_KEY="sk_test_..."; $env:STRIPE_WEBHOOK_SECRET="whsec_..."

$ErrorActionPreference = "Stop"
$PROJECT_REF = "rfckejeoneliaxzsoffp"

Write-Host "=== 1. Migration (run once in Supabase Dashboard) ===" -ForegroundColor Cyan
Write-Host "Open: https://supabase.com/dashboard/project/$PROJECT_REF/sql/new" -ForegroundColor White
Write-Host "Paste and run the contents of: supabase/migrations/20260128120000_subscriptions_stripe.sql" -ForegroundColor White
$null = Read-Host "Press Enter after you have run the migration"

Write-Host ""
Write-Host "=== 2. Stripe secrets ===" -ForegroundColor Cyan
& "$PSScriptRoot\setup_stripe_secrets.ps1"

Write-Host ""
Write-Host "=== 3. Deploy Edge Functions ===" -ForegroundColor Cyan
Push-Location $PSScriptRoot
try {
    supabase functions deploy stripe-create-checkout --project-ref $PROJECT_REF
    supabase functions deploy stripe-webhook --project-ref $PROJECT_REF
    Write-Host "Done. Webhook URL: https://$PROJECT_REF.supabase.co/functions/v1/stripe-webhook" -ForegroundColor Green
} finally { Pop-Location }
