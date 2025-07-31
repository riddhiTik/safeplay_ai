#!/usr/bin/env python3
"""
Test script for PayPal integration
"""

import os
import requests
import json

# PayPal Configuration - Direct assignment for testing
PAYPAL_CLIENT_ID = 'AQTl4Hs98okQaBM4eGpNRtsxRjtQ0yMLanMQ6WxZso-GKuIgsLRbHH5TAzUwJ1pnzuIOSvK0X_dori1n'
PAYPAL_CLIENT_SECRET = 'EJhQIk51anNNw-WpCGHZ9SC3GqBwZwxatKruNHQZlTOeGg1hKSJNB4HZlO04gb6jGZeK3aNMgjV26quz'
PAYPAL_BASE_URL = 'https://api-m.sandbox.paypal.com'  # Use sandbox for testing

def test_paypal_connection():
    """Test PayPal API connection"""
    print("🔧 Testing PayPal Integration")
    print("=" * 50)
    
    # Test 1: Get access token
    print("1. Testing PayPal access token...")
    try:
        auth_url = f"{PAYPAL_BASE_URL}/v1/oauth2/token"
        auth_data = {
            'grant_type': 'client_credentials'
        }
        import base64
        credentials = f"{PAYPAL_CLIENT_ID}:{PAYPAL_CLIENT_SECRET}"
        encoded_credentials = base64.b64encode(credentials.encode()).decode()
        
        auth_headers = {
            'Authorization': f'Basic {encoded_credentials}',
            'Content-Type': 'application/x-www-form-urlencoded'
        }
        
        response = requests.post(auth_url, data=auth_data, headers=auth_headers)
        
        if response.status_code == 200:
            access_token = response.json()['access_token']
            print(" Access token obtained successfully")
            print(f"   Token: {access_token[:20]}...")
        else:
            print(f" Failed to get access token: {response.status_code}")
            print(f"   Response: {response.text}")
            return False
            
    except Exception as e:
        print(f" Error getting access token: {e}")
        return False
    
    # Test 2: Create a test order
    print("\n2. Testing order creation...")
    try:
        order_url = f"{PAYPAL_BASE_URL}/v2/checkout/orders"
        order_data = {
            "intent": "CAPTURE",
            "purchase_units": [
                {
                    "amount": {
                        "currency_code": "USD",
                        "value": "4.99"
                    },
                    "description": "SafePlayAI Single Device Protection - Test",
                    "custom_id": "single-device",
                    "invoice_id": f"TEST-{os.urandom(4).hex().upper()}"
                }
            ],
            "application_context": {
                "return_url": "https://safeplayai.com/payment-success",
                "cancel_url": "https://safeplayai.com/payment-cancelled",
                "brand_name": "SafePlayAI",
                "landing_page": "LOGIN",
                "user_action": "PAY_NOW",
                "shipping_preference": "NO_SHIPPING"
            }
        }
        
        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }
        
        response = requests.post(order_url, json=order_data, headers=headers)
        
        if response.status_code == 201:
            order_response = response.json()
            order_id = order_response['id']
            print("✅ Test order created successfully")
            print(f"   Order ID: {order_id}")
            print(f"   Status: {order_response['status']}")
            
            # Test 3: Get order details
            print("\n3. Testing order retrieval...")
            get_order_url = f"{PAYPAL_BASE_URL}/v2/checkout/orders/{order_id}"
            get_response = requests.get(get_order_url, headers=headers)
            
            if get_response.status_code == 200:
                print("✅ Order details retrieved successfully")
                order_details = get_response.json()
                print(f"   Intent: {order_details['intent']}")
                print(f"   Status: {order_details['status']}")
                print(f"   Amount: ${order_details['purchase_units'][0]['amount']['value']}")
            else:
                print(f"❌ Failed to get order details: {get_response.status_code}")
                
        else:
            print(f"❌ Failed to create test order: {response.status_code}")
            print(f"   Response: {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ Error creating test order: {e}")
        return False
    
    print("\n" + "=" * 50)
    print("🎉 PayPal integration test completed successfully!")
    print("✅ Your PayPal configuration is working correctly")
    print("\n📝 Next steps:")
    print("1. Update your environment variables with real credentials")
    print("2. Test the full payment flow in your application")
    print("3. Set up webhooks for production")
    
    return True

def test_backend_endpoints():
    """Test backend PayPal endpoints"""
    print("\n🔧 Testing Backend PayPal Endpoints")
    print("=" * 50)
    
    base_url = "http://localhost:5000"  # Adjust if your backend runs on different port
    
    # Test create order endpoint
    print("1. Testing /api/paypal/create-order...")
    try:
        create_order_data = {
            "planId": "single-device",
            "planName": "Single Device Protection",
            "amount": 4.99,
            "email": "test@example.com",
            "currency": "USD"
        }
        
        response = requests.post(f"{base_url}/api/paypal/create-order", json=create_order_data)
        
        if response.status_code == 200:
            print("✅ Create order endpoint working")
            order_data = response.json()
            print(f"   Order ID: {order_data.get('orderId', 'N/A')}")
            print(f"   Status: {order_data.get('status', 'N/A')}")
        else:
            print(f"❌ Create order endpoint failed: {response.status_code}")
            print(f"   Response: {response.text}")
            
    except Exception as e:
        print(f"❌ Error testing create order endpoint: {e}")
    
    print("\n📝 Backend endpoint test completed!")
    print("Make sure your backend server is running on the correct port")

if __name__ == "__main__":
    print("🚀 SafePlayAI PayPal Integration Test")
    print("=" * 50)
    
    # Check environment variables
    if PAYPAL_CLIENT_ID == 'your_paypal_client_id':
        print("⚠️  Warning: PayPal credentials not configured")
        print("Please set PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET environment variables")
        print("See PAYPAL_SETUP_GUIDE.md for setup instructions")
        exit(1)
    
    # Run tests
    paypal_success = test_paypal_connection()
    
    if paypal_success:
        test_backend_endpoints()
    
    print("\n🎯 Test completed!") 