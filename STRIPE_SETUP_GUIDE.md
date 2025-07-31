# 🛡️ SafePlayAI Stripe Integration Setup Guide

## 📋 **Your Pricing Plans (Already Configured)**

Based on your app, here are the exact plans to set up in Stripe:

### **Monthly Plans:**
- **Single Device Protection**: $4.99/month (1 device)
- **Dual Device Protection**: $7.99/month (2 devices) 
- **Multi-Device Protection**: $10.99/month (10 devices)

### **Yearly Plans (with savings):**
- **Single Device Protection**: $49.90/year (save $9.98)
- **Dual Device Protection**: $79.90/year (save $15.98)
- **Multi-Device Protection**: $109.90/year (save $21.98)

---

## 🚀 **Step 1: Get Your Stripe Keys**

1. **Go to [Stripe Dashboard](https://dashboard.stripe.com/)**
2. **Copy your Secret Key:**
   - Go to Developers → API Keys
   - Copy the **Secret key** (starts with `sk_test_` for testing)

3. **Set up Webhook:**
   - Go to Developers → Webhooks
   - Add endpoint: `https://safeplayai-backend-v83k.onrender.com/api/webhook/stripe`
   - Select events: `checkout.session.completed`
   - Copy the **Webhook signing secret** (starts with `whsec_`)

---

## 🛒 **Step 2: Create Products in Stripe**

### **Create 6 Products (3 plans × 2 billing cycles):**

#### **Single Device Protection**
1. **Monthly Product:**
   - Name: "Single Device Protection (Monthly)"
   - Price: $4.99/month
   - Price ID: `price_single_monthly`

2. **Yearly Product:**
   - Name: "Single Device Protection (Yearly)"
   - Price: $49.90/year
   - Price ID: `price_single_yearly`

#### **Dual Device Protection**
3. **Monthly Product:**
   - Name: "Dual Device Protection (Monthly)"
   - Price: $7.99/month
   - Price ID: `price_dual_monthly`

4. **Yearly Product:**
   - Name: "Dual Device Protection (Yearly)"
   - Price: $79.90/year
   - Price ID: `price_dual_yearly`

#### **Multi-Device Protection**
5. **Monthly Product:**
   - Name: "Multi-Device Protection (Monthly)"
   - Price: $10.99/month
   - Price ID: `price_multi_monthly`

6. **Yearly Product:**
   - Name: "Multi-Device Protection (Yearly)"
   - Price: $109.90/year
   - Price ID: `price_multi_yearly`

---

## ⚙️ **Step 3: Update Backend Environment Variables**

In your Render dashboard, add these environment variables:

```
STRIPE_SECRET_KEY=sk_test_your_secret_key_here
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret_here
```

---

## 🗄️ **Step 4: Create Database Tables**

In your Supabase dashboard, create these tables:

### **Customers Table:**
```sql
CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  plan_type TEXT NOT NULL,
  subscription_status TEXT DEFAULT 'active',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### **Licenses Table:**
```sql
CREATE TABLE licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES customers(id),
  license_key TEXT UNIQUE NOT NULL,
  device_count INTEGER NOT NULL,
  devices_used INTEGER DEFAULT 0,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### **Devices Table:**
```sql
CREATE TABLE devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  license_id UUID REFERENCES licenses(id),
  device_id TEXT NOT NULL,
  device_name TEXT,
  last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

---

## 🔗 **Step 5: Update Price IDs in Backend**

Replace the placeholder price IDs in `parent_backend.py` with your actual Stripe price IDs:

```python
pricing = {
    'single': {
        'monthly': {'price_id': 'price_1ABC123...', 'amount': 499},  # Your actual price ID
        'yearly': {'price_id': 'price_1DEF456...', 'amount': 4990},  # Your actual price ID
        'device_limit': 1
    },
    'dual': {
        'monthly': {'price_id': 'price_1GHI789...', 'amount': 799},  # Your actual price ID
        'yearly': {'price_id': 'price_1JKL012...', 'amount': 7990},  # Your actual price ID
        'device_limit': 2
    },
    'multi': {
        'monthly': {'price_id': 'price_1MNO345...', 'amount': 1099}, # Your actual price ID
        'yearly': {'price_id': 'price_1PQR678...', 'amount': 10990}, # Your actual price ID
        'device_limit': 10
    }
}
```

---

## ✅ **Step 6: Test the Integration**

1. **Deploy your updated backend** to Render
2. **Test payment flow** in your parent app
3. **Verify webhook** receives payment events
4. **Check database** for customer and license creation

---

## 🎯 **What Happens When a Customer Pays:**

1. **Customer selects plan** in your parent app
2. **Stripe checkout session** is created via your backend
3. **Customer completes payment** on Stripe's hosted page
4. **Webhook fires** to your backend
5. **Customer and license** are created in database
6. **License key** is generated for OCR app download

---

## 🔧 **Troubleshooting:**

- **Webhook not firing?** Check the webhook URL and secret
- **Price ID errors?** Verify all 6 price IDs are correct
- **Database errors?** Check table structure and permissions
- **Payment failing?** Test with Stripe's test card: `4242 4242 4242 4242`

---

## 📞 **Support:**

- **Stripe Support:** [support.stripe.com](https://support.stripe.com)
- **Your Backend URL:** `https://safeplayai-backend-v83k.onrender.com`
- **Test Mode:** Use test keys for development, live keys for production

**Your pricing is already perfectly configured in the frontend!** 🎉 