-- Setup Daily Digest Cron Job
-- Run this in your Supabase SQL Editor after deploying the edge functions
-- IMPORTANT: Replace YOUR_SERVICE_ROLE_KEY with your actual service role key from Supabase Dashboard > Settings > API

-- Enable pg_cron extension (if not already enabled)
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Enable http extension for making HTTP requests
CREATE EXTENSION IF NOT EXISTS http;

-- Create the cron job to run daily digest at 8 AM UTC every day
-- Replace YOUR_SERVICE_ROLE_KEY below with your actual service role key
SELECT cron.schedule(
  'daily-digest-email',
  '0 8 * * *', -- Runs at 8 AM UTC daily
  $$
  SELECT net.http_post(
    url := 'https://rfckejeoneliaxzsoffp.supabase.co/functions/v1/daily-digest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer YOUR_SERVICE_ROLE_KEY'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- To view scheduled jobs:
-- SELECT * FROM cron.job;

-- To unschedule the job:
-- SELECT cron.unschedule('daily-digest-email');
