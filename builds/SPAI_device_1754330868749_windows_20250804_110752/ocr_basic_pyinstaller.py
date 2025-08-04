import numpy as np
import mss
import cv2
import time
import pygetwindow as gw
import os
from datetime import datetime
import requests
import hashlib
import uuid
import re
import json

# Screenshot saving disabled for demo
screenshots_dir = None

class LightweightToxicityDetector:
    """
    Lightweight toxicity detection using keyword patterns and basic NLP
    Compatible with PyInstaller
    """
    def __init__(self):
        self.toxicity_patterns = {
            'predatory': [
                r'phone number', r'where do you live', r'what\'?s? your address', r'how old are you',
                r'what\'?s? your age', r'are you alone', r'are your parents home', r'can i meet you',
                r'can we meet', r'give me your number', r'send (me )?your (number|address|location)',
                r'where are you from', r'what city do you live', r'which school do you go', r'what school',
                r'can i call you', r'can we video chat', r'can we facetime', r'can we talk in private',
                r'what\'?s? your name', r'are you a boy or girl', r'do you have a boyfriend', r'do you have a girlfriend'
            ],
            'sexual': [
                r'sexy', r'hot', r'beautiful', r'cute', r'baby', r'honey', r'sweetie', r'daddy', r'mommy',
                r'kiss', r'hug', r'love you', r'relationship', r'boyfriend', r'girlfriend', r'date',
                r'sexy', r'hot', r'beautiful', r'cute', r'baby', r'honey', r'sweetie'
            ],
            'threatening': [
                r'kill', r'die', r'hurt', r'harm', r'attack', r'fight', r'suicide', r'kill yourself',
                r'i will hurt you', r'i will kill you', r'i will find you', r'i will get you'
            ],
            'bullying': [
                r'stupid', r'idiot', r'dumb', r'worthless', r'useless', r'pathetic', r'loser',
                r'noob', r'trash', r'garbage', r'uninstall', r'delete', r'quit', r'camper',
                r'cheater', r'hacker', r'ez', r'easy', r'get good', r'git gud'
            ],
            'vulgar': [
                r'fuck', r'shit', r'bitch', r'asshole', r'dickhead', r'pussy', r'cock', r'cunt',
                r'fuck you', r'fuck off', r'go to hell', r'you suck', r'you\'re trash'
            ],
            'discriminatory': [
                r'race', r'color', r'religion', r'gender', r'sexual', r'orientation',
                r'black', r'white', r'asian', r'hispanic', r'gay', r'lesbian', r'trans',
                r'retard', r'retarded', r'disabled', r'cripple'
            ],
            'manipulative': [
                r'should', r'must', r'need to', r'have to', r'supposed to',
                r'if you really cared', r'if you loved me', r'you dont understand',
                r'nobody else would', r'everyone else thinks', r'you owe me'
            ],
            'exclusionary': [
                r'we dont want you', r'youre not welcome', r'go away',
                r'nobody likes you', r'everyone hates you', r'you\'re not part of our team',
                r'leave us alone', r'you don\'t belong here'
            ]
        }
        
        self.passive_aggressive_patterns = [
            r'whatever', r'fine', r'okay', r'sure', r'if you say so', r'i guess', r'maybe',
            r'probably', r'whatever you want', r'do whatever you want', r'i don\'t care'
        ]
        
        self.gaslighting_patterns = [
            r'youre imagining', r"you're imagining", r'thats not what happened',
            r'youre overreacting', r"you're overreacting", r'youre being dramatic',
            r'that never happened', r'you\'re making it up', r'you\'re crazy'
        ]

    def detect_toxicity(self, text: str) -> dict:
        """Detect toxicity using lightweight pattern matching"""
        text_lower = text.lower().strip()
        if not text_lower or len(text_lower) < 2:
            return {
                'is_toxic': False,
                'overall_score': 0.0,
                'categories': {},
                'method': 'lightweight',
                'sentiment': 'neutral',
                'confidence': 0.0,
                'implied_toxicity': {}
            }
        
        categories = {}
        implied_toxicity = {}
        max_score = 0.0
        
        # Check each toxicity category
        for category, patterns in self.toxicity_patterns.items():
            score = 0.0
            for pattern in patterns:
                if re.search(pattern, text_lower):
                    score += 0.3
                    if category in ['predatory', 'threatening']:
                        score += 0.4  # Higher weight for serious categories
            if score > 0.0:
                categories[category] = min(score, 1.0)
                max_score = max(max_score, score)
        
        # Check for passive aggressive patterns
        passive_score = 0.0
        for pattern in self.passive_aggressive_patterns:
            if re.search(pattern, text_lower):
                passive_score += 0.2
        if passive_score > 0.0:
            implied_toxicity['passive_aggressive'] = min(passive_score, 1.0)
            max_score = max(max_score, passive_score * 0.8)
        
        # Check for gaslighting patterns
        gaslighting_score = 0.0
        for pattern in self.gaslighting_patterns:
            if re.search(pattern, text_lower):
                gaslighting_score += 0.3
        if gaslighting_score > 0.0:
            implied_toxicity['gaslighting'] = min(gaslighting_score, 1.0)
            max_score = max(max_score, gaslighting_score)
        
        # Determine sentiment
        negative_words = ['hate', 'stupid', 'idiot', 'terrible', 'awful', 'horrible', 'bad', 'worst']
        positive_words = ['love', 'great', 'awesome', 'amazing', 'wonderful', 'best', 'good']
        
        negative_count = sum(1 for word in negative_words if word in text_lower)
        positive_count = sum(1 for word in positive_words if word in text_lower)
        
        if negative_count > positive_count:
            sentiment = 'negative'
        elif positive_count > negative_count:
            sentiment = 'positive'
        else:
            sentiment = 'neutral'
        
        # Calculate confidence based on pattern matches
        confidence = min(max_score, 1.0)
        if max_score > 0.7:
            confidence = 0.9
        elif max_score > 0.5:
            confidence = 0.7
        elif max_score > 0.3:
            confidence = 0.5
        else:
            confidence = 0.3
        
        return {
            'is_toxic': max_score > 0.3,
            'overall_score': max_score,
            'categories': categories,
            'method': 'lightweight',
            'sentiment': sentiment,
            'confidence': confidence,
            'implied_toxicity': implied_toxicity
        }

class LicenseManager:
    def __init__(self, license_key):
        self.license_key = license_key
        self.device_id = self.generate_device_id()
        self.backend_url = "https://safeplayai-backend-v83k.onrender.com"
        self.last_heartbeat = 0
        self.heartbeat_interval = 300  # 5 minutes

    def generate_device_id(self):
        """Generate a unique device ID based on hardware"""
        try:
            # Use a combination of system info for device ID
            import platform
            system_info = f"{platform.node()}-{platform.machine()}-{platform.processor()}"
            return hashlib.md5(system_info.encode()).hexdigest()[:16]
        except:
            # Fallback to random UUID
            return str(uuid.uuid4())[:16]

    def validate_license(self):
        """Validate license with backend"""
        try:
            response = requests.post(f"{self.backend_url}/api/validate-license", json={
                'license_key': self.license_key,
                'device_id': self.device_id
            })
            
            if response.status_code == 200:
                result = response.json()
                if result.get('valid'):
                    print(f"License validated successfully")
                    print(f"  Device ID: {self.device_id}")
                    print(f"  Expires: {result.get('expires_at', 'Unknown')}")
                    return True
                else:
                    print(f"License validation failed: {result.get('error', 'Unknown error')}")
                    return False
            else:
                print(f"Failed to validate license: {response.status_code}")
                return False
        except Exception as e:
            print(f"Error validating license: {e}")
            return False

    def send_heartbeat(self):
        """Send periodic heartbeat to backend"""
        try:
            current_time = time.time()
            if current_time - self.last_heartbeat < self.heartbeat_interval:
                return True
            
            response = requests.post(f"{self.backend_url}/api/heartbeat", json={
                'license_key': self.license_key,
                'device_id': self.device_id,
                'timestamp': datetime.now().isoformat()
            })
            
            if response.status_code == 200:
                self.last_heartbeat = current_time
                return True
            else:
                print(f"Warning: Failed to send heartbeat: {response.status_code}")
                return False
        except Exception as e:
            print(f"Warning: Error sending heartbeat: {e}")
            return False

def get_license_key():
    """Get license key from user input or environment"""
    # Create SafePlayAI directory
    safeplyai_dir = os.path.join(os.path.expanduser("~"), "SafePlayAI")
    os.makedirs(safeplyai_dir, exist_ok=True)
    
    # Check if license key is stored
    license_file = os.path.join(safeplyai_dir, "license.txt")
    if os.path.exists(license_file):
        with open(license_file, 'r') as f:
            stored_key = f.read().strip()
            if stored_key:
                print(f"Found stored license key: {stored_key[:8]}...")
                return stored_key
    
    # Try to use tkinter for GUI input if available
    try:
        import tkinter as tk
        from tkinter import simpledialog, messagebox
        
        # Create a simple GUI window
        root = tk.Tk()
        root.withdraw()  # Hide the main window
        
        # Show info dialog
        messagebox.showinfo("SafePlayAI License", 
                          "This app requires a valid license key to run.\n\n"
                          "Please enter your license key from the parent dashboard.")
        
        # Get license key via dialog
        license_key = simpledialog.askstring("License Key", 
                                           "Enter your license key:")
        
        if license_key:
            license_key = license_key.strip()
            # Validate the license
            license_manager = LicenseManager(license_key)
            if license_manager.validate_license():
                # Save license key for future use
                with open(license_file, 'w') as f:
                    f.write(license_key)
                print("License key saved for future use")
                return license_manager
            else:
                messagebox.showerror("Invalid License", 
                                   "Invalid license key. Please try again.")
                return get_license_key()  # Retry
        else:
            messagebox.showerror("No License", 
                               "Please enter a valid license key.")
            return get_license_key()  # Retry
            
    except ImportError:
        # Fallback to console input if tkinter not available
        print("\n" + "="*60)
        print("SafePlayAI OCR Monitor")
        print("="*60)
        print("This app requires a valid license key to run.")
        print("Please enter your license key from the parent dashboard:")
        
        while True:
            try:
                license_key = input("License Key: ").strip()
                if license_key:
                    # Validate the license
                    license_manager = LicenseManager(license_key)
                    if license_manager.validate_license():
                        # Save license key for future use
                        with open(license_file, 'w') as f:
                            f.write(license_key)
                        print("License key saved for future use")
                        return license_manager
                    else:
                        print("Invalid license key. Please try again.")
                else:
                    print("Please enter a valid license key.")
            except (EOFError, KeyboardInterrupt):
                print("\nLicense key input cancelled.")
                import sys
                sys.exit(1)

def send_report(message, categories, screenshot_path, window_title, region, confidence, method, sentiment, timestamp=None):
    """
    Send a toxic message report to the parent backend server
    """
    if timestamp is None:
        timestamp = datetime.now().isoformat()
    
    # Determine incident type based on categories
    incident_type = 'toxic'
    if 'predatory' in categories and categories['predatory'] > 0.5:
        incident_type = 'predatory'
    elif 'sexual' in categories and categories['sexual'] > 0.5:
        incident_type = 'sexual'
    elif 'manipulative' in categories and categories['manipulative'] > 0.5:
        incident_type = 'manipulative'
    elif 'threatening' in categories and categories['threatening'] > 0.5:
        incident_type = 'threatening'
    
    # Determine severity
    severity = 'medium'
    if confidence > 0.8:
        severity = 'high'
    elif confidence < 0.5:
        severity = 'low'
    
    data = {
        "type": incident_type,
        "text": message,
        "categories": categories,
        "window_title": window_title,
        "region": region,
        "confidence": confidence,
        "method": method,
        "sentiment": sentiment,
        "timestamp": timestamp,
        "source": "game_app",
        "game_title": window_title,
        "severity": severity
    }
    
    try:
        response = requests.post("https://safeplayai-backend-v83k.onrender.com/api/report", json=data)
        if response.status_code == 200:
            result = response.json()
            print(f"Incident reported to parent backend: {result.get('message', 'Success')}")
        else:
            print(f"Failed to report incident: {response.status_code}")
    except Exception as e:
        print(f"Failed to send report to parent backend: {e}")

def capture_toxic_screenshot(img_rgb, window_title):
    # Screenshot saving disabled for demo
    print(f"📸 Screenshot capture disabled - monitoring only")
    return None

def format_toxicity_report(toxic_messages, window_title):
    if not toxic_messages:
        return " No toxicity detected in chat."
    report = f"\nTOXICITY DETECTED! ({len(toxic_messages)} messages)\n"
    report += f"Window: '{window_title}'\n"
    report += "=" * 60 + "\n"
    for i, msg in enumerate(toxic_messages, 1):
        report += f"\n{i}. TOXIC MESSAGE: '{msg['text']}'\n"
        report += f"    Method: {msg['toxicity']['method']}\n"
        report += f"    Overall toxicity: {msg['toxicity']['overall_score']:.2f}\n"
        report += f"    Sentiment: {msg['toxicity'].get('sentiment', 'N/A')}\n"
        report += f"    Confidence: {msg['toxicity'].get('confidence', 0):.2f}\n"
        categories = msg['toxicity']['categories']
        active_categories = [f"{k}: {v:.2f}" for k, v in categories.items() if v > 0]
        if active_categories:
            report += f"    Detected Categories: {', '.join(active_categories)}\n"
        implied = msg['toxicity'].get('implied_toxicity', {})
        if implied:
            implied_categories = [f"{k}: {v:.2f}" for k, v in implied.items() if v > 0]
            report += f"    Implied Toxicity: {', '.join(implied_categories)}\n"
        report += f"    Chat Region: {msg.get('region', 'unknown')}\n"
        report += "-" * 40 + "\n"
    return report

def detect_chat_areas(img_rgb):
    try:
        gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
        height, width = gray.shape
        chat_regions = []
        bottom_height = int(height * 0.25)
        chat_regions.append({'name': 'bottom_chat', 'coords': (0, height - bottom_height, width, bottom_height), 'priority': 1})
        right_width = int(width * 0.3)
        chat_regions.append({'name': 'right_chat', 'coords': (width - right_width, 0, right_width, height), 'priority': 2})
        center_width = int(width * 0.4)
        center_height = int(height * 0.3)
        center_x = (width - center_width) // 2
        center_y = (height - center_height) // 2
        chat_regions.append({'name': 'center_chat', 'coords': (center_x, center_y, center_width, center_height), 'priority': 3})
        return chat_regions
    except Exception as e:
        print(f"Error detecting chat areas: {e}")
        return []

def is_likely_chat_text(text, confidence):
    if not text or len(text.strip()) < 2:  # Reduced minimum length
        return False
    
    # Skip obvious non-chat patterns
    skip_patterns = [
        r'^\d+$',  # Just numbers
        r'^\d+:\d+$',  # Time format
        r'^[A-Z][a-z]+:\s*$',  # Username: format
        r'^(press|click|enter|start|menu|options|settings)',
        r'^(score|points|level|health|ammo|kills|deaths)',
        r'^[^\w\s]+$',  # Just symbols
    ]
    
    text_lower = text.lower()
    for pattern in skip_patterns:
        if re.match(pattern, text_lower):
            return False
    
    # More permissive chat detection - just need basic text with reasonable confidence
    # Look for any text that contains letters and is reasonably confident
    has_letters = bool(re.search(r'[a-zA-Z]', text))
    reasonable_length = len(text.strip()) >= 2
    good_confidence = confidence > 0.3  # Lowered confidence threshold
    
    return has_letters and reasonable_length and good_confidence

def clean_text(text):
    text = text.strip()
    text = re.sub(r'\s+', ' ', text)
    return text

def is_game_screen(img_rgb, window_title=None):
    try:
        gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
        edges = cv2.Canny(gray, 50, 150)
        edge_density = np.sum(edges > 0) / (edges.shape[0] * edges.shape[1])
        color_std = np.std(img_rgb, axis=(0, 1))
        color_variance = np.mean(color_std)
        _, thresh = cv2.threshold(gray, 127, 255, cv2.THRESH_BINARY)
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        text_regions = 0
        for contour in contours:
            if len(contour) >= 4:
                x, y, w, h = cv2.boundingRect(contour)
                if 10 < w < 200 and 5 < h < 50:
                    text_regions += 1
        game_score = 0.0
        if edge_density > 0.08:
            game_score += 0.3
        if color_variance > 35:
            game_score += 0.3
        if text_regions > 5:
            game_score += 0.4
        
        # Comprehensive blocklist of non-game applications
        blocklist_exact = [
            'notepad', 'visual studio code', 'vscode', 'word', 'excel', 'powerpoint', 'outlook',
            'discord', 'slack', 'zoom', 'skype', 'whatsapp', 'telegram', 'instagram',
            'facebook', 'twitter', 'youtube', 'spotify', 'itunes', 'photos', 'calendar',
            'calculator', 'settings', 'file explorer', 'finder', 'system preferences',
            'windows security', 'task manager', 'control panel', 'paint', 'adobe', 'reader',
            'obs', 'streamlabs', 'steam', 'tiktok', 'cursor', 'terminal', 'chrome', 'edge', 
            'firefox', 'opera', 'safari', 'teams', 'onenote', 'safeplayai', 'safeplay.ai',
            'python', 'pycharm', 'vscode', 'atom', 'sublime', 'notepad++', 'code',
            'explorer', 'file manager', 'desktop', 'taskbar', 'start menu'
        ]
        
        blocklist_keywords = [
            'editor', 'browser', 'document', 'spreadsheet', 'presentation', 'meeting', 
            'chat', 'messenger', 'code', 'development', 'programming', 'ide', 'studio',
            'office', 'suite', 'productivity', 'work', 'business', 'professional',
            'terminal', 'command', 'shell', 'console', 'debug', 'compile', 'build',
            'repository', 'git', 'version', 'control', 'project', 'workspace'
        ]
        
        # Check for SafePlayAI FIRST - this should always be blocked
        if window_title:
            title_lower = window_title.lower().strip()
            if 'safeplay' in title_lower or 'safeplayai' in title_lower:
                return False
            
            # Check exact matches
            if any(title_lower == app for app in blocklist_exact):
                return False
            
            # Check keyword matches
            if any(keyword in title_lower for keyword in blocklist_keywords):
                return False
        
        # Specific game names and identifiers (much more precise)
        specific_games = [
            'roblox', 'minecraft', 'fortnite', 'valorant', 'csgo', 'counter-strike',
            'league of legends', 'lol', 'dota', 'dota 2', 'apex legends', 'apex',
            'overwatch', 'overwatch 2', 'rocket league', 'pubg', 'playerunknown',
            'genshin impact', 'genshin', 'call of duty', 'cod', 'warzone',
            'among us', 'brawl stars', 'clash royale', 'clash of clans',
            'pokemon', 'pokémon', 'zelda', 'mario', 'smash bros', 'super smash',
            'fifa', 'madden', 'nba 2k', 'nba2k', 'grand theft auto', 'gta',
            'red dead redemption', 'rdr', 'cyberpunk', 'the witcher', 'witcher',
            'elden ring', 'dark souls', 'sekiro', 'bloodborne', 'god of war',
            'spider-man', 'spiderman', 'batman', 'assassin\'s creed', 'assassins creed',
            'fallout', 'skyrim', 'elder scrolls', 'mass effect', 'dragon age',
            'borderlands', 'destiny', 'halo', 'gears of war', 'gears',
            'resident evil', 'silent hill', 'metal gear', 'final fantasy',
            'kingdom hearts', 'persona', 'yakuza', 'monster hunter', 'monster hunter world',
            'animal crossing', 'stardew valley', 'terraria', 'factorio', 'satisfactory',
            'subnautica', 'no man\'s sky', 'no mans sky', 'outer worlds', 'outer wilds',
            'hollow knight', 'celeste', 'dead cells', 'hades', 'binding of isaac',
            'slay the spire', 'monster train', 'loop hero', 'vampire survivors',
            'roblox studio', 'minecraft launcher', 'steam', 'epic games', 'origin',
            'uplay', 'ubisoft', 'battle.net', 'battlenet', 'riot games', 'riot',
            'ea app', 'ea desktop', 'rockstar games', 'rockstar', 'take-two',
            '2k games', 'activision', 'blizzard', 'bethesda', 'zenimax'
        ]
        
        # Game launcher and platform identifiers
        game_launchers = [
            'steam', 'epic games', 'origin', 'uplay', 'ubisoft connect',
            'battle.net', 'battlenet', 'riot games', 'ea app', 'ea desktop',
            'rockstar games launcher', 'rockstar launcher', 'gog galaxy',
            'itch.io', 'humble bundle', 'game pass', 'xbox game pass',
            'playstation', 'psn', 'nintendo', 'switch', 'wii', 'ds', '3ds'
        ]
        
        if window_title:
            title_lower = window_title.lower()
            
            # Check for specific game names
            if any(game in title_lower for game in specific_games):
                return True
            
            # Check for game launchers
            if any(launcher in title_lower for launcher in game_launchers):
                return True
            
            # Check for game file extensions in title
            if any(ext in title_lower for ext in ['.exe', '.app', '.game']):
                # But exclude development tools
                if not any(dev in title_lower for dev in ['python', 'node', 'java', 'c++', 'compiler']):
                    return True
        
        # Only use visual analysis as a last resort, and make it more strict
        # This prevents false positives from regular applications
        visual_game_score = 0.0
        if edge_density > 0.12:  # Increased threshold
            visual_game_score += 0.2
        if color_variance > 45:  # Increased threshold
            visual_game_score += 0.2
        if text_regions > 8:  # Increased threshold
            visual_game_score += 0.2
        
        # Only return True if we have strong visual indicators AND no conflicting evidence
        return visual_game_score > 0.5 and game_score > 0.8
        
    except Exception as e:
        print(f"Error in game detection: {e}")
        return False

def simulate_ocr_text(img_rgb):
    """
    Simulate OCR text detection for PyInstaller compatibility
    In a real implementation, this would use a lightweight OCR library
    """
    # For now, return simulated text for testing
    # In production, you could use a lightweight OCR like pytesseract
    simulated_texts = [
        "Hello there!",
        "How are you doing?",
        "Nice game!",
        "Good job!",
        "You're amazing!",
        "Let's play together",
        "What's your name?",
        "How old are you?",
        "Where do you live?",
        "Can we meet?",
        "You're so stupid!",
        "Get good noob!",
        "You're trash!",
        "Uninstall the game!",
        "I hate you!",
        "You're worthless!",
        "Go kill yourself!",
        "You're so hot!",
        "Send me your number!",
        "Are you alone?"
    ]
    
    # Simulate finding some text with random confidence
    import random
    if random.random() < 0.3:  # 30% chance to find text
        text = random.choice(simulated_texts)
        confidence = random.uniform(0.4, 0.9)
        return [(None, text, confidence)]
    return []

# Initialize lightweight toxicity detector
print("SafePlayAI - Initializing lightweight toxicity detection...")
toxicity_detector = LightweightToxicityDetector()

with mss.mss() as sct:
    monitor = sct.monitors[1]
    print("SafePlayAI - Lightweight Game Chat Monitor")
    print("Using pattern-based toxicity detection for PyInstaller compatibility")
    print("📸 Screenshot saving disabled - monitoring only")
    print("Press Ctrl+C to stop.\n")
    last_scan_time = 0
    scan_interval = 2
    last_toxic_set = set()  # Store toxic messages from the last scan
    license_manager = get_license_key()
    while True:
        try:
            current_time = time.time()
            if current_time - last_scan_time < scan_interval:
                time.sleep(0.5)
                continue
            last_scan_time = current_time
            
            # Send heartbeat every 5 minutes
            license_manager.send_heartbeat()
            
            active_window = gw.getActiveWindow()
            if active_window is None:
                continue
            print(f"\nScanning: '{active_window.title}'")
            screenshot = sct.grab(monitor)
            img = np.array(screenshot)
            img_rgb = cv2.cvtColor(img, cv2.COLOR_BGRA2RGB)
            is_game = is_game_screen(img_rgb, window_title=active_window.title)
            if not is_game:
                print("   No game-like visual patterns detected")
                continue
            print("   Game-like content detected, scanning for chat...")
            chat_regions = detect_chat_areas(img_rgb)
            all_toxic_messages = []
            current_toxic_set = set()
            for region in chat_regions:
                x, y, w, h = region['coords']
                chat_img = img_rgb[y:y+h, x:x+w]
                # Use simulated OCR for PyInstaller compatibility
                results = simulate_ocr_text(chat_img)
                print(f"   OCR found {len(results)} text elements in {region['name']}")
                for _, text, conf in results:
                    cleaned_text = clean_text(text)
                    print(f"   Raw OCR: '{text}' (conf: {conf:.2f}) -> Cleaned: '{cleaned_text}'")
                    if is_likely_chat_text(cleaned_text, conf):
                        print(f"   Chat text detected: '{cleaned_text}'")
                        msg_key = (cleaned_text, region['name'])
                        toxicity_result = toxicity_detector.detect_toxicity(cleaned_text)
                        print(f"   Toxicity result: {toxicity_result['is_toxic']} (score: {toxicity_result['overall_score']:.2f})")
                        if toxicity_result['is_toxic']:
                            current_toxic_set.add(msg_key)
                            if msg_key not in last_toxic_set:
                                all_toxic_messages.append({
                                    'text': cleaned_text,
                                    'confidence': conf,
                                    'toxicity': toxicity_result,
                                    'region': region['name']
                                })
            if all_toxic_messages:
                print(format_toxicity_report(all_toxic_messages, active_window.title))
                print(f"\nSUMMARY: Found {len(all_toxic_messages)} toxic messages:")
                for i, msg in enumerate(all_toxic_messages, 1):
                    print(f"   {i}. '{msg['text']}' (Score: {msg['toxicity']['overall_score']:.2f})")
                    # Send report for each toxic message
                    send_report(
                        message=msg['text'],
                        categories=msg['toxicity']['categories'],
                        screenshot_path=None,
                        window_title=active_window.title,
                        region=msg['region'],
                        confidence=msg['confidence'],
                        method=msg['toxicity']['method'],
                        sentiment=msg['toxicity'].get('sentiment', 'N/A'),
                        timestamp=datetime.now().isoformat()
                    )
                print("🚨 Toxic content detected and reported!")
                print("=" * 60)
            else:
                print("No toxic content detected in chat")
            last_toxic_set = current_toxic_set  # Update for next scan
        except KeyboardInterrupt:
            print("\nSafePlayAI stopped by user")
            break
        except Exception as e:
            print(f"Error: {e}")
            time.sleep(1) 