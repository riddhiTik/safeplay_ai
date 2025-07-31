# PayPal Integration Setup Guide

## 🚀 Setting Up PayPal for SafePlayAI

### 1. PayPal Developer Account Setup

1. **Create PayPal Developer Account**
   - Go to [developer.paypal.com](https://developer.paypal.com)
   - Sign up for a developer account
   - Complete the verification process

2. **Create a PayPal App**
   - Go to "My Apps & Credentials"
   - Click "Create App"
   - Name it "SafePlayAI"
   - Select "Business" account type

3. **Get Your Credentials**
   - Copy your **Client ID** and **Client Secret**
   - These will be used in your environment variables

### 2. Environment Variables

Create a `.env` file in your project root with:

```env
# PayPal Configuration
PAYPAL_CLIENT_ID=your_paypal_client_id_here
PAYPAL_CLIENT_SECRET=your_paypal_client_secret_here
PAYPAL_ENVIRONMENT=sandbox

# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your_supabase_anon_key_here
SUPABASE_SERVICE_KEY=your_supabase_service_key_here
```

### 3. Frontend Configuration

In your React app, create a `.env` file:

```env
REACT_APP_PAYPAL_CLIENT_ID=your_paypal_client_id_here
```

### 4. PayPal Plans Configuration

The system supports these subscription plans:

| Plan | Monthly Price | Yearly Price | Devices |
|------|---------------|--------------|---------|
| Single Device | $4.99 | $49.90 | 1 |
| Dual Device | $7.99 | $79.90 | 2 |
| Multi Device | $10.99 | $109.90 | 10 |

### 5. Testing

1. **Sandbox Mode** (Default)
   - Use PayPal sandbox accounts for testing
   - Create test accounts in PayPal Developer Dashboard
   - Test payments won't charge real money

2. **Production Mode**
   - Change `PAYPAL_ENVIRONMENT` to `production`
   - Use real PayPal business account
   - Real payments will be processed

### 6. Webhook Setup (Optional)

For production, set up PayPal webhooks:

1. Go to PayPal Developer Dashboard
2. Navigate to Webhooks
3. Add webhook URL: `https://your-domain.com/api/paypal/webhook`
4. Select events: `PAYMENT.CAPTURE.COMPLETED`

### 7. Security Notes

- Never commit your PayPal credentials to version control
- Use environment variables for all sensitive data
- Keep your Client Secret secure
- Use HTTPS in production

### 8. Troubleshooting

**Common Issues:**

1. **"Failed to get PayPal access token"**
   - Check your Client ID and Secret
   - Verify environment variables are loaded

2. **"Failed to create PayPal order"**
   - Check internet connection
   - Verify PayPal API is accessible
   - Check order data format

3. **Payment not completing**
   - Check webhook configuration
   - Verify return/cancel URLs
   - Check browser console for errors

### 9. API Endpoints

The backend provides these PayPal endpoints:

- `POST /api/paypal/create-order` - Create payment order
- `POST /api/paypal/capture-payment` - Capture completed payment
- `POST /api/paypal/webhook` - Handle PayPal webhooks

### 10. Frontend Integration

The React app automatically:
- Loads PayPal SDK
- Renders PayPal buttons
- Handles payment completion
- Shows payment status

## 🎯 Next Steps

1. Set up your PayPal developer account
2. Add your credentials to environment variables
3. Test the payment flow in sandbox mode
4. Deploy to production when ready
5. Set up webhooks for production

## 📞 Support

If you need help:
- Check PayPal Developer Documentation
- Review the code comments
- Test with sandbox accounts first
- Contact your development team 