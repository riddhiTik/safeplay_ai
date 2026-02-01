# Setup Daily Digest Cron Job
# This script helps you set up the cron job for daily email digests

$PROJECT_REF = "rfckejeoneliaxzsoffp"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Setting Up Daily Digest Cron Job" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "To set up the cron job, you need to:" -ForegroundColor Yellow
Write-Host "  1. Go to Supabase Dashboard > SQL Editor" -ForegroundColor White
Write-Host "  2. Get your service role key from: Settings > API > service_role" -ForegroundColor White
Write-Host "  3. Run the SQL below (replace YOUR_SERVICE_ROLE_KEY)" -ForegroundColor White
Write-Host ""

$serviceKey = Read-Host "Enter your SUPABASE_SERVICE_ROLE_KEY (or press Enter to skip)"

if ($serviceKey) {
    Write-Host ""
    Write-Host "SQL to run in Supabase SQL Editor:" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""
    
    $sql = @"
-- Enable extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS http;

-- Create cron job for daily digest (runs at 8 AM UTC daily)
SELECT cron.schedule(
  'daily-digest-email',
  '0 8 * * *',
  \$\$
  SELECT net.http_post(
    url := 'https://$PROJECT_REF.supabase.co/functions/v1/daily-digest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer $serviceKey'
    ),
    body := '{}'::jsonb
  );
  \$\$
);

-- Verify cron job was created
SELECT * FROM cron.job WHERE jobname = 'daily-digest-email';
"@
    
    Write-Host $sql -ForegroundColor White
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Copy the SQL above and run it in Supabase SQL Editor" -ForegroundColor Yellow
} else {
    Write-Host ""
    Write-Host "SQL to run (replace YOUR_SERVICE_ROLE_KEY):" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""
    
    $sqlTemplate = @"
-- Enable extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS http;

-- Create cron job for daily digest (runs at 8 AM UTC daily)
SELECT cron.schedule(
  'daily-digest-email',
  '0 8 * * *',
  \$\$
  SELECT net.http_post(
    url := 'https://$PROJECT_REF.supabase.co/functions/v1/daily-digest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer YOUR_SERVICE_ROLE_KEY'
    ),
    body := '{}'::jsonb
  );
  \$\$
);

-- Verify cron job was created
SELECT * FROM cron.job WHERE jobname = 'daily-digest-email';
"@
    
    Write-Host $sqlTemplate -ForegroundColor White
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Get your service role key from: Supabase Dashboard > Settings > API" -ForegroundColor Yellow
    Write-Host "Then replace YOUR_SERVICE_ROLE_KEY in the SQL above" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "After running the SQL, the daily digest will run automatically at 8 AM UTC daily!" -ForegroundColor Green
