#!/usr/bin/env python3
"""
Complete Payment Flow Test
Tests the entire payment-to-license flow
"""

import requests
import json
import time

# Test the complete payment flow
BACKEND_URL = 'http://localhost:5001'

def test_complete_payment_flow():
    """Test the complete payment flow"""
    print("Testing Complete Payment Flow...")
    
    # Test 1: Get payment links
    print("\n1. Testing Payment Link Generation...")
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
                    print(f"   ✅ {plan.title()} {cycle.title()}: ${result.get('price')}")
                    print(f"      URL: {result.get('payment_url')}")
                else:
                    print(f"   ❌ {plan.title()} {cycle.title()}: Failed")
                    
            except Exception as e:
                print(f"   ❌ {plan.title()} {cycle.title()}: Error - {e}")
    
    # Test 2: Simulate successful payment (admin create license)
    print("\n2. Testing License Creation After Payment...")
    try:
        test_data = {
            'email': 'test@safeplayai.com',
            'plan_type': 'dual',
            'payment_reference': 'pi_test_123456789'
        }
        
        response = requests.post(f"{BACKEND_URL}/api/admin/create-license", 
                               json=test_data)
        
        if response.status_code == 200:
            result = response.json()
            print("   ✅ License created successfully!")
            print(f"      License Key: {result.get('license_key')}")
            print(f"      Device Limit: {result.get('device_limit')}")
            print(f"      Expires: {result.get('expires_at')}")
            
            # Test 3: Validate the license
            print("\n3. Testing License Validation...")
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
                    print("   ✅ License validation successful!")
                    print(f"      Device registered successfully")
                else:
                    print(f"   ❌ License validation failed: {validate_result.get('error')}")
            else:
                print(f"   ❌ License validation request failed: {response.status_code}")
                
        else:
            print(f"   ❌ License creation failed: {response.status_code}")
            print(f"      Response: {response.text}")
            
    except Exception as e:
        print(f"   ❌ License creation error: {e}")
    
    # Test 4: Test OCR download with license
    print("\n4. Testing OCR Download with License...")
    try:
        download_data = {
            'license_key': license_key
        }
        
        response = requests.post(f"{BACKEND_URL}/api/download-ocr", 
                               json=download_data)
        
        if response.status_code == 200:
            result = response.json()
            print("   ✅ OCR download authorized!")
            print(f"      Download URL: {result.get('download_url')}")
            print(f"      Instructions: {result.get('instructions')}")
        else:
            print(f"   ❌ OCR download failed: {response.status_code}")
            print(f"      Response: {response.text}")
            
    except Exception as e:
        print(f"   ❌ OCR download error: {e}")
    
    print("\n🎉 Complete payment flow test completed!")
    return True

def simulate_real_payment_flow():
    """Simulate what happens when a real payment is made"""
    print("\n" + "="*60)
    print("SIMULATING REAL PAYMENT FLOW")
    print("="*60)
    
    print("\nStep 1: Parent visits website and selects plan")
    print("   - Parent chooses 'Dual Device Monthly Plan'")
    print("   - Parent clicks payment link")
    print("   - Parent redirected to Stripe checkout")
    
    print("\nStep 2: Parent completes payment on Stripe")
    print("   - Parent enters card details")
    print("   - Stripe processes payment")
    print("   - Payment succeeds")
    
    print("\nStep 3: Stripe sends webhook to your backend")
    print("   - Event: checkout.session.completed")
    print("   - Backend receives payment confirmation")
    print("   - Backend extracts customer email and plan type")
    
    print("\nStep 4: Backend creates customer in database")
    print("   - Creates customer record in 'customers' table")
    print("   - Generates unique license key")
    print("   - Creates license record in 'licenses' table")
    print("   - Sets device limit based on plan (2 for dual)")
    
    print("\nStep 5: Parent receives license key")
    print("   - Backend sends success response to Stripe")
    print("   - Parent redirected to success page")
    print("   - Parent receives license key via email or dashboard")
    
    print("\nStep 6: Parent downloads and installs OCR app")
    print("   - Parent downloads SafePlayAI_OCR.exe")
    print("   - Parent runs executable")
    print("   - App prompts for license key")
    print("   - App validates license with backend")
    print("   - App starts monitoring")
    
    print("\nStep 7: OCR app sends heartbeats")
    print("   - App sends periodic heartbeats to backend")
    print("   - Backend tracks device activity")
    print("   - Backend enforces device limits")
    
    print("\n✅ Payment flow simulation completed!")

if __name__ == "__main__":
    test_complete_payment_flow()
    simulate_real_payment_flow() 