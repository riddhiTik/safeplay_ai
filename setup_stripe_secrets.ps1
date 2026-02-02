# Set Stripe-related Supabase Edge Function secrets via Supabase CLI (test mode)
# Prereqs: supabase link --project-ref rfckejeoneliaxzsoffp and supabase login
# Optional: set env vars then run: $env:STRIPE_SECRET_KEY="sk_test_..."; $env:STRIPE_WEBHOOK_SECRET="whsec_..."; .\setup_stripe_secrets.ps1

$PROJECT_REF = "rfckejeoneliaxzsoffp"
$STRIPE_PRICE_ID_MONTHLY = "price_1Sw1MRH5lUtKn2Pp1IVxWIHC"

Write-Host "Setting Stripe Supabase Secrets (test mode) via CLI..." -ForegroundColor Cyan
Write-Host ""

$secretKey = $env:STRIPE_SECRET_KEY
if (-not $secretKey) { $secretKey = "sk_test_51Sv6qRH5lUtKn2PpZzPZqMdIKq3DpNUYHrCGdKDrukbxLRnmRDWHpppimJE7JqMBxQD9TPZjkxwPi5docHanT4Sk00YHvjMlyZ" }
if (-not $secretKey) { $secretKey = Read-Host "Paste STRIPE_SECRET_KEY (sk_test_...)" }
if ($secretKey) {
    supabase secrets set "STRIPE_SECRET_KEY=$secretKey" --project-ref $PROJECT_REF 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) { Write-Host "  STRIPE_SECRET_KEY set" -ForegroundColor Green } else { Write-Host "  STRIPE_SECRET_KEY failed (run: supabase link --project-ref $PROJECT_REF)" -ForegroundColor Red }
} else { Write-Host "  STRIPE_SECRET_KEY skipped" -ForegroundColor Yellow }

$webhookSecret = $env:STRIPE_WEBHOOK_SECRET
if (-not $webhookSecret) { $webhookSecret = "whsec_IcgX8RaAhynMmRWaO8eY98uwas8FlsjE" }
if (-not $webhookSecret) { $webhookSecret = Read-Host "Paste STRIPE_WEBHOOK_SECRET (whsec_...)" }
if ($webhookSecret) {
    supabase secrets set "STRIPE_WEBHOOK_SECRET=$webhookSecret" --project-ref $PROJECT_REF 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) { Write-Host "  STRIPE_WEBHOOK_SECRET set" -ForegroundColor Green } else { Write-Host "  STRIPE_WEBHOOK_SECRET failed" -ForegroundColor Red }
} else { Write-Host "  STRIPE_WEBHOOK_SECRET skipped" -ForegroundColor Yellow }

supabase secrets set "STRIPE_PRICE_ID_MONTHLY=$STRIPE_PRICE_ID_MONTHLY" --project-ref $PROJECT_REF 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) { Write-Host "  STRIPE_PRICE_ID_MONTHLY set" -ForegroundColor Green } else { Write-Host "  STRIPE_PRICE_ID_MONTHLY failed" -ForegroundColor Red }

Write-Host ""
Write-Host "Webhook URL: https://$PROJECT_REF.supabase.co/functions/v1/stripe-webhook" -ForegroundColor Cyan
Write-Host "Events: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted" -ForegroundColor Gray
Write-Host ""
Write-Host "Next: supabase functions deploy stripe-create-checkout; supabase functions deploy stripe-webhook" -ForegroundColor Green
