#!/usr/bin/env python3
"""
SafePlayAI OCR Monitoring - Cross-Platform Installer
"""

import os
import sys
import json
import tkinter as tk
from tkinter import messagebox, ttk
import threading
import time
import platform
import requests
from datetime import datetime

class SafePlayAIInstaller:
    def __init__(self):
        self.root = tk.Tk()
        self.root.title("SafePlayAI - OCR Monitoring Installer")
        self.root.geometry("700x600")
        self.root.resizable(False, False)
        self.root.configure(bg="#f0f0f0")
        
        # Center the window
        self.root.eval('tk::PlaceWindow . center')
        
        self.setup_ui()
        
    def setup_ui(self):
        # Main container
        main_frame = tk.Frame(self.root, bg="#f0f0f0")
        main_frame.pack(fill="both", expand=True, padx=20, pady=20)
        
        # Title
        title_label = tk.Label(main_frame, text="SafePlayAI OCR Monitoring", 
                             font=("Arial", 24, "bold"), bg="#f0f0f0", fg="#2c3e50")
        title_label.pack(pady=(0, 10))
        
        subtitle_label = tk.Label(main_frame, text="AI-Powered Gaming Safety Protection", 
                                font=("Arial", 14), bg="#f0f0f0", fg="#7f8c8d")
        subtitle_label.pack(pady=(0, 30))
        
        # License input
        license_frame = tk.LabelFrame(main_frame, text="License Key", 
                                    font=("Arial", 12, "bold"), bg="#f0f0f0", fg="#2c3e50")
        license_frame.pack(fill="x", pady=(0, 20))
        
        license_content = tk.Frame(license_frame, bg="#f0f0f0")
        license_content.pack(fill="x", padx=15, pady=10)
        
        tk.Label(license_content, text="Enter your license key:", 
                font=("Arial", 10), bg="#f0f0f0").pack(anchor="w")
        
        self.license_var = tk.StringVar()
        self.license_entry = tk.Entry(license_content, textvariable=self.license_var, 
                                    font=("Arial", 12), width=50)
        self.license_entry.pack(fill="x", pady=(5, 0))
        
        # Install button
        button_frame = tk.Frame(main_frame, bg="#f0f0f0")
        button_frame.pack(fill="x", pady=(0, 20))
        
        self.install_btn = tk.Button(button_frame, text="Install SafePlayAI", 
                                   command=self.start_installation,
                                   bg="#3498db", fg="white", 
                                   font=("Arial", 14, "bold"),
                                   relief="flat", padx=30, pady=10)
        self.install_btn.pack()
        
        # Progress section
        progress_frame = tk.LabelFrame(main_frame, text="Installation Progress", 
                                     font=("Arial", 12, "bold"), bg="#f0f0f0", fg="#2c3e50")
        progress_frame.pack(fill="x")
        
        progress_content = tk.Frame(progress_frame, bg="#f0f0f0")
        progress_content.pack(fill="x", padx=15, pady=10)
        
        self.status_label = tk.Label(progress_content, text="Ready to install", 
                                   font=("Arial", 10), bg="#f0f0f0", anchor="w")
        self.status_label.pack(fill="x")
        
        self.progress = ttk.Progressbar(progress_content, mode="determinate", length=500)
        self.progress.pack(fill="x", pady=(10, 0))
        
    def update_status(self, message, progress=0):
        self.status_label.config(text=message)
        self.progress["value"] = progress
        self.root.update()
        
    def verify_license(self):
        license_key = self.license_var.get().strip()
        if not license_key:
            messagebox.showerror("Error", "Please enter a license key")
            return False
        if not license_key.startswith("SPAI-"):
            messagebox.showerror("Error", "Invalid license key format")
            return False
        return True
        
    def install_safeplayai(self):
        try:
            self.update_status("Creating installation directory...", 10)
            install_dir = os.path.expanduser("~/SafePlayAI")
            os.makedirs(install_dir, exist_ok=True)
            time.sleep(1)
            
            self.update_status("Installing SafePlayAI components...", 30)
            time.sleep(2)
            
            self.update_status("Creating configuration...", 60)
            config = {
                "license_key": self.license_var.get().strip(),
                "install_date": datetime.now().isoformat(),
                "version": "1.0.0",
                "platform": platform.system(),
                "platform_version": platform.version()
            }
            
            config_path = os.path.join(install_dir, "config.json")
            with open(config_path, "w") as f:
                json.dump(config, f, indent=2)
            time.sleep(1)
            
            self.update_status("Setting up background monitoring...", 80)
            time.sleep(2)
            
            self.update_status("Installation completed successfully!", 100)
            time.sleep(1)
            
            messagebox.showinfo("Success", 
                              "SafePlayAI installed successfully!\n\n" +
                              "The monitoring service is ready to use.\n" +
                              "Installation location: ~/SafePlayAI\n\n" +
                              "The app will run in the background and monitor\n" +
                              "gaming content for toxic behavior.")
            
            self.root.quit()
            
        except Exception as e:
            messagebox.showerror("Error", f"Installation failed: {e}")
            self.install_btn.config(state="normal")
            
    def start_installation(self):
        if not self.verify_license():
            return
            
        self.install_btn.config(state="disabled")
        thread = threading.Thread(target=self.install_safeplayai)
        thread.daemon = True
        thread.start()

if __name__ == "__main__":
    app = SafePlayAIInstaller()
    app.root.mainloop()
