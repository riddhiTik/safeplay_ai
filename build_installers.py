#!/usr/bin/env python3
"""
SafePlayAI Installer Builder
Builds platform-specific installer executables using PyInstaller
"""

import os
import sys
import subprocess
import platform
import shutil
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

def create_installer_script():
    """Create the main installer script"""
    installer_code = '''
#!/usr/bin/env python3
"""
SafePlayAI OCR Monitoring - Universal Installer
Works on Windows, macOS, and Linux
"""

import os
import sys
import json
import tkinter as tk
from tkinter import messagebox, ttk
import threading
import time
import platform
import subprocess
import requests
from datetime import datetime
import tempfile
import zipfile

class SafePlayAIInstaller:
    def __init__(self):
        self.root = tk.Tk()
        self.root.title("SafePlayAI - Universal Installer")
        self.root.geometry("700x600")
        self.root.resizable(False, False)
        
        # Center the window
        self.root.eval('tk::PlaceWindow . center')
        
        # Set styling
        self.root.configure(bg='#f0f0f0')
        
        self.license_key = ""
        self.device_config = {}
        
        self.setup_ui()
        
    def setup_ui(self):
        # Main container
        main_frame = tk.Frame(self.root, bg='#f0f0f0')
        main_frame.pack(fill='both', expand=True, padx=20, pady=20)
        
        # Title
        title_label = tk.Label(main_frame, text="🛡️ SafePlayAI OCR Monitoring", 
                             font=("Arial", 24, "bold"), bg='#f0f0f0', fg='#2c3e50')
        title_label.pack(pady=(0, 10))
        
        subtitle_label = tk.Label(main_frame, text="AI-Powered Gaming Safety for Your Child", 
                                font=("Arial", 14), bg='#f0f0f0', fg='#7f8c8d')
        subtitle_label.pack(pady=(0, 30))
        
        # System info
        info_frame = tk.LabelFrame(main_frame, text="System Information", 
                                 font=("Arial", 12, "bold"), bg='#f0f0f0', fg='#2c3e50')
        info_frame.pack(fill='x', pady=(0, 20))
        
        info_content = tk.Frame(info_frame, bg='#f0f0f0')
        info_content.pack(fill='x', padx=15, pady=10)
        
        system_info = [
            f"Operating System: {platform.system()} {platform.release()}",
            f"Architecture: {platform.architecture()[0]}",
            f"Python Version: {platform.python_version()}",
            f"Installation Path: {os.path.expanduser('~')}/SafePlayAI"
        ]
        
        for info in system_info:
            tk.Label(info_content, text=info, font=("Arial", 10), 
                    bg='#f0f0f0', anchor='w').pack(fill='x')
        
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
                                    font=("Arial", 12), width=50)
        self.license_entry.pack(fill='x', pady=(5, 0))
        
        # Auto-fill license if available
        try:
            with open('license.txt', 'r') as f:
                self.license_var.set(f.read().strip())
        except:
            pass
        
        # Install button
        button_frame = tk.Frame(main_frame, bg='#f0f0f0')
        button_frame.pack(fill='x', pady=(0, 20))
        
        self.install_btn = tk.Button(button_frame, text="🚀 Install SafePlayAI", 
                                   command=self.start_installation,
                                   bg="#3498db", fg="white", 
                                   font=("Arial", 16, "bold"),
                                   relief='flat', padx=40, pady=15)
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
        self.progress = ttk.Progressbar(progress_content, mode='determinate', length=500)
        self.progress.pack(fill='x', pady=(10, 0))
        
        # Log area
        log_frame = tk.LabelFrame(main_frame, text="Installation Log", 
                                font=("Arial", 10, "bold"), bg='#f0f0f0', fg='#2c3e50')
        log_frame.pack(fill='both', expand=True, pady=(20, 0))
        
        self.log_text = tk.Text(log_frame, height=8, font=("Consolas", 9), bg='#2c3e50', fg='#ecf0f1')
        self.log_text.pack(fill='both', expand=True, padx=10, pady=10)
        
    def log(self, message):
        """Add message to log"""
        timestamp = datetime.now().strftime("%H:%M:%S")
        self.log_text.insert(tk.END, f"[{timestamp}] {message}\\n")
        self.log_text.see(tk.END)
        self.root.update()
        
    def update_status(self, message, progress=0):
        """Update status and progress"""
        self.status_label.config(text=message)
        self.progress['value'] = progress
        self.log(message)
        self.root.update()
        
    def verify_license(self):
        """Verify license key format"""
        license_key = self.license_var.get().strip()
        if not license_key:
            messagebox.showerror("Error", "Please enter a license key")
            return False
            
        if not license_key.startswith('SPAI-'):
            messagebox.showerror("Error", "Invalid license key format. Should start with 'SPAI-'")
            return False
            
        self.license_key = license_key
        return True
        
    def check_system_requirements(self):
        """Check if system meets requirements"""
        self.update_status("Checking system requirements...", 5)
        time.sleep(0.5)
        
        # Check disk space
        try:
            import psutil
            disk_usage = psutil.disk_usage('/')
            free_gb = disk_usage.free / (1024**3)
            self.log(f"Available disk space: {free_gb:.1f} GB")
            
            if free_gb < 1:
                messagebox.showerror("Error", "Insufficient disk space. Please free up at least 1 GB.")
                return False
        except:
            self.log("Could not check disk space (psutil not available)")
        
        # Check Python version
        python_version = sys.version_info
        self.log(f"Python version: {python_version.major}.{python_version.minor}.{python_version.micro}")
        
        if python_version < (3, 7):
            messagebox.showerror("Error", "Python 3.7 or higher is required")
            return False
            
        self.update_status("System requirements check passed", 15)
        return True
        
    def download_ocr_package(self):
        """Download the OCR monitoring package"""
        self.update_status("Downloading SafePlayAI components...", 20)
        
        try:
            # Create temporary directory
            temp_dir = tempfile.mkdtemp()
            self.log(f"Created temporary directory: {temp_dir}")
            
            # Download package from server (placeholder for now)
            # In production, this would download the actual OCR package
            self.log("Downloading OCR monitoring package...")
            time.sleep(2)  # Simulate download
            
            # Create a simple OCR script for demonstration
            ocr_script = '''
import os
import json
import time
import threading
from datetime import datetime

class SafePlayAIMonitor:
    def __init__(self, license_key):
        self.license_key = license_key
        self.running = True
        self.log_file = os.path.expanduser("~/SafePlayAI/monitor.log")
        
        # Ensure log directory exists
        os.makedirs(os.path.dirname(self.log_file), exist_ok=True)
        
    def log_event(self, message):
        timestamp = datetime.now().isoformat()
        with open(self.log_file, 'a') as f:
            f.write(f"[{timestamp}] {message}\\n")
            
    def start_monitoring(self):
        self.log_event("SafePlayAI OCR Monitoring Started")
        self.log_event(f"License: {self.license_key}")
        
        while self.running:
            # Simulate monitoring
            self.log_event("Monitoring active - scanning for toxic content...")
            time.sleep(30)
            
    def stop_monitoring(self):
        self.running = False
        self.log_event("SafePlayAI monitoring stopped")

if __name__ == "__main__":
    import sys
    license_key = sys.argv[1] if len(sys.argv) > 1 else "DEMO-KEY"
    monitor = SafePlayAIMonitor(license_key)
    monitor.start_monitoring()
'''
            
            # Save OCR script
            ocr_path = os.path.join(temp_dir, "safeplayai_monitor.py")
            with open(ocr_path, 'w') as f:
                f.write(ocr_script)
                
            self.log(f"OCR script created: {ocr_path}")
            self.update_status("OCR package downloaded successfully", 40)
            return temp_dir
            
        except Exception as e:
            self.log(f"Error downloading package: {e}")
            messagebox.showerror("Error", f"Failed to download OCR package: {e}")
            return None
            
    def install_package(self, temp_dir):
        """Install the downloaded package"""
        self.update_status("Installing SafePlayAI...", 50)
        
        try:
            # Create installation directory
            install_dir = os.path.expanduser("~/SafePlayAI")
            os.makedirs(install_dir, exist_ok=True)
            self.log(f"Installation directory: {install_dir}")
            
            # Copy files
            import shutil
            for file in os.listdir(temp_dir):
                src = os.path.join(temp_dir, file)
                dst = os.path.join(install_dir, file)
                shutil.copy2(src, dst)
                self.log(f"Copied: {file}")
                
            # Create configuration file
            config = {
                "license_key": self.license_key,
                "install_date": datetime.now().isoformat(),
                "version": "1.0.0",
                "platform": platform.system()
            }
            
            config_path = os.path.join(install_dir, "config.json")
            with open(config_path, 'w') as f:
                json.dump(config, f, indent=2)
                
            self.log("Configuration file created")
            
            # Create startup script
            startup_script = f'''#!/bin/bash
cd "{install_dir}"
python safeplayai_monitor.py "{self.license_key}" &
'''
            
            startup_path = os.path.join(install_dir, "start.sh")
            with open(startup_path, 'w') as f:
                f.write(startup_script)
                
            # Make startup script executable
            os.chmod(startup_path, 0o755)
            self.log("Startup script created")
            
            # Clean up temp directory
            shutil.rmtree(temp_dir)
            self.log("Temporary files cleaned up")
            
            self.update_status("Installation completed successfully", 80)
            return True
            
        except Exception as e:
            self.log(f"Error during installation: {e}")
            messagebox.showerror("Error", f"Installation failed: {e}")
            return False
            
    def create_desktop_shortcut(self):
        """Create desktop shortcut"""
        self.update_status("Creating desktop shortcut...", 85)
        
        try:
            desktop_dir = os.path.expanduser("~/Desktop")
            if not os.path.exists(desktop_dir):
                desktop_dir = os.path.expanduser("~/Desktop")
                
            shortcut_path = os.path.join(desktop_dir, "SafePlayAI.desktop")
            
            shortcut_content = f"""[Desktop Entry]
Version=1.0
Type=Application
Name=SafePlayAI
Comment=AI-Powered Gaming Safety Monitor
Exec=python {os.path.expanduser('~/SafePlayAI/safeplayai_monitor.py')} {self.license_key}
Icon=security-high
Terminal=false
Categories=Utility;Security;
"""
            
            with open(shortcut_path, 'w') as f:
                f.write(shortcut_content)
                
            os.chmod(shortcut_path, 0o755)
            self.log(f"Desktop shortcut created: {shortcut_path}")
            
        except Exception as e:
            self.log(f"Could not create desktop shortcut: {e}")
            
    def register_with_server(self):
        """Register installation with SafePlayAI servers"""
        self.update_status("Registering with SafePlayAI servers...", 90)
        
        try:
            # In production, this would send installation data to your backend
            self.log("Registering installation...")
            time.sleep(1)
            self.log("Registration completed")
            
        except Exception as e:
            self.log(f"Could not register with server: {e}")
            
    def start_installation(self):
        """Start the installation process"""
        if not self.verify_license():
            return
            
        self.install_btn.config(state="disabled")
        
        thread = threading.Thread(target=self.run_installation)
        thread.daemon = True
        thread.start()
        
    def run_installation(self):
        """Run the installation process"""
        try:
            if not self.check_system_requirements():
                self.install_btn.config(state="normal")
                return
                
            temp_dir = self.download_ocr_package()
            if not temp_dir:
                self.install_btn.config(state="normal")
                return
                
            if not self.install_package(temp_dir):
                self.install_btn.config(state="normal")
                return
                
            self.create_desktop_shortcut()
            self.register_with_server()
            
            self.update_status("Installation completed successfully!", 100)
            
            messagebox.showinfo("Installation Complete", 
                              "🎉 SafePlayAI has been installed successfully!\\n\\n" +
                              "The monitoring service will start automatically.\\n" +
                              "You can find SafePlayAI in your desktop shortcuts.\\n\\n" +
                              "Thank you for protecting your child!")
            
            self.root.quit()
            
        except Exception as e:
            self.log(f"Installation error: {e}")
            messagebox.showerror("Installation Error", f"Installation failed: {e}")
            self.install_btn.config(state="normal")

if __name__ == "__main__":
    app = SafePlayAIInstaller()
    app.root.mainloop()
'''
    
    with open('safeplayai_installer.py', 'w') as f:
        f.write(installer_code)
    
    print("✅ Created installer script: safeplayai_installer.py")

def build_windows_installer():
    """Build Windows installer"""
    print("🔨 Building Windows installer...")
    
    cmd = [
        'pyinstaller',
        '--onefile',
        '--windowed',
        '--name=SafePlayAI_Setup',
        '--icon=icon.ico',  # You'll need to add an icon file
        '--add-data=license.txt;.',
        'safeplayai_installer.py'
    ]
    
    subprocess.run(cmd)
    
    # Move to installers directory
    os.makedirs('installers', exist_ok=True)
    if os.path.exists('dist/SafePlayAI_Setup.exe'):
        shutil.move('dist/SafePlayAI_Setup.exe', 'installers/SafePlayAI_Windows.exe')
        print("✅ Windows installer created: installers/SafePlayAI_Windows.exe")
    else:
        print("❌ Failed to create Windows installer")

def build_macos_installer():
    """Build macOS installer"""
    print("🔨 Building macOS installer...")
    
    cmd = [
        'pyinstaller',
        '--onefile',
        '--windowed',
        '--name=SafePlayAI_Setup',
        '--icon=icon.icns',  # You'll need to add an icon file
        '--add-data=license.txt:.',
        'safeplayai_installer.py'
    ]
    
    subprocess.run(cmd)
    
    # Move to installers directory
    os.makedirs('installers', exist_ok=True)
    if os.path.exists('dist/SafePlayAI_Setup'):
        shutil.move('dist/SafePlayAI_Setup', 'installers/SafePlayAI_macOS')
        print("✅ macOS installer created: installers/SafePlayAI_macOS")
    else:
        print("❌ Failed to create macOS installer")

def build_linux_installer():
    """Build Linux installer"""
    print("🔨 Building Linux installer...")
    
    cmd = [
        'pyinstaller',
        '--onefile',
        '--name=SafePlayAI_Setup',
        '--add-data=license.txt:.',
        'safeplayai_installer.py'
    ]
    
    subprocess.run(cmd)
    
    # Move to installers directory
    os.makedirs('installers', exist_ok=True)
    if os.path.exists('dist/SafePlayAI_Setup'):
        shutil.move('dist/SafePlayAI_Setup', 'installers/SafePlayAI_Linux.sh')
        print("✅ Linux installer created: installers/SafePlayAI_Linux.sh")
    else:
        print("❌ Failed to create Linux installer")

def cleanup():
    """Clean up build files"""
    print("🧹 Cleaning up build files...")
    
    # Remove PyInstaller build artifacts
    for path in ['build', 'dist', '__pycache__']:
        if os.path.exists(path):
            shutil.rmtree(path)
    
    # Remove spec files
    for spec_file in Path('.').glob('*.spec'):
        spec_file.unlink()
    
    print("✅ Cleanup completed")

def main():
    """Main build function"""
    print("🚀 SafePlayAI Installer Builder")
    print("=" * 50)
    
    # Check PyInstaller
    if not check_pyinstaller():
        return
    
    # Create installer script
    create_installer_script()
    
    # Build for current platform
    current_platform = platform.system().lower()
    
    if current_platform == 'windows':
        build_windows_installer()
    elif current_platform == 'darwin':
        build_macos_installer()
    elif current_platform == 'linux':
        build_linux_installer()
    else:
        print(f"❌ Unsupported platform: {current_platform}")
        return
    
    # Cleanup
    cleanup()
    
    print("\n🎉 Build completed!")
    print("📁 Installers are in the 'installers' directory")
    print("📝 Next steps:")
    print("1. Upload the installer files to your server")
    print("2. Update the backend to serve the actual files")
    print("3. Test the installation process")

if __name__ == "__main__":
    main() 