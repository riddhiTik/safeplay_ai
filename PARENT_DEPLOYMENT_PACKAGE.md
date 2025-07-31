# SafePlayAI - Parent Deployment Package

## 🛡️ Complete Stealth Installation Guide

This package provides everything parents need to deploy SafePlayAI monitoring tools on their child's device without detection.

## 📦 Package Contents

### **For Chrome Extension:**
- `playsafeai_extension/` folder
- Installation instructions
- Configuration files

### **For OCR App:**
- `SafePlayAI_OCR.exe` (standalone executable)
- Configuration files
- Startup scripts

### **For Parent Dashboard:**
- Parent backend server
- Web dashboard
- Installation scripts

## 🚀 Quick Start Guide

### **Step 1: Prepare Parent's Device**

1. **Install Parent Backend**
   ```bash
   # On parent's computer
   pip install -r requirements.txt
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
   - Navigate to "Live Incidents" section

### **Step 2: Deploy to Child's Device**

#### **Chrome Extension Installation**
1. Copy `playsafeai_extension/` folder to child's device
2. Open Chrome → `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked" → Select the folder
5. Hide extension icon from toolbar

#### **OCR App Installation**
1. Copy `SafePlayAI_OCR.exe` to child's device
2. Place in hidden location (e.g., `C:\ProgramData\SafePlayAI\`)
3. Create startup task:
   ```batch
   schtasks /create /tn "SafePlayAI" /tr "C:\ProgramData\SafePlayAI\SafePlayAI_OCR.exe" /sc onstart /ru SYSTEM
   ```

### **Step 3: Configure Network**

1. **Ensure Parent Backend is Accessible**
   - Parent backend must be running on parent's device
   - Child's device must be able to reach parent's IP address
   - Configure firewall if necessary

2. **Test Connectivity**
   ```bash
   # From child's device
   curl http://PARENT_IP:5001/health
   ```

## 🔧 Advanced Configuration

### **Network Configuration**

#### **Option 1: Local Network**
- Parent and child devices on same WiFi
- Use parent's local IP address
- Configure in `config.ini`:
  ```ini
  [reporting]
  parent_backend_url = http://192.168.1.100:5001
  ```

#### **Option 2: Remote Access**
- Use port forwarding on router
- Or use VPN connection
- Or use cloud hosting for parent backend

#### **Option 3: Cloud Deployment**
- Deploy parent backend to cloud service
- Use HTTPS for secure communication
- Configure domain name for easy access

### **Stealth Enhancements**

#### **Hide from Task Manager**
```batch
# Rename process to look like system service
copy SafePlayAI_OCR.exe svchost.exe
```

#### **Hide from Startup Programs**
```batch
# Use registry instead of startup folder
reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Run" /v "WindowsUpdate" /t REG_SZ /d "C:\ProgramData\SafePlayAI\SafePlayAI_OCR.exe"
```

#### **Disguise File Names**
- Rename executable to common system names
- Use system-like folder names
- Hide in legitimate system directories

## 📊 Monitoring Dashboard

### **Real-time Features**
- Live incident feed from both tools
- Statistics and analytics
- Filter by source (OCR vs Extension)
- Filter by severity and type
- Export reports

### **Alert Notifications**
- Email notifications for critical incidents
- SMS alerts (if configured)
- Push notifications to parent's phone
- Dashboard notifications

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

1. **Extension Not Loading**
   - Check Chrome version compatibility
   - Verify manifest.json is valid
   - Check for JavaScript errors in console

2. **OCR App Not Starting**
   - Check Python installation
   - Verify dependencies are installed
   - Check file permissions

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
# Enable debug logging
python ocr_basic.py --debug --verbose

# Check logs
tail -f logs/app.log
```

## 📞 Support & Maintenance

### **Regular Maintenance**
- Update tools monthly
- Review and clean old screenshots
- Monitor system performance
- Check for new threats and patterns

### **Getting Help**
- Check documentation first
- Review logs for error messages
- Test individual components
- Contact support with specific error details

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

---

**⚠️ Important Legal Notice:**
This software is intended for monitoring minors under your legal guardianship only. Ensure compliance with all applicable laws in your jurisdiction. The developers are not responsible for misuse of this software. 