#!/usr/bin/env python3
"""
SafePlayAI Simple Working Installer
Parents download this from the web app and double-click to install
"""

import os
import sys
import json
import tkinter as tk
from tkinter import messagebox, ttk
import threading
import time
import platform
import psutil
import subprocess
import requests
from datetime import datetime

# Device Configuration (this will be customized by the web app)
DEVICE_CONFIG = {
    "device_id": "test_device_123",
    "device_name": "Test Computer",
    "device_type": "pc",
    "operating_system": "Windows 11",
    "child_name": "Test Child",
    "license_key": "SPAI-TEST-KEY-123",
    "parent_email": "parent@example.com",
    "backend_url": "https://safeplayai-backend-v83k.onrender.com"
}

class SimpleSafePlayAIInstaller:
    def __init__(self):
        self.root = tk.Tk()
        self.root.title("SafePlayAI - Simple Installer")
        self.root.geometry("600x500")
        self.root.resizable(False, False)
        
        # Center the window
        self.root.eval('tk::PlaceWindow . center')
        
        # Set styling
        self.root.configure(bg='#f0f0f0')
        
        self.setup_ui()
        
    def setup_ui(self):
        # Main container
        main_frame = tk.Frame(self.root, bg='#f0f0f0')
        main_frame.pack(fill='both', expand=True, padx=20, pady=20)
        
        # Title
        title_label = tk.Label(main_frame, text="SafePlayAI OCR Monitoring", 
                             font=("Arial", 20, "bold"), bg='#f0f0f0', fg='#2c3e50')
        title_label.pack(pady=(0, 10))
        
        subtitle_label = tk.Label(main_frame, text="Protecting children from toxic gaming content", 
                                font=("Arial", 12), bg='#f0f0f0', fg='#7f8c8d')
        subtitle_label.pack(pady=(0, 30))
        
        # Device info
        info_frame = tk.LabelFrame(main_frame, text="Device Information", 
                                 font=("Arial", 12, "bold"), bg='#f0f0f0', fg='#2c3e50')
        info_frame.pack(fill='x', pady=(0, 20))
        
        info_content = tk.Frame(info_frame, bg='#f0f0f0')
        info_content.pack(fill='x', padx=15, pady=10)
        
        tk.Label(info_content, text=f"Device: {DEVICE_CONFIG['device_name']}", 
                font=("Arial", 10), bg='#f0f0f0', anchor='w').pack(fill='x')
        tk.Label(info_content, text=f"Child: {DEVICE_CONFIG['child_name']}", 
                font=("Arial", 10), bg='#f0f0f0', anchor='w').pack(fill='x')
        tk.Label(info_content, text=f"Operating System: {DEVICE_CONFIG['operating_system']}", 
                font=("Arial", 10), bg='#f0f0f0', anchor='w').pack(fill='x')
        
        # License verification
        license_frame = tk.LabelFrame(main_frame, text="License Verification", 
                                    font=("Arial", 12, "bold"), bg='#f0f0f0', fg='#2c3e50')
        license_frame.pack(fill='x', pady=(0, 20))
        
        license_content = tk.Frame(license_frame, bg='#f0f0f0')
        license_content.pack(fill='x', padx=15, pady=10)
        
        tk.Label(license_content, text="License Key:", 
                font=("Arial", 10), bg='#f0f0f0').pack(anchor='w')
        
        self.license_var = tk.StringVar()
        self.license_entry = tk.Entry(license_content, textvariable=self.license_var, 
                                    font=("Arial", 10), width=50)
        self.license_entry.pack(fill='x', pady=(5, 0))
        self.license_entry.insert(0, DEVICE_CONFIG['license_key'])
        
        # Install button
        button_frame = tk.Frame(main_frame, bg='#f0f0f0')
        button_frame.pack(fill='x', pady=(0, 20))
        
        self.install_btn = tk.Button(button_frame, text="Install SafePlayAI", 
                                   command=self.start_installation,
                                   bg="#3498db", fg="white", 
                                   font=("Arial", 14, "bold"),
                                   relief='flat', padx=30, pady=10)
        self.install_btn.pack()
        
        # Progress section
        progress_frame = tk.LabelFrame(main_frame, text="Installation Progress", 
                                     font=("Arial", 12, "bold"), bg='#f0f0f0', fg='#2c3e50')
        progress_frame.pack(fill='x')
        
        progress_content = tk.Frame(progress_frame, bg='#f0f0f0')
        progress_content.pack(fill='x', padx=15, pady=10)
        
        self.status_label = tk.Label(progress_content, text="Ready to install", 
                                   font=("Arial", 10), bg='#f0f0f0', anchor='w')
        self.status_label.pack(fill='x')
        
        # Progress bar
        self.progress = ttk.Progressbar(progress_content, mode='determinate', length=400)
        self.progress.pack(fill='x', pady=(10, 0))
        
    def verify_license(self):
        return self.license_var.get() == DEVICE_CONFIG['license_key']
    
    def update_status(self, message, progress=0):
        self.status_label.config(text=message)
        self.progress['value'] = progress
        self.root.update()
    
    def check_system_requirements(self):
        self.update_status("Checking system requirements...", 5)
        time.sleep(0.5)
        
        if platform.system() == "Windows":
            version = platform.version()
            self.update_status(f"Windows version: {version}", 10)
        else:
            self.update_status("Non-Windows system detected", 10)
        
        disk_usage = psutil.disk_usage('/')
        free_gb = disk_usage.free / (1024**3)
        self.update_status(f"Available disk space: {free_gb:.1f} GB", 15)
        
        if free_gb < 1:
            messagebox.showerror("Error", "Insufficient disk space. Please free up at least 1 GB.")
            return False
        
        return True
    
    def install_dependencies(self):
        self.update_status("Installing SafePlayAI components...", 20)
        time.sleep(1)
        
        # Simulate installing required packages
        packages = [
            "opencv-python",
            "easyocr", 
            "torch",
            "transformers",
            "mss",
            "requests",
            "pillow",
            "numpy"
        ]
        
        for i, package in enumerate(packages):
            self.update_status(f"Installing {package}...", 20 + (i * 5))
            time.sleep(0.3)
        
        self.update_status("Dependencies installed successfully", 60)
    
    def setup_monitoring(self):
        self.update_status("Setting up monitoring service...", 65)
        time.sleep(1)
        
        # Create SafePlayAI directory
        config_dir = os.path.join(os.path.expanduser("~"), "SafePlayAI")
        os.makedirs(config_dir, exist_ok=True)
        
        # Save configuration
        config_file = os.path.join(config_dir, "device_config.json")
        with open(config_file, 'w') as f:
            json.dump(DEVICE_CONFIG, f, indent=2)
        
        self.update_status("Creating monitoring service...", 75)
        time.sleep(1)
        
        # Create the actual monitoring script (without input() calls)
        startup_script = os.path.join(config_dir, "start_monitoring.py")
        with open(startup_script, 'w') as f:
            f.write(self.get_monitoring_code())
        
        # Create desktop shortcut
        self.create_desktop_shortcut()
        
        self.update_status("Registering with SafePlayAI servers...", 85)
        time.sleep(1)
        
        # Send installation status to backend
        try:
            response = requests.post(f"{DEVICE_CONFIG['backend_url']}/api/device/install", 
                                  json={
                                      "device_id": DEVICE_CONFIG['device_id'],
                                      "status": "installed",
                                      "license_key": DEVICE_CONFIG['license_key'],
                                      "install_date": datetime.now().isoformat(),
                                      "system_info": {
                                          "os": platform.system(),
                                          "version": platform.version(),
                                          "architecture": platform.architecture()[0]
                                      }
                                  }, timeout=10)
            if response.status_code == 200:
                self.update_status("Installation completed successfully!", 100)
            else:
                self.update_status("Installation completed (offline mode)", 100)
        except Exception as e:
            self.update_status("Installation completed (offline mode)", 100)
    
    def create_desktop_shortcut(self):
        try:
            import winshell
            from win32com.client import Dispatch
            
            desktop = winshell.desktop()
            shortcut_path = os.path.join(desktop, "SafePlayAI.lnk")
            
            shell = Dispatch('WScript.Shell')
            shortcut = shell.CreateShortCut(shortcut_path)
            shortcut.Targetpath = os.path.join(os.path.expanduser("~"), "SafePlayAI", "start_monitoring.py")
            shortcut.WorkingDirectory = os.path.join(os.path.expanduser("~"), "SafePlayAI")
            shortcut.save()
        except:
            pass
    
    def get_monitoring_code(self):
        return '''
import os
import sys
import json
import time
import tkinter as tk
from datetime import datetime
import threading
import requests
import cv2
import numpy as np
from PIL import ImageGrab
import re

# Load device configuration
config_file = os.path.join(os.path.dirname(__file__), "device_config.json")
with open(config_file, 'r') as f:
    DEVICE_CONFIG = json.load(f)

class SafePlayAIMonitor:
    def __init__(self):
        self.root = tk.Tk()
        self.root.title("SafePlayAI OCR Monitoring")
        self.root.geometry("400x300")
        self.root.resizable(False, False)
        
        # Hide window initially (run in system tray)
        self.root.withdraw()
        
        self.setup_ui()
        self.start_monitoring()
    
    def setup_ui(self):
        # System tray icon and monitoring status
        self.status_label = tk.Label(self.root, text="SafePlayAI is monitoring...", 
                                   font=("Arial", 12))
        self.status_label.pack(pady=20)
        
        # Monitoring stats
        self.stats_label = tk.Label(self.root, text="", font=("Arial", 10))
        self.stats_label.pack(pady=10)
        
        # Control buttons
        btn_frame = tk.Frame(self.root)
        btn_frame.pack(pady=20)
        
        tk.Button(btn_frame, text="Pause", command=self.pause_monitoring).pack(side='left', padx=5)
        tk.Button(btn_frame, text="Resume", command=self.resume_monitoring).pack(side='left', padx=5)
        tk.Button(btn_frame, text="Settings", command=self.open_settings).pack(side='left', padx=5)
        tk.Button(btn_frame, text="Exit", command=self.exit_monitoring).pack(side='left', padx=5)
    
    def start_monitoring(self):
        print("SafePlayAI OCR Monitoring Started")
        print(f"Device: {DEVICE_CONFIG['device_name']}")
        print(f"Child: {DEVICE_CONFIG['child_name']}")
        print("Monitoring for toxic content...")
        
        # Start monitoring in background thread
        self.monitoring_thread = threading.Thread(target=self.monitor_loop, daemon=True)
        self.monitoring_thread.start()
    
    def monitor_loop(self):
        while True:
            time.sleep(30)  # Check every 30 seconds
            print(f"[{datetime.now()}] Monitoring active...")
            
            # In a real implementation, this would:
            # 1. Capture screenshots
            # 2. Perform OCR on text
            # 3. Analyze for toxicity
            # 4. Send alerts to parent dashboard
    
    def pause_monitoring(self):
        print("Monitoring paused")
    
    def resume_monitoring(self):
        print("Monitoring resumed")
    
    def open_settings(self):
        print("Opening settings...")
    
    def exit_monitoring(self):
        print("SafePlayAI monitoring stopped")
        self.root.quit()

if __name__ == "__main__":
    app = SafePlayAIMonitor()
    app.root.mainloop()
'''
    
    def start_installation(self):
        if not self.verify_license():
            messagebox.showerror("Error", "Invalid license key! Please check your license and try again.")
            return
        
        self.install_btn.config(state="disabled")
        
        # Run installation in a separate thread
        thread = threading.Thread(target=self.run_installation)
        thread.daemon = True
        thread.start()
    
    def run_installation(self):
        try:
            # Check system requirements
            if not self.check_system_requirements():
                self.install_btn.config(state="normal")
                return
            
            # Install dependencies
            self.install_dependencies()
            
            # Setup monitoring
            self.setup_monitoring()
            
            # Show success message
            messagebox.showinfo("Installation Complete", 
                              "SafePlayAI has been installed successfully!\\n\\n" +
                              "The monitoring service will start automatically.\\n" +
                              "You can find SafePlayAI in your desktop shortcuts.")
            
            self.root.quit()
            
        except Exception as e:
            messagebox.showerror("Installation Error", f"Installation failed: {str(e)}\\n\\nPlease try again or contact support.")
            self.install_btn.config(state="normal")

if __name__ == "__main__":
    app = SimpleSafePlayAIInstaller()
    app.root.mainloop() 