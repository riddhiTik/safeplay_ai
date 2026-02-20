# Chrome Web Store Submission Guide

## Prerequisites
- Google account
- $5 one-time developer registration fee
- Extension files ready for upload

## Step 1: Create Chrome Web Store Developer Account

1. **Go to Chrome Web Store Developer Dashboard**
   - Visit: https://chrome.google.com/webstore/devconsole/
   - Sign in with your Google account

2. **Pay Developer Registration Fee**
   - Click "Pay registration fee"
   - Pay the one-time $5 fee
   - Wait for payment confirmation (usually instant)

## Step 2: Prepare Your Extension Package

### Create ZIP File
1. **Select these files from your extension folder:**
   - `manifest.json`
   - `background.js`
   - `content-bundle.js`
   - `icon128.png`
   - `libs/` folder (if using external libraries)

2. **Create ZIP file:**
   - Right-click selected files
   - Choose "Send to" → "Compressed (zipped) folder"
   - Name it: `playsafeai-extension-v1.0.zip`

## Step 3: Upload Extension

1. **Click "Add new item"**
2. **Upload your ZIP file**
3. **Fill in the store listing:**

### Basic Information
- **Item name**: SentryPlus AI - Child Safety Monitor
- **Short description**: Automatically detects toxic, predatory, and inappropriate content in online games and reports to parents.
- **Detailed description**: [Use content from `store-listing.md`]

### Images
- **Icon**: Use your `icon128.png`
- **Screenshots**: Create 4 screenshots (1280x800 or 640x400)
  - Extension popup
  - Parent dashboard
  - Detection in action
  - Settings page

### Category & Language
- **Category**: Productivity
- **Language**: English

### Privacy Practices
- **Privacy policy URL**: [Your privacy policy URL]
- **Homepage URL**: [Your website URL]

## Step 4: Privacy & Security

### Permissions Justification
Explain why your extension needs each permission:

- **activeTab**: To access content on the current tab for text analysis
- **scripting**: To inject content scripts for text extraction
- **notifications**: To show alerts about detected content
- **host_permissions**: To monitor content across all websites

### Data Usage
- **Data collection**: Explain what data you collect and why
- **Data sharing**: Confirm you don't sell user data
- **COPPA compliance**: Explain how you protect children's privacy

## Step 5: Submit for Review

1. **Review all information**
2. **Click "Submit for review"**
3. **Wait for Google's review process** (typically 1-3 business days)

## Step 6: After Approval

### Get Your Extension URL
- Once approved, you'll get a public installation URL
- Format: `https://chrome.google.com/webstore/detail/[extension-id]/[name]`

### Update Your Website
- Add the installation link to your website
- Create installation instructions for parents

## Common Rejection Reasons & Solutions

### 1. Vague Description
- **Solution**: Be specific about what your extension does
- **Example**: "Detects toxic content in online games" vs "Makes browsing safer"

### 2. Missing Privacy Policy
- **Solution**: Create a comprehensive privacy policy
- **Template**: Use the provided `privacy-policy.md`

### 3. Excessive Permissions
- **Solution**: Justify each permission clearly
- **Example**: "We need 'activeTab' to analyze text content for toxicity"

### 4. Poor User Experience
- **Solution**: Ensure extension works smoothly
- **Test**: Test thoroughly before submission

## Post-Submission Checklist

- [ ] Extension ZIP file created
- [ ] Store listing completed
- [ ] Screenshots uploaded
- [ ] Privacy policy URL provided
- [ ] Permissions justified
- [ ] Extension tested thoroughly
- [ ] Submitted for review
- [ ] Installation URL received
- [ ] Website updated with installation link

## Timeline
- **Day 1**: Create developer account and prepare files
- **Day 2**: Upload and submit for review
- **Days 3-5**: Wait for Google review
- **Day 6**: Extension goes live (if approved)

## Next Steps After Approval
1. **Phase 2**: Set up payment system for OCR app
2. **Marketing**: Promote your extension
3. **Support**: Handle customer inquiries
4. **Updates**: Improve based on user feedback 