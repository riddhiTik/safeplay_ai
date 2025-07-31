-- SafePlayAI Database Schema Fixes
-- Run this in your Supabase SQL editor

-- 1. Fix alerts table to allow NULL values for unauthenticated reports
ALTER TABLE alerts ALTER COLUMN parent_id DROP NOT NULL;
ALTER TABLE alerts ALTER COLUMN child_id DROP NOT NULL;
ALTER TABLE alerts ALTER COLUMN device_id DROP NOT NULL;

-- 2. Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_alerts_parent_id ON alerts(parent_id);
CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts(created_at);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
CREATE INDEX IF NOT EXISTS idx_alerts_threat_type ON alerts(threat_type);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts(severity);

-- 3. Add indexes for other tables
CREATE INDEX IF NOT EXISTS idx_parents_email ON parents(email);
CREATE INDEX IF NOT EXISTS idx_devices_parent_id ON devices(parent_id);
CREATE INDEX IF NOT EXISTS idx_children_parent_id ON children(parent_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_parent_id ON subscriptions(parent_id);

-- 4. Update RLS policies to allow unauthenticated alert insertion
DROP POLICY IF EXISTS "Allow unauthenticated alert insertion" ON alerts;
CREATE POLICY "Allow unauthenticated alert insertion" ON alerts
    FOR INSERT WITH CHECK (true);

-- 5. Update RLS policies for authenticated users
DROP POLICY IF EXISTS "Users can view their own alerts" ON alerts;
CREATE POLICY "Users can view their own alerts" ON alerts
    FOR SELECT USING (
        auth.uid() = parent_id OR 
        parent_id IS NULL
    );

DROP POLICY IF EXISTS "Users can update their own alerts" ON alerts;
CREATE POLICY "Users can update their own alerts" ON alerts
    FOR UPDATE USING (auth.uid() = parent_id);

-- 6. Enable RLS on all tables
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE children ENABLE ROW LEVEL SECURITY;
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

-- 7. Create policies for parents table
DROP POLICY IF EXISTS "Users can view their own parent profile" ON parents;
CREATE POLICY "Users can view their own parent profile" ON parents
    FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert their own parent profile" ON parents;
CREATE POLICY "Users can insert their own parent profile" ON parents
    FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own parent profile" ON parents;
CREATE POLICY "Users can update their own parent profile" ON parents
    FOR UPDATE USING (auth.uid() = id);

-- 8. Create policies for children table
DROP POLICY IF EXISTS "Users can view their own children" ON children;
CREATE POLICY "Users can view their own children" ON children
    FOR SELECT USING (auth.uid() = parent_id);

DROP POLICY IF EXISTS "Users can insert their own children" ON children;
CREATE POLICY "Users can insert their own children" ON children
    FOR INSERT WITH CHECK (auth.uid() = parent_id);

DROP POLICY IF EXISTS "Users can update their own children" ON children;
CREATE POLICY "Users can update their own children" ON children
    FOR UPDATE USING (auth.uid() = parent_id);

-- 9. Create policies for devices table
DROP POLICY IF EXISTS "Users can view their own devices" ON devices;
CREATE POLICY "Users can view their own devices" ON devices
    FOR SELECT USING (auth.uid() = parent_id);

DROP POLICY IF EXISTS "Users can insert their own devices" ON devices;
CREATE POLICY "Users can insert their own devices" ON devices
    FOR INSERT WITH CHECK (auth.uid() = parent_id);

DROP POLICY IF EXISTS "Users can update their own devices" ON devices;
CREATE POLICY "Users can update their own devices" ON devices
    FOR UPDATE USING (auth.uid() = parent_id);

-- 10. Create policies for subscriptions table
DROP POLICY IF EXISTS "Users can view their own subscriptions" ON subscriptions;
CREATE POLICY "Users can view their own subscriptions" ON subscriptions
    FOR SELECT USING (auth.uid() = parent_id);

DROP POLICY IF EXISTS "Users can insert their own subscriptions" ON subscriptions;
CREATE POLICY "Users can insert their own subscriptions" ON subscriptions
    FOR INSERT WITH CHECK (auth.uid() = parent_id);

DROP POLICY IF EXISTS "Users can update their own subscriptions" ON subscriptions;
CREATE POLICY "Users can update their own subscriptions" ON subscriptions
    FOR UPDATE USING (auth.uid() = parent_id);

-- 11. Add any missing columns that might be needed
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS source VARCHAR(50) DEFAULT 'unknown';
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS detection_method VARCHAR(50) DEFAULT 'unknown';
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS confidence_score DECIMAL(3,2) DEFAULT 0.5;
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS raw_text TEXT;
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS url TEXT;
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS game_title VARCHAR(255);
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS window_title VARCHAR(255);

-- 12. Create a function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 13. Create triggers for updated_at
DROP TRIGGER IF EXISTS update_alerts_updated_at ON alerts;
CREATE TRIGGER update_alerts_updated_at
    BEFORE UPDATE ON alerts
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_parents_updated_at ON parents;
CREATE TRIGGER update_parents_updated_at
    BEFORE UPDATE ON parents
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_children_updated_at ON children;
CREATE TRIGGER update_children_updated_at
    BEFORE UPDATE ON children
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_devices_updated_at ON devices;
CREATE TRIGGER update_devices_updated_at
    BEFORE UPDATE ON devices
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_subscriptions_updated_at ON subscriptions;
CREATE TRIGGER update_subscriptions_updated_at
    BEFORE UPDATE ON subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 14. Create a view for dashboard statistics
CREATE OR REPLACE VIEW dashboard_stats AS
SELECT 
    COUNT(*) as total_alerts,
    COUNT(CASE WHEN severity = 'critical' THEN 1 END) as critical_alerts,
    COUNT(CASE WHEN severity = 'moderate' THEN 1 END) as moderate_alerts,
    COUNT(CASE WHEN severity = 'low' THEN 1 END) as low_alerts,
    COUNT(CASE WHEN source = 'game_app' THEN 1 END) as game_app_alerts,
    COUNT(CASE WHEN source = 'web_extension' THEN 1 END) as web_extension_alerts,
    COUNT(CASE WHEN status = 'unread' THEN 1 END) as unread_alerts,
    COUNT(CASE WHEN status = 'acknowledged' THEN 1 END) as acknowledged_alerts,
    COUNT(CASE WHEN status = 'resolved' THEN 1 END) as resolved_alerts
FROM alerts;

-- 15. Grant necessary permissions
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

-- 16. Create a function to get alerts with device and child info
CREATE OR REPLACE FUNCTION get_alerts_with_details(parent_uuid UUID DEFAULT NULL)
RETURNS TABLE (
    id UUID,
    parent_id UUID,
    child_id UUID,
    device_id UUID,
    threat_type VARCHAR(50),
    severity VARCHAR(20),
    status VARCHAR(20),
    description TEXT,
    risk_score INTEGER,
    source VARCHAR(50),
    detection_method VARCHAR(50),
    confidence_score DECIMAL(3,2),
    raw_text TEXT,
    url TEXT,
    game_title VARCHAR(255),
    window_title VARCHAR(255),
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    device_name VARCHAR(255),
    child_name VARCHAR(255)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        a.id,
        a.parent_id,
        a.child_id,
        a.device_id,
        a.threat_type,
        a.severity,
        a.status,
        a.description,
        a.risk_score,
        a.source,
        a.detection_method,
        a.confidence_score,
        a.raw_text,
        a.url,
        a.game_title,
        a.window_title,
        a.created_at,
        a.updated_at,
        d.name as device_name,
        CONCAT(c.first_name, ' ', c.last_name) as child_name
    FROM alerts a
    LEFT JOIN devices d ON a.device_id = d.id
    LEFT JOIN children c ON a.child_id = c.id
    WHERE (parent_uuid IS NULL OR a.parent_id = parent_uuid)
    ORDER BY a.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 17. Create a function to get dashboard statistics for a parent
CREATE OR REPLACE FUNCTION get_parent_dashboard_stats(parent_uuid UUID)
RETURNS TABLE (
    total_alerts BIGINT,
    critical_alerts BIGINT,
    moderate_alerts BIGINT,
    low_alerts BIGINT,
    unread_alerts BIGINT,
    acknowledged_alerts BIGINT,
    resolved_alerts BIGINT,
    total_devices BIGINT,
    total_children BIGINT,
    active_subscription BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(a.id) as total_alerts,
        COUNT(CASE WHEN a.severity = 'critical' THEN 1 END) as critical_alerts,
        COUNT(CASE WHEN a.severity = 'moderate' THEN 1 END) as moderate_alerts,
        COUNT(CASE WHEN a.severity = 'low' THEN 1 END) as low_alerts,
        COUNT(CASE WHEN a.status = 'unread' THEN 1 END) as unread_alerts,
        COUNT(CASE WHEN a.status = 'acknowledged' THEN 1 END) as acknowledged_alerts,
        COUNT(CASE WHEN a.status = 'resolved' THEN 1 END) as resolved_alerts,
        COUNT(DISTINCT d.id) as total_devices,
        COUNT(DISTINCT c.id) as total_children,
        EXISTS(SELECT 1 FROM subscriptions s WHERE s.parent_id = parent_uuid AND s.status = 'active') as active_subscription
    FROM alerts a
    LEFT JOIN devices d ON a.device_id = d.id
    LEFT JOIN children c ON a.child_id = c.id
    WHERE a.parent_id = parent_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 18. Add comments for documentation
COMMENT ON TABLE alerts IS 'Stores gaming safety alerts and incidents';
COMMENT ON TABLE parents IS 'Stores parent account information';
COMMENT ON TABLE children IS 'Stores child profile information';
COMMENT ON TABLE devices IS 'Stores gaming device information';
COMMENT ON TABLE subscriptions IS 'Stores subscription and billing information';

COMMENT ON COLUMN alerts.threat_type IS 'Type of threat detected (predatory_behavior, sexual_harassment, etc.)';
COMMENT ON COLUMN alerts.severity IS 'Severity level (critical, moderate, low)';
COMMENT ON COLUMN alerts.status IS 'Alert status (unread, acknowledged, resolved)';
COMMENT ON COLUMN alerts.source IS 'Source of the alert (game_app, web_extension)';
COMMENT ON COLUMN alerts.detection_method IS 'Method used to detect the threat (ocr, ai, manual)';

-- 19. Create a function to clean up old alerts (optional)
CREATE OR REPLACE FUNCTION cleanup_old_alerts(days_to_keep INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM alerts 
    WHERE created_at < NOW() - INTERVAL '1 day' * days_to_keep
    AND status IN ('resolved', 'acknowledged');
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 20. Final verification
SELECT 'Database schema fixes completed successfully!' as status; 