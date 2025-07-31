import requests
import json

# Test the payment and license system
BACKEND_URL = 'http://localhost:5001'  # Local backend

def test_payment_system():
    """Test the complete payment and license system"""
    print("Testing SafePlayAI Payment System...")
    
    # Test 1: Health check
    print("\n1. Testing backend health...")
    try:
        response = requests.get(f"{BACKEND_URL}/health")
        if response.status_code == 200:
            print("Backend is healthy")
            data = response.json()
            print(f"   Supabase connected: {data.get('supabase_connected', False)}")
            print(f"   Stripe available: {data.get('stripe_available', False)}")
        else:
            print(f"Backend health check failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"Backend health check error: {e}")
        return False
    
    # Test 2: Create a test customer and license
    print("\n2. Testing customer and license creation...")
    try:
        test_data = {
            'email': 'test@safeplayai.com',
            'plan_type': 'dual'
        }
        
        # Test the admin endpoint
        response = requests.post(f"{BACKEND_URL}/api/admin/create-license", 
                               json=test_data)
        
        if response.status_code == 200:
            result = response.json()
            print("Customer and license created successfully!")
            print(f"   License Key: {result.get('license_key', 'N/A')}")
            print(f"   Device Limit: {result.get('device_limit', 'N/A')}")
            print(f"   Expires: {result.get('expires_at', 'N/A')}")
            
            # Test 3: Validate the license
            print("\n3. Testing license validation...")
            license_key = result.get('license_key')
            device_id = 'test-device-123'
            
            validate_data = {
                'license_key': license_key,
                'device_id': device_id
            }
            
            response = requests.post(f"{BACKEND_URL}/api/validate-license", 
                                   json=validate_data)
            
            if response.status_code == 200:
                validate_result = response.json()
                if validate_result.get('valid'):
                    print("License validation successful!")
                else:
                    print(f"License validation failed: {validate_result.get('error')}")
            else:
                print(f"License validation request failed: {response.status_code}")
                
        else:
            print(f"Customer creation failed: {response.status_code}")
            print(f"   Response: {response.text}")
            
    except Exception as e:
        print(f"Customer creation error: {e}")
    
    # Test 4: Test payment link generation
    print("\n4. Testing payment link generation...")
    try:
        payment_data = {
            'plan_type': 'dual',
            'billing_cycle': 'monthly',
            'email': 'test@safeplayai.com'
        }
        
        response = requests.post(f"{BACKEND_URL}/api/get-payment-link", 
                               json=payment_data)
        
        if response.status_code == 200:
            result = response.json()
            print("Payment link generated successfully!")
            print(f"   Payment URL: {result.get('payment_url', 'N/A')}")
            print(f"   Price: ${result.get('price', 'N/A')}")
            print(f"   Device Limit: {result.get('device_limit', 'N/A')}")
        else:
            print(f"Payment link generation failed: {response.status_code}")
            print(f"   Response: {response.text}")
            
    except Exception as e:
        print(f"Payment link error: {e}")
    
    # Test 5: Test all payment plans
    print("\n5. Testing all payment plans...")
    plans = ['single', 'dual', 'multi']
    cycles = ['monthly', 'yearly']
    
    for plan in plans:
        for cycle in cycles:
            try:
                payment_data = {
                    'plan_type': plan,
                    'billing_cycle': cycle,
                    'email': 'test@safeplayai.com'
                }
                
                response = requests.post(f"{BACKEND_URL}/api/get-payment-link", 
                                       json=payment_data)
                
                if response.status_code == 200:
                    result = response.json()
                    print(f"   {plan.title()} {cycle.title()}: ${result.get('price')} - {result.get('payment_url')[:50]}...")
                else:
                    print(f"   {plan.title()} {cycle.title()}: Failed")
                    
            except Exception as e:
                print(f"   {plan.title()} {cycle.title()}: Error - {e}")
    
    print("\nPayment system test completed!")
    return True

if __name__ == "__main__":
    test_payment_system() 