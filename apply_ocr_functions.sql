-- Apply OCR Functions (Standalone)
-- This creates the 6 missing OCR functions

-- Function to validate device license
CREATE OR REPLACE FUNCTION validate_device_license(
  p_device_id UUID,
  p_license_key TEXT,
  p_parent_email TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
  device_exists BOOLEAN;
  parent_exists BOOLEAN;
  subscription_active BOOLEAN;
BEGIN
  -- Check if device exists and belongs to parent
  SELECT EXISTS(
    SELECT 1 FROM devices d
    JOIN parents p ON d.parent_id = p.id
    WHERE d.id = p_device_id 
    AND p.email = p_parent_email
  ) INTO device_exists;
  
  -- Check if parent exists
  SELECT EXISTS(
    SELECT 1 FROM parents 
    WHERE email = p_parent_email
  ) INTO parent_exists;
  
  -- Check if subscription is active
  SELECT EXISTS(
    SELECT 1 FROM subscriptions s
    JOIN parents p ON s.parent_id = p.id
    WHERE p.email = p_parent_email
    AND s.status = 'active'
    AND s.current_period_end > NOW()
  ) INTO subscription_active;
  
  RETURN device_exists AND parent_exists AND subscription_active;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update device OCR status
CREATE OR REPLACE FUNCTION update_device_ocr_status(
  p_device_id UUID,
  p_license_key TEXT,
  p_os_type TEXT
)
RETURNS VOID AS $$
BEGIN
  -- Update device OCR status
  UPDATE devices 
  SET 
    ocr_installed = true,
    ocr_license_key = p_license_key,
    ocr_installation_date = NOW(),
    updated_at = NOW()
  WHERE id = p_device_id;
  
  -- Insert or update OCR status record
  INSERT INTO ocr_status (device_id, license_key, os_type, is_active)
  VALUES (p_device_id, p_license_key, p_os_type, true)
  ON CONFLICT (device_id) 
  DO UPDATE SET
    license_key = p_license_key,
    os_type = p_os_type,
    is_active = true,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update OCR heartbeat
CREATE OR REPLACE FUNCTION update_ocr_heartbeat(
  p_device_id UUID,
  p_license_key TEXT,
  p_timestamp TIMESTAMPTZ
)
RETURNS VOID AS $$
BEGIN
  -- Update device heartbeat
  UPDATE devices 
  SET 
    ocr_last_heartbeat = p_timestamp,
    ocr_active = true,
    updated_at = NOW()
  WHERE id = p_device_id;
  
  -- Update OCR status heartbeat
  UPDATE ocr_status 
  SET 
    last_heartbeat = p_timestamp,
    is_active = true,
    error_count = 0, -- Reset error count on successful heartbeat
    updated_at = NOW()
  WHERE device_id = p_device_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to validate license key
CREATE OR REPLACE FUNCTION validate_license(
  p_license_key TEXT,
  p_device_id UUID
)
RETURNS JSON AS $$
DECLARE
  device_record RECORD;
  parent_record RECORD;
  subscription_record RECORD;
  result JSON;
BEGIN
  -- Get device and parent information
  SELECT d.*, p.email as parent_email, p.id as parent_id
  INTO device_record
  FROM devices d
  JOIN parents p ON d.parent_id = p.id
  WHERE d.id = p_device_id AND d.ocr_license_key = p_license_key;
  
  -- If device not found or license doesn't match
  IF device_record.id IS NULL THEN
    RETURN json_build_object(
      'valid', false,
      'error', 'Invalid device or license key'
    );
  END IF;
  
  -- Get parent information
  SELECT * INTO parent_record
  FROM parents
  WHERE id = device_record.parent_id;
  
  -- Get subscription information
  SELECT * INTO subscription_record
  FROM subscriptions
  WHERE parent_id = device_record.parent_id
  AND status = 'active'
  AND current_period_end > NOW()
  ORDER BY created_at DESC
  LIMIT 1;
  
  -- Check if subscription is active
  IF subscription_record.id IS NULL THEN
    RETURN json_build_object(
      'valid', false,
      'error', 'No active subscription found'
    );
  END IF;
  
  -- Return success with device and subscription info
  RETURN json_build_object(
    'valid', true,
    'device_id', device_record.id,
    'device_name', device_record.name,
    'parent_email', parent_record.email,
    'subscription_plan', subscription_record.plan_id,
    'expires_at', subscription_record.current_period_end,
    'max_devices', subscription_record.max_devices
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get OCR status for a device
CREATE OR REPLACE FUNCTION get_device_ocr_status(
  p_device_id UUID
)
RETURNS JSON AS $$
DECLARE
  device_record RECORD;
  ocr_record RECORD;
  result JSON;
BEGIN
  -- Get device information
  SELECT * INTO device_record
  FROM devices
  WHERE id = p_device_id;
  
  -- Get OCR status information
  SELECT * INTO ocr_record
  FROM ocr_status
  WHERE device_id = p_device_id;
  
  -- Build result
  result := json_build_object(
    'device_id', device_record.id,
    'device_name', device_record.name,
    'ocr_installed', device_record.ocr_installed,
    'ocr_active', device_record.ocr_active,
    'ocr_installation_date', device_record.ocr_installation_date,
    'ocr_version', device_record.ocr_version,
    'last_heartbeat', device_record.ocr_last_heartbeat
  );
  
  -- Add OCR status details if available
  IF ocr_record.id IS NOT NULL THEN
    result := json_build_object(
      'device_id', device_record.id,
      'device_name', device_record.name,
      'ocr_installed', device_record.ocr_installed,
      'ocr_active', device_record.ocr_active,
      'ocr_installation_date', device_record.ocr_installation_date,
      'ocr_version', device_record.ocr_version,
      'last_heartbeat', device_record.ocr_last_heartbeat,
      'ocr_status', json_build_object(
        'is_active', ocr_record.is_active,
        'os_type', ocr_record.os_type,
        'version', ocr_record.version,
        'startup_enabled', ocr_record.startup_enabled,
        'monitoring_enabled', ocr_record.monitoring_enabled,
        'last_error', ocr_record.last_error,
        'error_count', ocr_record.error_count
      )
    );
  END IF;
  
  RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to mark OCR as inactive (for cleanup)
CREATE OR REPLACE FUNCTION mark_ocr_inactive(
  p_device_id UUID
)
RETURNS VOID AS $$
BEGIN
  -- Update device OCR status
  UPDATE devices 
  SET 
    ocr_active = false,
    updated_at = NOW()
  WHERE id = p_device_id;
  
  -- Update OCR status
  UPDATE ocr_status 
  SET 
    is_active = false,
    updated_at = NOW()
  WHERE device_id = p_device_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to record OCR error
CREATE OR REPLACE FUNCTION record_ocr_error(
  p_device_id UUID,
  p_error_message TEXT
)
RETURNS VOID AS $$
BEGIN
  -- Update OCR status with error
  UPDATE ocr_status 
  SET 
    last_error = p_error_message,
    error_count = error_count + 1,
    updated_at = NOW()
  WHERE device_id = p_device_id;
  
  -- If too many errors, mark as inactive
  UPDATE ocr_status 
  SET 
    is_active = false,
    updated_at = NOW()
  WHERE device_id = p_device_id 
  AND error_count >= 5; -- Mark inactive after 5 consecutive errors
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 