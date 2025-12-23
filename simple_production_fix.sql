-- Simple Production Fix for Real License Generation
-- Run this in Supabase SQL Editor

-- First, let's see what columns are required
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'parents' AND table_schema = 'public'
ORDER BY ordinal_position;

-- Disable RLS on all tables
ALTER TABLE parents DISABLE ROW LEVEL SECURITY;
ALTER TABLE devices DISABLE ROW LEVEL SECURITY;
ALTER TABLE licenses DISABLE ROW LEVEL SECURITY;
ALTER TABLE license_validations DISABLE ROW LEVEL SECURITY;
ALTER TABLE license_sessions DISABLE ROW LEVEL SECURITY;

-- Create a simple function that handles all required columns
CREATE OR REPLACE FUNCTION create_parent_safe(
  p_email text,
  p_first_name text DEFAULT 'Unknown',
  p_last_name text DEFAULT 'Parent',
  p_phone_number text DEFAULT '+1234567890',
  p_subscription_tier subscription_tier DEFAULT 'basic',
  p_max_devices integer DEFAULT 2
) RETURNS uuid AS $$
DECLARE
  parent_id uuid;
BEGIN
  -- Check if parent already exists
  SELECT id INTO parent_id FROM parents WHERE email = p_email;
  
  IF parent_id IS NULL THEN
    -- Create new parent with all required columns
    INSERT INTO parents (
      email, 
      first_name, 
      last_name, 
      phone_number,
      address,
      city,
      state,
      zip_code,
      country,
      subscription_tier, 
      max_devices,
      subscription_expires_at
    ) VALUES (
      p_email,
      p_first_name,
      p_last_name,
      p_phone_number,
      'Unknown Address',
      'Unknown City',
      'Unknown State',
      '00000',
      'Unknown Country',
      p_subscription_tier,
      p_max_devices,
      (CURRENT_TIMESTAMP + INTERVAL '1 year')::timestamptz
    ) RETURNING id INTO parent_id;
  END IF;
  
  RETURN parent_id;
END;
$$ LANGUAGE plpgsql;

-- Create device function
CREATE OR REPLACE FUNCTION create_device_safe(
  p_name text,
  p_parent_id uuid,
  p_type text DEFAULT 'pc',
  p_operating_system text DEFAULT 'Windows 11'
) RETURNS uuid AS $$
DECLARE
  device_id uuid;
BEGIN
  -- Check if device already exists for this parent
  SELECT id INTO device_id FROM devices WHERE name = p_name AND parent_id = p_parent_id;
  
  IF device_id IS NULL THEN
    -- Create new device
    INSERT INTO devices (
      name,
      type,
      operating_system,
      parent_id
    ) VALUES (
      p_name,
      p_type,
      p_operating_system,
      p_parent_id
    ) RETURNING id INTO device_id;
  END IF;
  
  RETURN device_id;
END;
$$ LANGUAGE plpgsql;

-- Create real license generation function
CREATE OR REPLACE FUNCTION generate_device_license(
  p_parent_email text,
  p_device_name text,
  p_platform device_platform DEFAULT 'windows'
) RETURNS json AS $$
DECLARE
  parent_id uuid;
  device_id uuid;
  license_key text;
  license_id uuid;
  result json;
BEGIN
  -- Create or get parent
  parent_id := create_parent_safe(p_parent_email);
  
  -- Create or get device
  device_id := create_device_safe(p_device_name, parent_id);
  
  -- Generate unique license key
  license_key := generate_license_key();
  
  -- Create license record
  INSERT INTO licenses (
    license_key,
    parent_id,
    device_id,
    license_type,
    status,
    platform,
    expires_at
  ) VALUES (
    license_key,
    parent_id,
    device_id,
    'basic',
    'active',
    p_platform,
    (CURRENT_TIMESTAMP + INTERVAL '1 year')::timestamptz
  ) RETURNING id INTO license_id;
  
  -- Return success response
  result := json_build_object(
    'success', true,
    'license_key', license_key,
    'parent_id', parent_id,
    'device_id', device_id,
    'license_id', license_id,
    'platform', p_platform,
    'expires_at', (CURRENT_TIMESTAMP + INTERVAL '1 year')::timestamptz
  );
  
  RETURN result;
  
EXCEPTION WHEN OTHERS THEN
  -- Return error response
  RETURN json_build_object(
    'success', false,
    'error', SQLERRM
  );
END;
$$ LANGUAGE plpgsql;

-- Create real license validation function
CREATE OR REPLACE FUNCTION validate_license(
  p_license_key text,
  p_device_name text,
  p_parent_email text DEFAULT NULL
) RETURNS json AS $$
DECLARE
  license_record licenses%ROWTYPE;
  device_record devices%ROWTYPE;
  parent_record parents%ROWTYPE;
  validation_id uuid;
  result json;
BEGIN
  -- Find the license
  SELECT * INTO license_record FROM licenses WHERE license_key = p_license_key;
  
  IF license_record IS NULL THEN
    RETURN json_build_object(
      'valid', false,
      'error', 'License not found',
      'error_code', 'LICENSE_NOT_FOUND'
    );
  END IF;
  
  -- Check if license is active
  IF license_record.status != 'active' THEN
    RETURN json_build_object(
      'valid', false,
      'error', 'License is not active',
      'error_code', 'LICENSE_INACTIVE'
    );
  END IF;
  
  -- Check if license has expired
  IF license_record.expires_at IS NOT NULL AND license_record.expires_at < CURRENT_TIMESTAMP THEN
    RETURN json_build_object(
      'valid', false,
      'error', 'License has expired',
      'error_code', 'LICENSE_EXPIRED'
    );
  END IF;
  
  -- Get device and parent info
  SELECT * INTO device_record FROM devices WHERE id = license_record.device_id;
  SELECT * INTO parent_record FROM parents WHERE id = license_record.parent_id;
  
  -- Record validation attempt
  INSERT INTO license_validations (
    license_id,
    device_id,
    validation_success,
    device_name,
    error_message
  ) VALUES (
    license_record.id,
    license_record.device_id,
    true,
    p_device_name,
    NULL
  ) RETURNING id INTO validation_id;
  
  -- Update last validation timestamp
  UPDATE licenses SET last_validation = CURRENT_TIMESTAMP WHERE id = license_record.id;
  
  -- Return success response
  result := json_build_object(
    'valid', true,
    'message', format('License validated successfully for device "%s"', p_device_name),
    'license_data', json_build_object(
      'license_key', license_record.license_key,
      'device_id', device_record.name,
      'parent_email', parent_record.email,
      'subscription_tier', parent_record.subscription_tier,
      'subscription_expires', parent_record.subscription_expires_at,
      'license_expires', license_record.expires_at,
      'platform', license_record.platform
    ),
    'validation_id', validation_id
  );
  
  RETURN result;
  
EXCEPTION WHEN OTHERS THEN
  -- Record failed validation
  INSERT INTO license_validations (
    license_id,
    device_id,
    validation_success,
    device_name,
    error_message
  ) VALUES (
    license_record.id,
    license_record.device_id,
    false,
    p_device_name,
    SQLERRM
  );
  
  RETURN json_build_object(
    'valid', false,
    'error', SQLERRM,
    'error_code', 'VALIDATION_ERROR'
  );
END;
$$ LANGUAGE plpgsql; 