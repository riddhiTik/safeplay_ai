#!/usr/bin/env python3
"""
SafePlayAI Test Installer
Simple test to verify PyInstaller compilation works
"""

import tkinter as tk
from tkinter import messagebox
import os
import sys

class TestInstaller:
    def __init__(self):
        self.root = tk.Tk()
        self.root.title("SafePlayAI Test Installer")
        self.root.geometry("400x300")
        self.root.resizable(False, False)
        
        # Center the window
        self.root.eval('tk::PlaceWindow . center')
        
        self.setup_ui()
        
    def setup_ui(self):
        # Main container
        main_frame = tk.Frame(self.root, bg='#f0f0f0')
        main_frame.pack(fill='both', expand=True, padx=20, pady=20)
        
        # Title
        title_label = tk.Label(main_frame, text="SafePlayAI Test Installer", 
                             font=("Arial", 18, "bold"), bg='#f0f0f0', fg='#2c3e50')
        title_label.pack(pady=(0, 20))
        
        # Info
        info_label = tk.Label(main_frame, text="This is a test installer to verify PyInstaller compilation works correctly.", 
                            font=("Arial", 10), bg='#f0f0f0', fg='#7f8c8d', wraplength=350)
        info_label.pack(pady=(0, 20))
        
        # System info
        system_frame = tk.Frame(main_frame, bg='#f0f0f0')
        system_frame.pack(fill='x', pady=(0, 20))
        
        tk.Label(system_frame, text=f"Python Version: {sys.version}", 
                font=("Arial", 9), bg='#f0f0f0', anchor='w').pack(fill='x')
        tk.Label(system_frame, text=f"Platform: {sys.platform}", 
                font=("Arial", 9), bg='#f0f0f0', anchor='w').pack(fill='x')
        tk.Label(system_frame, text=f"Current Directory: {os.getcwd()}", 
                font=("Arial", 9), bg='#f0f0f0', anchor='w').pack(fill='x')
        
        # Test button
        test_btn = tk.Button(main_frame, text="Test Installation", 
                           command=self.test_installation,
                           bg="#3498db", fg="white", 
                           font=("Arial", 12, "bold"),
                           relief='flat', padx=20, pady=10)
        test_btn.pack(pady=(0, 20))
        
        # Success indicator
        self.success_label = tk.Label(main_frame, text="Ready to test", 
                                    font=("Arial", 10), bg='#f0f0f0', fg='#27ae60')
        self.success_label.pack()
        
    def test_installation(self):
        """Test the installation process"""
        self.success_label.config(text="Testing installation...", fg='#f39c12')
        self.root.update()
        
        # Simulate installation steps
        import time
        time.sleep(1)
        
        # Create test directory
        test_dir = os.path.join(os.path.expanduser("~"), "SafePlayAI_Test")
        os.makedirs(test_dir, exist_ok=True)
        
        # Create test file
        test_file = os.path.join(test_dir, "test_config.json")
        import json
        config = {
            "test": True,
            "timestamp": time.time(),
            "status": "installed"
        }
        with open(test_file, 'w') as f:
            json.dump(config, f, indent=2)
        
        time.sleep(1)
        
        # Show success
        self.success_label.config(text="✅ Installation test successful!", fg='#27ae60')
        messagebox.showinfo("Success", f"Test installation completed!\n\nFiles created in: {test_dir}")
    
    def run(self):
        self.root.mainloop()

if __name__ == "__main__":
    app = TestInstaller()
    app.run() 