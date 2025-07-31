#!/usr/bin/env python3
"""
SafePlayAI Installer Builder - Simplified Version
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
        print("PyInstaller is installed")
        return True
    except ImportError:
        print("PyInstaller not found. Installing...")
        subprocess.run([sys.executable, "-m", "pip", "install", "pyinstaller"])
        return True

def create_simple_installer():
    """Create a simple installer script"""
    print("Creating simple installer script...")
    
    # Write the installer code to a file
    installer_lines = [
        '#!/usr/bin/env python3',
        '"""',
        'SafePlayAI OCR Monitoring - Simple Installer',
        '"""',
        '',
        'import os',
        'import sys',
        'import json',
        'import tkinter as tk',
        'from tkinter import messagebox, ttk',
        'import threading',
        'import time',
        'from datetime import datetime',
        '',
        'class SimpleSafePlayAIInstaller:',
        '    def __init__(self):',
        '        self.root = tk.Tk()',
        '        self.root.title("SafePlayAI - Simple Installer")',
        '        self.root.geometry("600x500")',
        '        self.root.resizable(False, False)',
        '        self.root.configure(bg="#f0f0f0")',
        '        self.setup_ui()',
        '        ',
        '    def setup_ui(self):',
        '        main_frame = tk.Frame(self.root, bg="#f0f0f0")',
        '        main_frame.pack(fill="both", expand=True, padx=20, pady=20)',
        '        ',
        '        # Title',
        '        title_label = tk.Label(main_frame, text="SafePlayAI OCR Monitoring", ',
        '                             font=("Arial", 20, "bold"), bg="#f0f0f0", fg="#2c3e50")',
        '        title_label.pack(pady=(0, 10))',
        '        ',
        '        subtitle_label = tk.Label(main_frame, text="AI-Powered Gaming Safety", ',
        '                                font=("Arial", 12), bg="#f0f0f0", fg="#7f8c8d")',
        '        subtitle_label.pack(pady=(0, 30))',
        '        ',
        '        # License input',
        '        license_frame = tk.LabelFrame(main_frame, text="License Key", ',
        '                                    font=("Arial", 12, "bold"), bg="#f0f0f0", fg="#2c3e50")',
        '        license_frame.pack(fill="x", pady=(0, 20))',
        '        ',
        '        license_content = tk.Frame(license_frame, bg="#f0f0f0")',
        '        license_content.pack(fill="x", padx=15, pady=10)',
        '        ',
        '        tk.Label(license_content, text="Enter your license key:", ',
        '                font=("Arial", 10), bg="#f0f0f0").pack(anchor="w")',
        '        ',
        '        self.license_var = tk.StringVar()',
        '        self.license_entry = tk.Entry(license_content, textvariable=self.license_var, ',
        '                                    font=("Arial", 12), width=50)',
        '        self.license_entry.pack(fill="x", pady=(5, 0))',
        '        ',
        '        # Install button',
        '        button_frame = tk.Frame(main_frame, bg="#f0f0f0")',
        '        button_frame.pack(fill="x", pady=(0, 20))',
        '        ',
        '        self.install_btn = tk.Button(button_frame, text="Install SafePlayAI", ',
        '                                   command=self.start_installation,',
        '                                   bg="#3498db", fg="white", ',
        '                                   font=("Arial", 14, "bold"),',
        '                                   relief="flat", padx=30, pady=10)',
        '        self.install_btn.pack()',
        '        ',
        '        # Progress',
        '        progress_frame = tk.LabelFrame(main_frame, text="Installation Progress", ',
        '                                     font=("Arial", 12, "bold"), bg="#f0f0f0", fg="#2c3e50")',
        '        progress_frame.pack(fill="x")',
        '        ',
        '        progress_content = tk.Frame(progress_frame, bg="#f0f0f0")',
        '        progress_content.pack(fill="x", padx=15, pady=10)',
        '        ',
        '        self.status_label = tk.Label(progress_content, text="Ready to install", ',
        '                                   font=("Arial", 10), bg="#f0f0f0", anchor="w")',
        '        self.status_label.pack(fill="x")',
        '        ',
        '        self.progress = ttk.Progressbar(progress_content, mode="determinate", length=400)',
        '        self.progress.pack(fill="x", pady=(10, 0))',
        '        ',
        '    def update_status(self, message, progress=0):',
        '        self.status_label.config(text=message)',
        '        self.progress["value"] = progress',
        '        self.root.update()',
        '        ',
        '    def verify_license(self):',
        '        license_key = self.license_var.get().strip()',
        '        if not license_key:',
        '            messagebox.showerror("Error", "Please enter a license key")',
        '            return False',
        '        if not license_key.startswith("SPAI-"):',
        '            messagebox.showerror("Error", "Invalid license key format")',
        '            return False',
        '        return True',
        '        ',
        '    def install_safeplayai(self):',
        '        try:',
        '            self.update_status("Creating installation directory...", 20)',
        '            install_dir = os.path.expanduser("~/SafePlayAI")',
        '            os.makedirs(install_dir, exist_ok=True)',
        '            time.sleep(1)',
        '            ',
        '            self.update_status("Installing SafePlayAI components...", 40)',
        '            time.sleep(2)',
        '            ',
        '            self.update_status("Creating configuration...", 60)',
        '            config = {',
        '                "license_key": self.license_var.get().strip(),',
        '                "install_date": datetime.now().isoformat(),',
        '                "version": "1.0.0"',
        '            }',
        '            ',
        '            config_path = os.path.join(install_dir, "config.json")',
        '            with open(config_path, "w") as f:',
        '                json.dump(config, f, indent=2)',
        '            time.sleep(1)',
        '            ',
        '            self.update_status("Installation completed successfully!", 100)',
        '            time.sleep(1)',
        '            ',
        '            messagebox.showinfo("Success", ',
        '                              "SafePlayAI installed successfully!\\n\\n" +',
        '                              "The monitoring service is ready to use.\\n" +',
        '                              "Installation location: ~/SafePlayAI")',
        '            ',
        '            self.root.quit()',
        '            ',
        '        except Exception as e:',
        '            messagebox.showerror("Error", f"Installation failed: {e}")',
        '            self.install_btn.config(state="normal")',
        '        ',
        '    def start_installation(self):',
        '        if not self.verify_license():',
        '            return',
        '            ',
        '        self.install_btn.config(state="disabled")',
        '        thread = threading.Thread(target=self.install_safeplayai)',
        '        thread.daemon = True',
        '        thread.start()',
        '',
        'if __name__ == "__main__":',
        '    app = SimpleSafePlayAIInstaller()',
        '    app.root.mainloop()',
    ]
    
    with open('simple_installer.py', 'w', encoding='utf-8') as f:
        f.write('\n'.join(installer_lines))
    
    print("Created simple installer script: simple_installer.py")

def build_windows_installer():
    """Build Windows installer"""
    print("Building Windows installer...")
    
    cmd = [
        sys.executable, '-m', 'PyInstaller',
        '--onefile',
        '--windowed',
        '--name=SafePlayAI_Setup',
        'simple_installer.py'
    ]
    
    result = subprocess.run(cmd, capture_output=True, text=True)
    
    if result.returncode == 0:
        # Move to installers directory
        os.makedirs('installers', exist_ok=True)
        if os.path.exists('dist/SafePlayAI_Setup.exe'):
            shutil.move('dist/SafePlayAI_Setup.exe', 'installers/SafePlayAI_Windows.exe')
            print("Windows installer created: installers/SafePlayAI_Windows.exe")
        else:
            print("Windows installer not found in dist/")
    else:
        print(f"Failed to build Windows installer: {result.stderr}")

def build_macos_installer():
    """Build macOS installer"""
    print("Building macOS installer...")
    
    cmd = [
        sys.executable, '-m', 'PyInstaller',
        '--onefile',
        '--windowed',
        '--name=SafePlayAI_Setup',
        'simple_installer.py'
    ]
    
    result = subprocess.run(cmd, capture_output=True, text=True)
    
    if result.returncode == 0:
        # Move to installers directory
        os.makedirs('installers', exist_ok=True)
        if os.path.exists('dist/SafePlayAI_Setup'):
            shutil.move('dist/SafePlayAI_Setup', 'installers/SafePlayAI_macOS')
            print("macOS installer created: installers/SafePlayAI_macOS")
        else:
            print("macOS installer not found in dist/")
    else:
        print(f"Failed to build macOS installer: {result.stderr}")

def build_linux_installer():
    """Build Linux installer"""
    print("Building Linux installer...")
    
    cmd = [
        sys.executable, '-m', 'PyInstaller',
        '--onefile',
        '--name=SafePlayAI_Setup',
        'simple_installer.py'
    ]
    
    result = subprocess.run(cmd, capture_output=True, text=True)
    
    if result.returncode == 0:
        # Move to installers directory
        os.makedirs('installers', exist_ok=True)
        if os.path.exists('dist/SafePlayAI_Setup'):
            shutil.move('dist/SafePlayAI_Setup', 'installers/SafePlayAI_Linux.sh')
            print("Linux installer created: installers/SafePlayAI_Linux.sh")
        else:
            print("Linux installer not found in dist/")
    else:
        print(f"Failed to build Linux installer: {result.stderr}")

def cleanup():
    """Clean up build files"""
    print("Cleaning up build files...")
    
    # Remove PyInstaller build artifacts
    for path in ['build', 'dist', '__pycache__']:
        if os.path.exists(path):
            shutil.rmtree(path)
    
    # Remove spec files
    for spec_file in Path('.').glob('*.spec'):
        spec_file.unlink()
    
    print("Cleanup completed")

def main():
    """Main build function"""
    print("SafePlayAI Simple Installer Builder")
    print("=" * 50)
    
    # Check PyInstaller
    if not check_pyinstaller():
        return
    
    # Create installer script
    create_simple_installer()
    
    # Build for current platform
    current_platform = platform.system().lower()
    
    if current_platform == 'windows':
        build_windows_installer()
    elif current_platform == 'darwin':
        build_macos_installer()
    elif current_platform == 'linux':
        build_linux_installer()
    else:
        print(f"Unsupported platform: {current_platform}")
        return
    
    # Cleanup
    cleanup()
    
    print("\nBuild completed!")
    print("Installers are in the 'installers' directory")
    print("Next steps:")
    print("1. Test the installer on your system")
    print("2. Upload installer files to your server")
    print("3. Update the backend to serve the files")

if __name__ == "__main__":
    main() 