import re
from typing import Dict, List, Tuple

class ToxicityDetector:
    """
    Rule-based toxicity detection for fallback or lightweight use.
    """
    def __init__(self):
        self._init_patterns()
    def _init_patterns(self):
        self.predatory_patterns = [
            r'\b(age|how old|what age|young|old)\b',
            r'\b(meet|meeting|location|where do you live)\b',
            r'\b(personal info|phone|number|address)\b',
            r'\b(alone|by yourself|parents|family)\b',
            r'\b(school|grade|student|teacher)\b',
            r'\b(pic|picture|photo|selfie)\b',
            r'\b(social media|instagram|snapchat|facebook)\b'
        ]
        self.racial_patterns = [
            r'\b(n[-\w]*r|f[-\w]*g|k[-\w]*k|s[-\w]*p|w[-\w]*p|g[-\w]*k)\b',
            r'\b(racist|discrimination|hate speech)\b',
            r'\b(go back to|foreigner|immigrant)\b',
            r'\b(terrorist|jihad|islamic|muslim)\b',
            r'\b(chinese virus|kung flu|china virus)\b'
        ]
        self.sexual_patterns = [
            r'\b(sexy|hot|beautiful|attractive|cute)\b',
            r'\b(boobs|tits|ass|pussy|dick|cock)\b',
            r'\b(sexual|sex|nude|naked|porn)\b',
            r'\b(kiss|touch|feel|body)\b',
            r'\b(rape|molest|pedo|pedophile)\b',
            r'\b(strip|naked|underwear)\b'
        ]
        self.vulgar_patterns = [
            r'\b(fuck|shit|bitch|asshole|dickhead|motherfucker)\b',
            r'\b(kill yourself|die|suicide)\b',
            r'\b(stupid|idiot|moron|retard)\b',
            r'\b(hate you|fuck you|screw you)\b',
            r'\b(trash|garbage|worthless)\b'
        ]
        self.gaming_patterns = [
            r'\b(noob|newbie|trash|garbage)\b',
            r'\b(uninstall|delete game|quit)\b',
            r'\b(camper|camping|cheater|hacker)\b',
            r'\b(ez|easy|too easy|get good)\b',
            r'\b(reported|reporting|ban|banned)\b'
        ]
    def detect_toxicity_rule_based(self, text: str) -> Dict:
        toxicity_score = 0.0
        toxicity_types = {
            'predatory': 0.0,
            'racial': 0.0,
            'sexual': 0.0,
            'vulgar': 0.0,
            'gaming': 0.0
        }
        text_lower = text.lower()
        for pattern in self.predatory_patterns:
            matches = re.findall(pattern, text_lower)
            if matches:
                toxicity_types['predatory'] += len(matches) * 0.3
                toxicity_score += len(matches) * 0.3
        for pattern in self.racial_patterns:
            matches = re.findall(pattern, text_lower)
            if matches:
                toxicity_types['racial'] += len(matches) * 0.5
                toxicity_score += len(matches) * 0.5
        for pattern in self.sexual_patterns:
            matches = re.findall(pattern, text_lower)
            if matches:
                toxicity_types['sexual'] += len(matches) * 0.4
                toxicity_score += len(matches) * 0.4
        for pattern in self.vulgar_patterns:
            matches = re.findall(pattern, text_lower)
            if matches:
                toxicity_types['vulgar'] += len(matches) * 0.3
                toxicity_score += len(matches) * 0.3
        for pattern in self.gaming_patterns:
            matches = re.findall(pattern, text_lower)
            if matches:
                toxicity_types['gaming'] += len(matches) * 0.2
                toxicity_score += len(matches) * 0.2
        toxicity_score = min(toxicity_score, 1.0)
        for key in toxicity_types:
            toxicity_types[key] = min(toxicity_types[key], 1.0)
        return {
            'is_toxic': toxicity_score > 0.3,
            'overall_score': toxicity_score,
            'types': toxicity_types,
            'method': 'rule_based'
        }
    def analyze_text_batch(self, text_list: List[Tuple[str, float]]) -> List[Dict]:
        toxic_messages = []
        for text, confidence in text_list:
            if confidence > 0.5 and len(text.strip()) > 2:
                toxicity_result = self.detect_toxicity_rule_based(text)
                if toxicity_result['is_toxic']:
                    toxic_messages.append({
                        'text': text,
                        'confidence': confidence,
                        'toxicity': toxicity_result
                    })
        return toxic_messages 