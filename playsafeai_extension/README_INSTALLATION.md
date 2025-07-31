# SafePlayAI Chrome Extension - Parent Installation Guide

## 🛡️ Stealth Installation for Parents

### **Method 1: Developer Mode Installation (Recommended)**

1. **Download the Extension Files**
   - Download the `playsafeai_extension` folder from the parent's account
   - Transfer to child's device via USB, cloud storage, or email

2. **Install on Child's Device**
   - Open Chrome on child's device
   - Go to `chrome://extensions/`
   - Enable "Developer mode" (toggle in top-right)
   - Click "Load unpacked"
   - Select the `playsafeai_extension` folder
   - Extension will appear in the extensions list

3. **Hide the Extension**
   - Right-click the extension icon in Chrome toolbar
   - Select "Hide from Chrome menu" (if available)
   - Or pin it to a less visible location

### **Method 2: Packaged Extension (.crx file)**

1. **Create Packaged Extension**
   ```bash
   # In the playsafeai_extension folder
   npm run build
   # Then manually zip the contents and rename to .crx
   ```

2. **Install via Drag & Drop**
   - Drag the .crx file into Chrome's extensions page
   - Chrome will install it automatically

### **Method 3: Enterprise Deployment (For Schools/Organizations)**

1. **Group Policy Installation**
   - Use Windows Group Policy to deploy extensions
   - Configure via Chrome Enterprise policies
   - Automatically installs on all managed devices

2. **Chrome Web Store (Future)**
   - Publish as a private extension
   - Only available to specific organizations
   - Automatic updates and management

## 🔧 Configuration

### **Silent Mode Settings**
The extension is configured to run in "silent mode" by default:
- ✅ No on-page banners
- ✅ No Chrome notifications
- ✅ No visible alerts to child
- ✅ Only reports to parent backend

### **Detection Methods**
- **TensorFlow.js**: Local AI toxicity detection
- **HuggingFace API**: Advanced content analysis
- **Rule-based**: Custom patterns for predatory/manipulative content

## 📱 Parent Dashboard Access

1. **Start Parent Backend**
   ```bash
   python parent_backend.py
   ```

2. **Access Dashboard**
   - Open parent app in browser
   - Navigate to "Live Incidents" section
   - View real-time alerts from child's device

## 🚨 Important Notes

### **Privacy & Legal Considerations**
- ⚠️ **Legal Compliance**: Ensure you have legal authority to monitor the device
- ⚠️ **Age Requirements**: Only monitor devices of minors under your guardianship
- ⚠️ **Transparency**: Consider informing child about general monitoring (without revealing specific tools)

### **Technical Requirements**
- Chrome browser (version 88+)
- Internet connection for HuggingFace API calls
- Parent backend server running

### **Troubleshooting**
- If extension doesn't load: Check Chrome's developer console
- If no alerts: Verify parent backend is running
- If API errors: Check HuggingFace API key configuration

## 🔄 Updates & Maintenance

### **Manual Updates**
- Replace extension folder with new version
- Reload extension in Chrome

### **Automatic Updates (Future)**
- Implement auto-update mechanism
- Use Chrome's extension update API
- Deploy via enterprise management

## 📞 Support

For technical support or questions about legal compliance:
- Check the main SafePlayAI documentation
- Contact your system administrator
- Consult with legal professionals regarding monitoring laws in your jurisdiction 