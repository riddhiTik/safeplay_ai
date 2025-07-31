# SafePlayAI Complete Setup Guide

## 🚀 **Quick Start (5 minutes)**

### 1. Fix Development Environment
```powershell
# Run the PowerShell script to fix environment issues
.\start_dev.ps1
```

### 2. Set Up Stripe (if you have Stripe account)
```bash
# Install Stripe CLI and set your secret key
export STRIPE_SECRET_KEY=sk_test_your_key_here
python setup_stripe.py
```

### 3. Fix Database Schema
```sql
-- Run this in your Supabase SQL editor
-- Copy and paste the contents of fix_database_schema.sql
```

## 📋 **Detailed Setup Instructions**

### Phase 1: Environment Setup

#### 1.1 Fix PowerShell Issues
The PowerShell `&&` operator doesn't work in older versions. Use the provided script:

```powershell
# Instead of: cd parent-app && npm run dev
# Use: .\start_dev.ps1
```

#### 1.2 Install Dependencies
```bash
cd parent-app
npm install
```

#### 1.3 Set Up Environment Variables
Create `.env` file in `parent-app/` directory:

```env
# Supabase Configuration
VITE_SUPABASE_URL=https://fkriutxzvkahljyrovvh.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrcml1dHh6dmthaGxqeXJvdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM0NjE3NTIsImV4cCI6MjA2OTAzNzc1Mn0.qFrDszLGLj0L3WBc3dZFGlqCyla222nAG6vikhaHDrY

# Stripe Configuration (Test Keys)
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_publishable_key_here

# Backend API URL
VITE_BACKEND_URL=https://safeplayai-backend-v83k.onrender.com

# Development Settings
VITE_DEV_MODE=true
VITE_ENABLE_MOCK_DATA=true
```

### Phase 2: Stripe Integration

#### 2.1 Create Stripe Account
1. Go to [stripe.com](https://stripe.com)
2. Create an account
3. Get your test API keys from the dashboard

#### 2.2 Set Up Stripe Products
```bash
# Install Stripe Python library
pip install stripe

# Set your Stripe secret key
export STRIPE_SECRET_KEY=sk_test_your_key_here

# Run the setup script
python setup_stripe.py
```

This will:
- Create 3 products (Single, Dual, Multi device plans)
- Create monthly and yearly prices for each
- Update the backend configuration
- Create webhook endpoints

#### 2.3 Test Stripe Integration
Use these test card numbers:
- **Success**: `4242 4242 4242 4242`
- **Decline**: `4000 0000 0000 0002`
- **Expired**: `4000 0000 0000 0069`

### Phase 3: Database Schema

#### 3.1 Fix Supabase Schema
1. Go to your Supabase dashboard
2. Navigate to SQL Editor
3. Copy and paste the contents of `fix_database_schema.sql`
4. Run the script

This will:
- Allow NULL values for unauthenticated alerts
- Add performance indexes
- Set up proper RLS policies
- Create helper functions

#### 3.2 Verify Database Setup
```sql
-- Test the setup
SELECT * FROM dashboard_stats;
SELECT get_parent_dashboard_stats('00000000-0000-0000-0000-000000000000');
```

### Phase 4: Backend Configuration

#### 4.1 Update Backend Environment
Create `.env` file in the root directory:

```env
# Supabase Configuration
SUPABASE_URL=https://fkriutxzvkahljyrovvh.supabase.co
SUPABASE_KEY=your_supabase_service_role_key
SUPABASE_SERVICE_KEY=your_supabase_service_role_key

# Stripe Configuration
STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret

# Backend Configuration
PORT=5001
FLASK_ENV=development
```

#### 4.2 Test Backend
```bash
# Install Python dependencies
pip install -r requirements.txt

# Start the backend server
python parent_backend.py
```

### Phase 5: Frontend Testing

#### 5.1 Start Development Server
```powershell
# Use the PowerShell script
.\start_dev.ps1

# Or manually:
cd parent-app
npm run dev
```

#### 5.2 Test the Application
1. Open http://localhost:5173
2. Test registration flow
3. Test subscription selection
4. Test payment flow (with test cards)
5. Test device registration
6. Test alert dashboard

## 🧪 **Testing Checklist**

### ✅ Environment Setup
- [ ] PowerShell script runs without errors
- [ ] Node.js and npm are installed
- [ ] Dependencies are installed
- [ ] Environment variables are set

### ✅ Stripe Integration
- [ ] Stripe products and prices are created
- [ ] Backend price IDs are updated
- [ ] Payment flow redirects to Stripe
- [ ] Test payments work with test cards

### ✅ Database Schema
- [ ] Schema fixes are applied
- [ ] RLS policies are working
- [ ] Indexes are created
- [ ] Helper functions are working

### ✅ Backend API
- [ ] Backend server starts without errors
- [ ] API endpoints respond correctly
- [ ] Stripe webhooks are configured
- [ ] Database connections work

### ✅ Frontend Application
- [ ] Development server starts
- [ ] Registration flow works
- [ ] Login/logout works
- [ ] Subscription selection works
- [ ] Payment flow works
- [ ] Dashboard displays correctly
- [ ] Device registration works
- [ ] Alert viewing works

## 🚨 **Common Issues and Solutions**

### Issue 1: PowerShell Command Errors
**Problem**: `&&` operator not recognized
**Solution**: Use the provided `start_dev.ps1` script

### Issue 2: Stripe Price IDs Not Found
**Problem**: Backend uses hardcoded price IDs
**Solution**: Run `python setup_stripe.py` to create real products

### Issue 3: Database NOT NULL Constraints
**Problem**: Can't insert alerts without parent_id
**Solution**: Run the database schema fixes

### Issue 4: CORS Errors
**Problem**: Frontend can't connect to backend
**Solution**: Check backend CORS configuration and URLs

### Issue 5: Environment Variables Not Loading
**Problem**: Vite not reading .env file
**Solution**: Ensure .env file is in parent-app directory and variables start with VITE_

## 📊 **Monitoring and Debugging**

### Backend Logs
```bash
# Check backend logs
python parent_backend.py

# Look for these messages:
# - "Supabase client initialized successfully"
# - "Stripe checkout session created"
# - "Alert stored in Supabase"
```

### Frontend Console
```javascript
// Open browser dev tools and check console for:
// - Supabase connection status
// - Stripe checkout redirects
// - API call responses
```

### Database Queries
```sql
-- Check if alerts are being stored
SELECT COUNT(*) FROM alerts;

-- Check recent alerts
SELECT * FROM alerts ORDER BY created_at DESC LIMIT 10;

-- Check subscription status
SELECT * FROM subscriptions WHERE status = 'active';
```

## 🎯 **Next Steps After Setup**

1. **Test Complete Flow**
   - Register a new parent account
   - Select a subscription plan
   - Complete payment with test card
   - Register a device
   - Generate test alerts

2. **Production Deployment**
   - Set up production Stripe keys
   - Deploy backend to production
   - Deploy frontend to Vercel/Netlify
   - Set up monitoring and logging

3. **Advanced Features**
   - Implement real-time notifications
   - Add email/SMS alerts
   - Create advanced analytics
   - Add child profile management

## 📞 **Support**

If you encounter issues:

1. Check the console logs for error messages
2. Verify all environment variables are set correctly
3. Ensure database schema fixes are applied
4. Test with the provided test data
5. Check the troubleshooting section above

## 🎉 **Success Indicators**

You'll know everything is working when:

- ✅ Parent app loads at http://localhost:5173
- ✅ Registration flow completes successfully
- ✅ Stripe payment redirects to checkout
- ✅ Backend API responds to requests
- ✅ Alerts are stored in database
- ✅ Dashboard displays data correctly

The system is now ready for development and testing! 