-- Simple test function to check if function creation works
CREATE OR REPLACE FUNCTION test_simple_function()
RETURNS TEXT AS $$
BEGIN
  RETURN 'Hello from test function';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Test the function
SELECT test_simple_function(); 