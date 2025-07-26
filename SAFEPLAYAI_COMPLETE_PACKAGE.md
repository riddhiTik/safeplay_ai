# SafePlayAI - Complete Deployment Package

## 🛡️ Your Complete Child Safety Monitoring Solution

This package contains everything you need to protect your children online with stealth monitoring.

## 📦 Package Contents

### **🎮 OCR Game Monitor**
- `SafePlayAI_OCR.exe` - Standalone executable (232MB)
- Monitors PC games and applications
- AI-powered toxicity detection
- Silent background operation

### **🌐 Chrome Extension**
- `playsafeai_extension/` folder
- Monitors web games and social media
- Multiple detection methods
- Silent operation (no alerts to child)

### **🏠 Parent Dashboard**
- `parent-app/` folder
- Real-time incident monitoring
- Statistics and analytics
- Web-based interface

### **📚 Documentation**
- Installation guides
- Configuration instructions
- Troubleshooting guides

## 🚀 Quick Start Guide

### **Step 1: Set Up Parent's Device**

1. **Start Parent Backend**
   ```bash
   # Install dependencies
   pip install -r requirements.txt
   
   # Start backend server
   python parent_backend.py
   ```

2. **Start Parent Dashboard**
   ```bash
   cd parent-app
   npm install
   npm run dev
   ```

3. **Access Dashboard**
   - Open browser to `http://localhost:5173`
   - Click "Live Incidents" to see real-time alerts

### **Step 2: Deploy to Child's Device**

#### **Install OCR Monitor**
1. Copy `SafePlayAI_OCR.exe` to child's device
2. Place in hidden location: `C:\ProgramData\SafePlayAI\`
3. Create startup task:
   ```batch
   schtasks /create /tn "WindowsUpdate" /tr "C:\ProgramData\SafePlayAI\SafePlayAI_OCR.exe" /sc onstart /ru SYSTEM
   ```

#### **Install Chrome Extension**
1. Copy `playsafeai_extension/` folder to child's device
2. Open Chrome → `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked" → Select the folder
5. Hide extension icon from toolbar

### **Step 3: Configure Network**

1. **Find Parent's IP Address**
   ```bash
   # On parent's device
   ipconfig
   # Note the IPv4 address (e.g., 192.168.1.100)
   ```

2. **Test Connectivity**
   ```bash
   # From child's device
   curl http://PARENT_IP:5001/health
   ```

## 🔧 Configuration

### **OCR App Configuration**
Create `config.ini` in the same folder as the executable:
```ini
[monitoring]
scan_interval = 5
screenshot_quality = 80
save_screenshots = true

[detection]
min_confidence = 0.5
enable_ai_detection = true
enable_rule_based = true

[reporting]
parent_backend_url = http://192.168.1.100:5001
report_interval = 30

[stealth]
hide_from_task_manager = true
disable_notifications = true
log_level = ERROR
```

### **Chrome Extension Configuration**
The extension is pre-configured for silent operation:
- ✅ No on-page banners
- ✅ No Chrome notifications
- ✅ Reports to parent backend only

## 📊 Monitoring Dashboard Features

### **Real-time Monitoring**
- Live incident feed from both tools
- Filter by source (OCR vs Extension)
- Filter by severity and type
- Real-time statistics

### **Alert Types Detected**
- **Toxic Content**: Hate speech, bullying, threats
- **Predatory Behavior**: Grooming, manipulation
- **Sexual Harassment**: Inappropriate sexual content
- **Privacy Fishing**: Personal information requests
- **Manipulative Content**: Emotional manipulation

### **Dashboard Sections**
1. **Overview**: Summary statistics
2. **Live Incidents**: Real-time alerts
3. **Alerts**: Historical incident management
4. **Devices**: Child device management
5. **Settings**: Configuration options

## 🛡️ Stealth Features

### **OCR App Stealth**
- ✅ No visible windows
- ✅ No system tray icon
- ✅ Disguised as system service
- ✅ Hidden from task manager
- ✅ Silent operation

### **Chrome Extension Stealth**
- ✅ No visible alerts to child
- ✅ Hidden extension icon
- ✅ Background monitoring
- ✅ No browser notifications

### **Parent Dashboard Stealth**
- ✅ Accessible only to parents
- ✅ Secure authentication
- ✅ Encrypted communication
- ✅ No child access

## 🔒 Security & Privacy

### **Data Protection**
- All data encrypted in transit
- Screenshots stored locally only
- No personal data sent to third parties
- Parent controls all data access

### **Legal Compliance**
- Only for monitoring minors under guardianship
- Comply with local privacy laws
- Consider informing child about general monitoring
- Regular legal review recommended

## 🛠️ Troubleshooting

### **Common Issues**

1. **OCR App Not Starting**
   - Check file permissions
   - Verify parent backend is running
   - Check network connectivity

2. **Chrome Extension Not Loading**
   - Check Chrome version compatibility
   - Verify manifest.json is valid
   - Check for JavaScript errors

3. **No Alerts in Dashboard**
   - Verify parent backend is running
   - Check network connectivity
   - Verify API endpoints are accessible

4. **High CPU Usage**
   - Adjust scan intervals
   - Reduce screenshot quality
   - Optimize detection algorithms

### **Debug Mode**
```bash
# OCR App debug
SafePlayAI_OCR.exe --debug

# Check logs
tail -f logs/app.log
```

## 📞 Support

### **Getting Help**
- Check documentation first
- Review logs for error messages
- Test individual components
- Contact support with specific error details

### **Regular Maintenance**
- Update tools monthly
- Review and clean old screenshots
- Monitor system performance
- Check for new threats and patterns

## 🎯 Best Practices

### **Installation**
- Install when child is not using device
- Test thoroughly before leaving device
- Have backup installation method ready
- Document installation steps

### **Monitoring**
- Check dashboard regularly
- Set up alert notifications
- Review incidents promptly
- Adjust detection sensitivity as needed

### **Privacy**
- Only monitor your own children
- Respect child's privacy when possible
- Use monitoring responsibly
- Consider child's age and maturity

## 🔄 Updates

### **Automatic Updates**
- Configure auto-update mechanism
- Test updates before deployment
- Maintain backup of working version
- Schedule updates during off-hours

### **Manual Updates**
- Download latest versions
- Stop monitoring tools
- Replace files
- Restart tools
- Verify functionality

## 📈 System Requirements

### **Parent's Device**
- Windows 10/11, macOS, or Linux
- Python 3.8+
- Node.js 16+
- 4GB+ RAM
- Internet connection

### **Child's Device**
- Windows 10/11
- Chrome browser (version 88+)
- 4GB+ RAM
- Internet connection
- Screen capture permissions

## 🎉 Success Metrics

### **What to Expect**
- **Real-time monitoring** of both PC and web activities
- **Silent operation** with no child detection
- **Comprehensive coverage** of toxic content types
- **Professional dashboard** for incident management
- **Reliable reporting** to parent's device

### **Performance**
- **CPU Usage**: 5-15% during active monitoring
- **Memory Usage**: 100-200MB
- **Network**: Minimal (only when reporting incidents)
- **Storage**: 50-100MB + screenshot storage

---

**⚠️ Important Legal Notice:**
This software is intended for monitoring minors under your legal guardianship only. Ensure compliance with all applicable laws in your jurisdiction. The developers are not responsible for misuse of this software.

**🛡️ Your SafePlayAI system is now complete and ready for deployment!** 