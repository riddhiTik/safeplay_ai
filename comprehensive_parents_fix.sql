-- Comprehensive fix for parents table
-- Run this in Supabase SQL Editor

-- First, let's see what columns exist
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'parents' AND table_schema = 'public';

-- Update the create_parent_safe function with all possible columns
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
    -- Create new parent with all possible required columns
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
      subscription_expires_at,
      created_at,
      updated_at
    ) VALUES (
      p_email,
      p_first_name,
      p_last_name,
      p_phone_number,
      COALESCE((SELECT address FROM parents LIMIT 1), 'Unknown Address'),
      COALESCE((SELECT city FROM parents LIMIT 1), 'Unknown City'),
      COALESCE((SELECT state FROM parents LIMIT 1), 'Unknown State'),
      COALESCE((SELECT zip_code FROM parents LIMIT 1), '00000'),
      COALESCE((SELECT country FROM parents LIMIT 1), 'Unknown Country'),
      p_subscription_tier,
      p_max_devices,
      (CURRENT_TIMESTAMP + INTERVAL '1 year')::timestamptz,
      CURRENT_TIMESTAMP,
      CURRENT_TIMESTAMP
    ) RETURNING id INTO parent_id;
  END IF;
  
  RETURN parent_id;
  
EXCEPTION WHEN OTHERS THEN
  -- If the above fails, try with minimal columns
  INSERT INTO parents (
    email, 
    first_name, 
    last_name, 
    phone_number,
    address,
    subscription_tier, 
    max_devices,
    subscription_expires_at
  ) VALUES (
    p_email,
    p_first_name,
    p_last_name,
    p_phone_number,
    'Unknown Address',
    p_subscription_tier,
    p_max_devices,
    (CURRENT_TIMESTAMP + INTERVAL '1 year')::timestamptz
  ) RETURNING id INTO parent_id;
  
  RETURN parent_id;
END;
$$ LANGUAGE plpgsql; 