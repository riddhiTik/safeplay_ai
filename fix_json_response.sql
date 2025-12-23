-- Fix JSON response issue in validate_license function
-- Run this in Supabase SQL Editor

-- Update the validate_license function to return proper JSON
CREATE OR REPLACE FUNCTION validate_license(
  p_license_key text,
  p_device_name text,
  p_parent_email text DEFAULT NULL
) RETURNS json AS $$
DECLARE
  v_license_record licenses%ROWTYPE;
  v_device_record devices%ROWTYPE;
  v_parent_record parents%ROWTYPE;
  v_validation_id uuid;
  v_result json;
BEGIN
  -- Find the license
  SELECT * INTO v_license_record FROM licenses WHERE license_key = p_license_key;
  
  IF v_license_record IS NULL THEN
    RETURN json_build_object(
      'valid', false,
      'error', 'License not found',
      'error_code', 'LICENSE_NOT_FOUND'
    );
  END IF;
  
  -- Check if license is active
  IF v_license_record.status != 'active' THEN
    RETURN json_build_object(
      'valid', false,
      'error', 'License is not active',
      'error_code', 'LICENSE_INACTIVE'
    );
  END IF;
  
  -- Check if license has expired
  IF v_license_record.expires_at IS NOT NULL AND v_license_record.expires_at < CURRENT_TIMESTAMP THEN
    RETURN json_build_object(
      'valid', false,
      'error', 'License has expired',
      'error_code', 'LICENSE_EXPIRED'
    );
  END IF;
  
  -- Get device and parent info
  SELECT * INTO v_device_record FROM devices WHERE id = v_license_record.device_id;
  SELECT * INTO v_parent_record FROM parents WHERE id = v_license_record.parent_id;
  
  -- Record validation attempt
  INSERT INTO license_validations (
    license_id, device_id, validation_success, device_name, error_message
  ) VALUES (
    v_license_record.id, v_license_record.device_id, true, p_device_name, NULL
  ) RETURNING id INTO v_validation_id;
  
  -- Update last validation timestamp
  UPDATE licenses SET last_validation = CURRENT_TIMESTAMP WHERE id = v_license_record.id;
  
  -- Return success response with proper JSON formatting
  RETURN json_build_object(
    'valid', true,
    'message', format('License validated successfully for device "%s"', p_device_name),
    'license_data', json_build_object(
      'license_key', v_license_record.license_key,
      'device_id', v_device_record.name,
      'parent_email', v_parent_record.email,
      'subscription_tier', v_parent_record.subscription_tier,
      'subscription_expires', v_parent_record.subscription_expires_at,
      'license_expires', v_license_record.expires_at,
      'platform', v_license_record.platform
    ),
    'validation_id', v_validation_id
  );
  
EXCEPTION WHEN OTHERS THEN
  -- Return error response with proper JSON formatting
  RETURN json_build_object(
    'valid', false,
    'error', SQLERRM,
    'error_code', 'VALIDATION_ERROR'
  );
END;
$$ LANGUAGE plpgsql; 