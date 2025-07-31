#!/usr/bin/env python3
"""
SafePlayAI Stripe Setup Script
Creates products and prices for the subscription plans
"""

import stripe
import os
import json

# Initialize Stripe (use test key for development)
stripe.api_key = os.environ.get('STRIPE_SECRET_KEY', 'sk_test_...')

def create_stripe_products():
    """Create Stripe products and prices for SafePlayAI plans"""
    
    print("🛠️ Setting up Stripe products and prices for SafePlayAI...")
    
    # Define the plans
    plans = {
        'single': {
            'name': 'SafePlayAI Single Device',
            'description': 'Protect one gaming device with AI-powered monitoring',
            'monthly_price': 499,  # $4.99
            'yearly_price': 4990,  # $49.92
            'device_limit': 1
        },
        'dual': {
            'name': 'SafePlayAI Dual Device',
            'description': 'Protect two gaming devices with AI-powered monitoring',
            'monthly_price': 799,  # $7.99
            'yearly_price': 7990,  # $79.92
            'device_limit': 2
        },
        'multi': {
            'name': 'SafePlayAI Multi Device',
            'description': 'Protect up to 10 gaming devices with AI-powered monitoring',
            'monthly_price': 1099,  # $10.99
            'yearly_price': 10990,  # $109.92
            'device_limit': 10
        }
    }
    
    created_products = {}
    
    for plan_type, plan_config in plans.items():
        print(f"\n📦 Creating product: {plan_config['name']}")
        
        # Create product
        product = stripe.Product.create(
            name=plan_config['name'],
            description=plan_config['description'],
            metadata={
                'plan_type': plan_type,
                'device_limit': str(plan_config['device_limit'])
            }
        )
        
        print(f"✅ Product created: {product.id}")
        
        # Create monthly price
        monthly_price = stripe.Price.create(
            product=product.id,
            unit_amount=plan_config['monthly_price'],
            currency='usd',
            recurring={'interval': 'month'},
            metadata={
                'plan_type': plan_type,
                'billing_cycle': 'monthly',
                'device_limit': str(plan_config['device_limit'])
            }
        )
        
        print(f"✅ Monthly price created: {monthly_price.id} - ${plan_config['monthly_price']/100:.2f}/month")
        
        # Create yearly price
        yearly_price = stripe.Price.create(
            product=product.id,
            unit_amount=plan_config['yearly_price'],
            currency='usd',
            recurring={'interval': 'year'},
            metadata={
                'plan_type': plan_type,
                'billing_cycle': 'yearly',
                'device_limit': str(plan_config['device_limit'])
            }
        )
        
        print(f"✅ Yearly price created: {yearly_price.id} - ${plan_config['yearly_price']/100:.2f}/year")
        
        created_products[plan_type] = {
            'product_id': product.id,
            'monthly_price_id': monthly_price.id,
            'yearly_price_id': yearly_price.id,
            'device_limit': plan_config['device_limit']
        }
    
    # Save the configuration
    config = {
        'products': created_products,
        'stripe_config': {
            'publishable_key': os.environ.get('STRIPE_PUBLISHABLE_KEY', 'pk_test_...'),
            'secret_key': os.environ.get('STRIPE_SECRET_KEY', 'sk_test_...')
        }
    }
    
    with open('stripe_config.json', 'w') as f:
        json.dump(config, f, indent=2)
    
    print(f"\n✅ Stripe configuration saved to stripe_config.json")
    print("\n📋 Configuration Summary:")
    for plan_type, details in created_products.items():
        print(f"  {plan_type.upper()}:")
        print(f"    Product: {details['product_id']}")
        print(f"    Monthly: {details['monthly_price_id']}")
        print(f"    Yearly: {details['yearly_price_id']}")
        print(f"    Devices: {details['device_limit']}")
    
    return created_products

def update_backend_config(products):
    """Update the backend configuration with the new price IDs"""
    
    print("\n🔄 Updating backend configuration...")
    
    # Read the current backend file
    with open('parent_backend.py', 'r') as f:
        content = f.read()
    
    # Update the pricing configuration
    pricing_section = """        # Define pricing based on your exact plans
        pricing = {
            'single': {
                'monthly': {'price_id': '%s', 'amount': 499},  # $4.99
                'yearly': {'price_id': '%s', 'amount': 4990},   # $49.92
                'device_limit': 1
            },
            'dual': {
                'monthly': {'price_id': '%s', 'amount': 799},    # $7.99
                'yearly': {'price_id': '%s', 'amount': 7990},     # $79.92
                'device_limit': 2
            },
            'multi': {
                'monthly': {'price_id': '%s', 'amount': 1099},  # $10.99
                'yearly': {'price_id': '%s', 'amount': 10990},   # $109.92
                'device_limit': 10
            }
        }""" % (
            products['single']['monthly_price_id'],
            products['single']['yearly_price_id'],
            products['dual']['monthly_price_id'],
            products['dual']['yearly_price_id'],
            products['multi']['monthly_price_id'],
            products['multi']['yearly_price_id']
        )
    
    # Replace the pricing section in the backend file
    import re
    pattern = r'# Define pricing based on your exact plans\s+pricing = \{.*?\}'
    content = re.sub(pattern, pricing_section, content, flags=re.DOTALL)
    
    # Write the updated content back
    with open('parent_backend.py', 'w') as f:
        f.write(content)
    
    print("✅ Backend configuration updated")

def create_webhook_endpoint():
    """Create a webhook endpoint for payment events"""
    
    print("\n🔗 Creating webhook endpoint...")
    
    webhook_url = "https://safeplayai-backend-v83k.onrender.com/api/webhook/stripe"
    
    try:
        webhook = stripe.WebhookEndpoint.create(
            url=webhook_url,
            enabled_events=[
                'checkout.session.completed',
                'customer.subscription.created',
                'customer.subscription.updated',
                'customer.subscription.deleted',
                'invoice.payment_succeeded',
                'invoice.payment_failed'
            ]
        )
        
        print(f"✅ Webhook created: {webhook.id}")
        print(f"🔗 Webhook URL: {webhook.url}")
        print(f"🔑 Webhook Secret: {webhook.secret}")
        
        # Save webhook secret to environment
        with open('.env', 'a') as f:
            f.write(f"\nSTRIPE_WEBHOOK_SECRET={webhook.secret}\n")
        
        print("✅ Webhook secret saved to .env")
        
    except Exception as e:
        print(f"❌ Failed to create webhook: {e}")
        print("⚠️ You'll need to create the webhook manually in the Stripe dashboard")

def main():
    """Main setup function"""
    
    print("🚀 SafePlayAI Stripe Setup")
    print("=" * 50)
    
    # Check if Stripe is configured
    if not os.environ.get('STRIPE_SECRET_KEY'):
        print("⚠️ STRIPE_SECRET_KEY not found in environment")
        print("Please set your Stripe secret key:")
        print("export STRIPE_SECRET_KEY=sk_test_...")
        return
    
    try:
        # Create products and prices
        products = create_stripe_products()
        
        # Update backend configuration
        update_backend_config(products)
        
        # Create webhook endpoint
        create_webhook_endpoint()
        
        print("\n🎉 Stripe setup complete!")
        print("\n📝 Next steps:")
        print("1. Update your environment variables with the webhook secret")
        print("2. Test the payment flow with test cards")
        print("3. Deploy the updated backend")
        
    except Exception as e:
        print(f"❌ Setup failed: {e}")
        print("Please check your Stripe configuration and try again")

if __name__ == '__main__':
    main() 