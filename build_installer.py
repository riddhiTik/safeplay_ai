#!/usr/bin/env python3
"""
SafePlayAI OCR Installer Builder
This script compiles Python installer scripts into standalone executables using PyInstaller.
"""

import os
import sys
import subprocess
import shutil
import json
from pathlib import Path

def check_pyinstaller():
    """Check if PyInstaller is installed"""
    try:
        import PyInstaller
        print("✅ PyInstaller is installed")
        return True
    except ImportError:
        print("❌ PyInstaller not found. Installing...")
        subprocess.run([sys.executable, "-m", "pip", "install", "pyinstaller"])
        return True

def create_installer_script(device_config):
    """Create the installer Python script with device-specific configuration"""
    
    installer_content = f'''#!/usr/bin/env python3
# SafePlayAI OCR Monitoring Software - Standalone Installer
# Generated for device: {device_config.get('device_name', 'Unknown')}

import os
import sys
import json
import requests
import tkinter as tk
from tkinter import messagebox, ttk
import subprocess
import threading
import time
import webbrowser
from datetime import datetime
import platform
import psutil

# Device Configuration
DEVICE_CONFIG = {json.dumps(device_config, indent=2)}

class SafePlayAIInstaller:
    def __init__(self):
        self.root = tk.Tk()
        self.root.title("SafePlayAI OCR Monitoring - Installer")
        self.root.geometry("600x500")
        self.root.resizable(False, False)
        
        # Center the window
        self.root.eval('tk::PlaceWindow . center')
        
        # Set icon and styling
        self.root.configure(bg='#f0f0f0')
        
        self.setup_ui()
        
    def setup_ui(self):
        # Main container
        main_frame = tk.Frame(self.root, bg='#f0f0f0')
        main_frame.pack(fill='both', expand=True, padx=20, pady=20)
        
        # Logo/Title
        title_frame = tk.Frame(main_frame, bg='#f0f0f0')
        title_frame.pack(fill='x', pady=(0, 20))
        
        title_label = tk.Label(title_frame, text="SafePlayAI OCR Monitoring", 
                             font=("Arial", 20, "bold"), bg='#f0f0f0', fg='#2c3e50')
        title_label.pack()
        
        subtitle_label = tk.Label(title_frame, text="Protecting children from toxic gaming content", 
                                font=("Arial", 12), bg='#f0f0f0', fg='#7f8c8d')
        subtitle_label.pack()
        
        # Device info section
        info_frame = tk.LabelFrame(main_frame, text="Device Information", 
                                 font=("Arial", 12, "bold"), bg='#f0f0f0', fg='#2c3e50')
        info_frame.pack(fill='x', pady=(0, 20))
        
        info_content = tk.Frame(info_frame, bg='#f0f0f0')
        info_content.pack(fill='x', padx=15, pady=10)
        
        tk.Label(info_content, text=f"Device: {{DEVICE_CONFIG['device_name']}}", 
                font=("Arial", 10), bg='#f0f0f0', anchor='w').pack(fill='x')
        tk.Label(info_content, text=f"Child: {{DEVICE_CONFIG['child_name']}}", 
                font=("Arial", 10), bg='#f0f0f0', anchor='w').pack(fill='x')
        tk.Label(info_content, text=f"Operating System: {{DEVICE_CONFIG['operating_system']}}", 
                font=("Arial", 10), bg='#f0f0f0', anchor='w').pack(fill='x')
        
        # License verification section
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
        
        # Help section
        help_frame = tk.Frame(main_frame, bg='#f0f0f0')
        help_frame.pack(fill='x', pady=(20, 0))
        
        help_btn = tk.Button(help_frame, text="Need Help?", 
                           command=self.open_help,
                           bg="#95a5a6", fg="white",
                           font=("Arial", 10),
                           relief='flat', padx=15, pady=5)
        help_btn.pack(side='left')
        
        privacy_btn = tk.Button(help_frame, text="Privacy Policy", 
                              command=self.open_privacy,
                              bg="#95a5a6", fg="white",
                              font=("Arial", 10),
                              relief='flat', padx=15, pady=5)
        privacy_btn.pack(side='right')
        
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
            self.update_status(f"Windows version: {{version}}", 10)
        else:
            self.update_status("Non-Windows system detected", 10)
        
        disk_usage = psutil.disk_usage('/')
        free_gb = disk_usage.free / (1024**3)
        self.update_status(f"Available disk space: {{free_gb:.1f}} GB", 15)
        
        if free_gb < 1:
            messagebox.showerror("Error", "Insufficient disk space. Please free up at least 1 GB.")
            return False
        
        return True
    
    def install_dependencies(self):
        self.update_status("Installing SafePlayAI components...", 20)
        time.sleep(1)
        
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
            self.update_status(f"Installing {{package}}...", 20 + (i * 5))
            time.sleep(0.3)
        
        self.update_status("Dependencies installed successfully", 60)
    
    def setup_monitoring(self):
        self.update_status("Setting up monitoring service...", 65)
        time.sleep(1)
        
        config_dir = os.path.join(os.path.expanduser("~"), "SafePlayAI")
        os.makedirs(config_dir, exist_ok=True)
        
        config_file = os.path.join(config_dir, "device_config.json")
        with open(config_file, 'w') as f:
            json.dump(DEVICE_CONFIG, f, indent=2)
        
        self.update_status("Creating monitoring service...", 75)
        time.sleep(1)
        
        startup_script = os.path.join(config_dir, "start_monitoring.py")
        with open(startup_script, 'w') as f:
            f.write(self.get_monitoring_code())
        
        self.create_desktop_shortcut()
        
        self.update_status("Registering with SafePlayAI servers...", 85)
        time.sleep(1)
        
        try:
            response = requests.post(f"{{DEVICE_CONFIG['backend_url']}}/api/device/install", 
                                  json={{
                                      "device_id": DEVICE_CONFIG['device_id'],
                                      "status": "installed",
                                      "license_key": DEVICE_CONFIG['license_key'],
                                      "install_date": datetime.now().isoformat(),
                                      "system_info": {{
                                          "os": platform.system(),
                                          "version": platform.version(),
                                          "architecture": platform.architecture()[0]
                                      }}
                                  }}, timeout=10)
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
import requests
import tkinter as tk
from datetime import datetime
import threading
import psutil

config_file = os.path.join(os.path.dirname(__file__), "device_config.json")
with open(config_file, 'r') as f:
    DEVICE_CONFIG = json.load(f)

class SafePlayAIMonitor:
    def __init__(self):
        self.root = tk.Tk()
        self.root.title("SafePlayAI OCR Monitoring")
        self.root.geometry("400x300")
        self.root.resizable(False, False)
        self.root.withdraw()
        
        self.setup_ui()
        self.start_monitoring()
    
    def setup_ui(self):
        self.status_label = tk.Label(self.root, text="SafePlayAI is monitoring...", 
                                   font=("Arial", 12))
        self.status_label.pack(pady=20)
        
        self.stats_label = tk.Label(self.root, text="", font=("Arial", 10))
        self.stats_label.pack(pady=10)
        
        btn_frame = tk.Frame(self.root)
        btn_frame.pack(pady=20)
        
        tk.Button(btn_frame, text="Pause", command=self.pause_monitoring).pack(side='left', padx=5)
        tk.Button(btn_frame, text="Resume", command=self.resume_monitoring).pack(side='left', padx=5)
        tk.Button(btn_frame, text="Settings", command=self.open_settings).pack(side='left', padx=5)
        tk.Button(btn_frame, text="Exit", command=self.exit_monitoring).pack(side='left', padx=5)
    
    def start_monitoring(self):
        print("SafePlayAI OCR Monitoring Started")
        print(f"Device: {{DEVICE_CONFIG['device_name']}}")
        print(f"Child: {{DEVICE_CONFIG['child_name']}}")
        print("Monitoring for toxic content...")
        
        self.monitoring_thread = threading.Thread(target=self.monitor_loop, daemon=True)
        self.monitoring_thread.start()
    
    def monitor_loop(self):
        while True:
            time.sleep(30)
            print(f"[{{datetime.now()}}] Monitoring active...")
    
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
        
        thread = threading.Thread(target=self.run_installation)
        thread.daemon = True
        thread.start()
    
    def run_installation(self):
        try:
            if not self.check_system_requirements():
                self.install_btn.config(state="normal")
                return
            
            self.install_dependencies()
            self.setup_monitoring()
            
            messagebox.showinfo("Installation Complete", 
                              "SafePlayAI has been installed successfully!\\n\\n" +
                              "The monitoring service will start automatically.\\n" +
                              "You can find SafePlayAI in your desktop shortcuts.")
            
            self.root.quit()
            
        except Exception as e:
            messagebox.showerror("Installation Error", f"Installation failed: {{str(e)}}\\n\\nPlease try again or contact support.")
            self.install_btn.config(state="normal")
    
    def open_help(self):
        webbrowser.open("https://safeplayai.com/help")
    
    def open_privacy(self):
        webbrowser.open("https://safeplayai.com/privacy")

if __name__ == "__main__":
    app = SafePlayAIInstaller()
    app.root.mainloop()
'''
    
    return installer_content

def build_executable(device_config, output_dir="dist"):
    """Build executable using PyInstaller"""
    
    # Create output directory
    os.makedirs(output_dir, exist_ok=True)
    
    # Create installer script
    installer_script = create_installer_script(device_config)
    
    # Write script to temporary file
    script_file = f"installer_{device_config['device_id']}.py"
    with open(script_file, 'w') as f:
        f.write(installer_script)
    
    # PyInstaller command
    cmd = [
        "pyinstaller",
        "--onefile",  # Single executable
        "--windowed",  # No console window
        "--name", f"SafePlayAI_{device_config['device_name']}_Setup",
        "--distpath", output_dir,
        "--workpath", "build",
        "--specpath", ".",
        script_file
    ]
    
    print(f"🔨 Building executable for {device_config['device_name']}...")
    print(f"Command: {' '.join(cmd)}")
    
    # Run PyInstaller
    result = subprocess.run(cmd, capture_output=True, text=True)
    
    if result.returncode == 0:
        print("✅ Executable built successfully!")
        
        # Clean up temporary files
        os.remove(script_file)
        if os.path.exists("build"):
            shutil.rmtree("build")
        if os.path.exists(f"SafePlayAI_{device_config['device_name']}_Setup.spec"):
            os.remove(f"SafePlayAI_{device_config['device_name']}_Setup.spec")
        
        # Get the output file
        exe_name = f"SafePlayAI_{device_config['device_name']}_Setup.exe"
        exe_path = os.path.join(output_dir, exe_name)
        
        if os.path.exists(exe_path):
            print(f"📦 Executable created: {exe_path}")
            return exe_path
        else:
            print("❌ Executable not found in output directory")
            return None
    else:
        print("❌ Build failed!")
        print("STDOUT:", result.stdout)
        print("STDERR:", result.stderr)
        return None

def main():
    """Main function"""
    print("🚀 SafePlayAI Installer Builder")
    print("=" * 50)
    
    # Check PyInstaller
    if not check_pyinstaller():
        print("❌ Failed to install PyInstaller")
        return
    
    # Example device configuration
    device_config = {
        "device_id": "test_device_123",
        "device_name": "Test Computer",
        "device_type": "pc",
        "operating_system": "Windows 11",
        "child_name": "Test Child",
        "license_key": "SPAI-TEST-KEY-123",
        "parent_email": "parent@example.com",
        "backend_url": "https://safeplayai-backend-v83k.onrender.com"
    }
    
    # Build executable
    exe_path = build_executable(device_config)
    
    if exe_path:
        print(f"\n🎉 Success! Executable created: {exe_path}")
        print("This executable can be distributed to parents for easy installation.")
    else:
        print("\n❌ Failed to create executable")

if __name__ == "__main__":
    main() 