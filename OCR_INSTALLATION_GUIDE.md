# SafePlayAI OCR App - Parent Installation Guide

## 🛡️ Stealth Installation for Parents

### **Method 1: Executable Installation (Recommended)**

1. **Create Standalone Executable**
   ```bash
   # In the project root
   pyinstaller --onefile --windowed --name SafePlayAI_OCR ocr_basic.py
   ```

2. **Deploy to Child's Device**
   - Copy the generated `SafePlayAI_OCR.exe` to child's device
   - Place in a hidden folder (e.g., `C:\ProgramData\SafePlayAI\`)
   - Or disguise as a system utility

3. **Set Up Auto-Start**
   - Create a Windows Task Scheduler job
   - Run at system startup
   - Run with highest privileges
   - Hide from task manager

### **Method 2: Python Script Installation**

1. **Install Python Dependencies**
   ```bash
   # On child's device
   pip install -r requirements.txt
   ```

2. **Create Startup Script**
   ```batch
   @echo off
   cd /d "C:\SafePlayAI"
   python ocr_basic.py
   ```

3. **Add to Startup Folder**
   - Press `Win + R`, type `shell:startup`
   - Copy the batch file to startup folder
   - Script runs automatically on login

### **Method 3: Service Installation (Advanced)**

1. **Create Windows Service**
   ```bash
   # Using NSSM (Non-Sucking Service Manager)
   nssm install SafePlayAI_OCR "C:\Python310\python.exe" "C:\SafePlayAI\ocr_basic.py"
   nssm set SafePlayAI_OCR AppDirectory "C:\SafePlayAI"
   nssm start SafePlayAI_OCR
   ```

2. **Configure Service Properties**
   - Set to "Automatic" startup
   - Run as Local System account
   - Hide from services list (advanced)

## 🔧 Configuration

### **Stealth Settings**
The OCR app is configured for stealth operation:
- ✅ **No visible windows** (runs in background)
- ✅ **No system tray icon** (unless configured)
- ✅ **No console output** (logs to file only)
- ✅ **Silent monitoring** (no alerts to child)

### **Detection Capabilities**
- **Game Detection**: Automatically identifies gaming applications
- **Text Extraction**: OCR from screenshots and game overlays
- **AI Analysis**: Multiple toxicity detection methods
- **Real-time Reporting**: Sends alerts to parent backend

## 📁 File Structure on Child's Device

```
C:\SafePlayAI\
├── SafePlayAI_OCR.exe          # Main executable
├── toxic_screenshots\          # Screenshots of detected content
├── logs\                       # Application logs
├── config.ini                  # Configuration file
└── requirements.txt            # Python dependencies
```

## 🔧 Advanced Configuration

### **Create Configuration File**
```ini
# config.ini
[monitoring]
scan_interval = 5
screenshot_quality = 80
save_screenshots = true

[detection]
min_confidence = 0.5
enable_ai_detection = true
enable_rule_based = true

[reporting]
parent_backend_url = http://localhost:5001
report_interval = 30

[stealth]
hide_from_task_manager = true
disable_notifications = true
log_level = ERROR
```

### **Customize Detection Rules**
```python
# Add to ocr_basic.py
CUSTOM_GAME_KEYWORDS = [
    'minecraft', 'roblox', 'fortnite', 'among us',
    'discord', 'skype', 'zoom', 'teams'
]

CUSTOM_TOXIC_PATTERNS = [
    r'\b(how old are you)\b',
    r'\b(where do you live)\b',
    r'\b(send me a picture)\b'
]
```

## 🚨 Important Considerations

### **Legal & Ethical**
- ⚠️ **Legal Authority**: Only install on devices you own or have legal authority over
- ⚠️ **Age Requirements**: Only monitor minors under your guardianship
- ⚠️ **Consent**: Consider informing child about general monitoring
- ⚠️ **Privacy Laws**: Comply with local privacy and surveillance laws

### **Technical Requirements**
- Windows 10/11
- Python 3.8+ (for script version)
- 4GB+ RAM
- Internet connection for AI detection

### **Performance Impact**
- **CPU Usage**: 5-15% during active monitoring
- **Memory Usage**: 100-200MB
- **Disk Space**: 50-100MB + screenshot storage
- **Network**: Minimal (only when reporting incidents)

## 🔄 Updates & Maintenance

### **Silent Updates**
1. **Create Update Script**
   ```batch
   @echo off
   taskkill /f /im SafePlayAI_OCR.exe
   copy /y "new_version.exe" "SafePlayAI_OCR.exe"
   start SafePlayAI_OCR.exe
   ```

2. **Deploy via Remote Management**
   - Use Group Policy for enterprise deployment
   - Use remote desktop for individual devices
   - Use cloud storage for automatic updates

### **Monitoring & Logs**
- Check `logs\app.log` for application status
- Monitor `toxic_screenshots\` for detected content
- Verify parent backend connectivity

## 🛠️ Troubleshooting

### **Common Issues**
1. **App not starting**: Check Python installation and dependencies
2. **No screenshots**: Verify screen capture permissions
3. **No AI detection**: Check internet connection and API keys
4. **No reports**: Verify parent backend is running

### **Debug Mode**
```bash
# Run with debug output
python ocr_basic.py --debug

# Check logs
tail -f logs/app.log
```

## 📞 Support

For technical support:
- Check the main SafePlayAI documentation
- Review logs in `logs\` directory
- Verify parent backend connectivity
- Consult with IT professionals for enterprise deployment

## 🔒 Security Notes

- Store API keys securely
- Use encrypted communication with parent backend
- Regularly update the application
- Monitor for any security vulnerabilities
- Consider using a VPN for secure communication 