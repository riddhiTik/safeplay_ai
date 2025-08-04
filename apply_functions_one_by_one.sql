-- Apply OCR Functions One by One
-- This will help identify which function might be causing issues

-- Function 1: validate_device_license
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

-- Function 2: update_device_ocr_status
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

-- Function 3: update_ocr_heartbeat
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
    error_count = 0,
    updated_at = NOW()
  WHERE device_id = p_device_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function 4: get_device_ocr_status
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

-- Function 5: mark_ocr_inactive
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

-- Function 6: record_ocr_error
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
  AND error_count >= 5;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 