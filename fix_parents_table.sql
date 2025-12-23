-- Quick fix for parents table address issue
-- Run this in Supabase SQL Editor

-- Update the create_parent_safe function to include address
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
    -- Create new parent with address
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
  END IF;
  
  RETURN parent_id;
END;
$$ LANGUAGE plpgsql; 