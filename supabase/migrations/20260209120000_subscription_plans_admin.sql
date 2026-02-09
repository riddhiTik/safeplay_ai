-- Subscription plans: Basic (free), Monthly, Yearly. Admin can configure pricing and Stripe price IDs.
CREATE TABLE IF NOT EXISTS subscription_plans (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    plan_key TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    price_cents INTEGER,
    interval TEXT,
    stripe_price_id TEXT,
    messages_per_month INTEGER NOT NULL,
    full_dashboard BOOLEAN NOT NULL DEFAULT false,
    email_report BOOLEAN NOT NULL DEFAULT false,
    control_toxicity BOOLEAN NOT NULL DEFAULT false,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_plans_plan_key ON subscription_plans(plan_key);

ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read subscription_plans"
    ON subscription_plans FOR SELECT
    TO anon, authenticated
    USING (true);

-- Only service_role can insert/update (via Edge Functions)
COMMENT ON TABLE subscription_plans IS 'Plans: basic (free, 10 msg/mo), monthly, yearly. Admin configures price_cents and stripe_price_id.';

-- Seed plans
INSERT INTO subscription_plans (plan_key, display_name, price_cents, interval, stripe_price_id, messages_per_month, full_dashboard, email_report, control_toxicity, sort_order)
VALUES
    ('basic', 'Basic', NULL, NULL, NULL, 10, false, false, false, 0),
    ('monthly', 'Monthly', 999, 'month', NULL, -1, true, true, true, 1),
    ('yearly', 'Yearly', 9990, 'year', NULL, -1, true, true, true, 2)
ON CONFLICT (plan_key) DO NOTHING;

-- Add plan_key to subscriptions (monthly/yearly when active paid; null or basic when inactive)
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS plan_key TEXT;
CREATE INDEX IF NOT EXISTS idx_subscriptions_plan_key ON subscriptions(plan_key);

-- Admin users: only these can update plan pricing via admin API
CREATE TABLE IF NOT EXISTS admin_users (
    user_id UUID NOT NULL PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);

ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;

-- No direct RLS policies for admin_users; Edge Function uses service_role to check and update plans.
-- To add an admin: in Supabase SQL editor run:
--   INSERT INTO admin_users (user_id) SELECT id FROM auth.users WHERE email = 'your-admin@example.com' LIMIT 1;
COMMENT ON TABLE admin_users IS 'Users allowed to access admin dashboard and update plan pricing.';
