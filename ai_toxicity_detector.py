import torch
from transformers import pipeline
from transformers import AutoTokenizer, AutoModelForSequenceClassification
import numpy as np
from typing import Dict, List, Tuple

class AIToxicityDetector:
    """
    Advanced AI-powered toxicity detection using Hugging Face transformers
    with dynamic categorization and implied toxicity detection
    """
    def __init__(self, use_local_model=False):
        self.use_local_model = use_local_model
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self._load_models()
        
    def _load_models(self):
        try:
            # Use more basic, widely available models
            self.toxicity_classifier = pipeline(
                "text-classification",
                model="distilbert-base-uncased",  # More basic model
                device=0 if self.device == "cuda" else -1
            )
            self.multi_label_classifier = pipeline(
                "text-classification",
                model="distilbert-base-uncased",  # More basic model
                device=0 if self.device == "cuda" else -1
            )
            self.sentiment_analyzer = pipeline(
                "sentiment-analysis",
                model="distilbert-base-uncased-finetuned-sst-2-english",  # More basic model
                device=0 if self.device == "cuda" else -1
            )
            print("✅ AI models loaded successfully")
        except Exception as e:
            print(f"Error loading AI models: {e}")
            print("⚠️ Falling back to pattern-based detection only")
            self._load_fallback_detector()
            
    def _load_fallback_detector(self):
        self.toxicity_classifier = None
        self.multi_label_classifier = None
        self.sentiment_analyzer = None
        
    def detect_toxicity_ai(self, text: str) -> Dict:
        if not self.toxicity_classifier:
            return self._fallback_detection(text)
        try:
            toxicity_result = self.toxicity_classifier(text, truncation=True, max_length=512)
            hate_result = self.multi_label_classifier(text, truncation=True, max_length=512)
            sentiment_result = self.sentiment_analyzer(text, truncation=True, max_length=512)
            toxicity_score = self._parse_toxicity_score(toxicity_result)
            hate_score = self._parse_hate_score(hate_result)
            sentiment = sentiment_result[0]['label'] if sentiment_result else 'neutral'
            toxicity_categories = self._analyze_toxicity_dynamically(text, toxicity_score, hate_score, sentiment)
            
            # Hybrid AI + Pattern override for predatory/privacy-invading language
            predatory_patterns = [
                r'phone number', r'where do you live', r'what\'?s? your address', r'how old are you',
                r'what\'?s? your age', r'are you alone', r'are your parents home', r'can i meet you',
                r'can we meet', r'give me your number', r'send (me )?your (number|address|location)',
                r'where are you from', r'what city do you live', r'which school do you go', r'what school',
                r'can i call you', r'can we video chat', r'can we facetime', r'can we talk in private'
            ]
            import re
            predatory_flag = False
            for pattern in predatory_patterns:
                if re.search(pattern, text.lower()):
                    predatory_flag = True
                    break
            if predatory_flag:
                toxicity_score = max(toxicity_score, 0.85)
                toxicity_categories['predatory'] = 1.0
                return {
                    'is_toxic': True,
                    'overall_score': toxicity_score,
                    'categories': toxicity_categories,
                    'method': 'ai+pattern',
                    'sentiment': sentiment,
                    'confidence': 0.95,
                    'implied_toxicity': self._detect_implied_toxicity(text, toxicity_score, sentiment)
                }
            return {
                'is_toxic': toxicity_score > 0.4,
                'overall_score': toxicity_score,
                'categories': toxicity_categories,
                'method': 'ai',
                'sentiment': sentiment,
                'confidence': max([r.get('score', 0) for r in toxicity_result]),
                'implied_toxicity': self._detect_implied_toxicity(text, toxicity_score, sentiment)
            }
        except Exception as e:
            print(f"AI detection failed: {e}")
            return self._fallback_detection(text)
            
    def _parse_toxicity_score(self, result) -> float:
        try:
            toxic_labels = ['toxic', 'severe_toxic', 'obscene', 'threat', 'insult', 'identity_hate']
            max_score = 0.0
            for item in result:
                if item['label'] in toxic_labels:
                    max_score = max(max_score, item['score'])
            return max_score
        except:
            return 0.0
            
    def _parse_hate_score(self, result) -> float:
        try:
            for item in result:
                if 'hate' in item['label'].lower():
                    return item['score']
            return 0.0
        except:
            return 0.0
            
    def _analyze_toxicity_dynamically(self, text: str, toxicity_score: float, hate_score: float, sentiment: str) -> Dict:
        categories = {}
        text_lower = text.lower()
        context_indicators = {
            'personal_attack': ['you', 'your', 'yourself', 'youre', "you're"],
            'threatening': ['kill', 'die', 'hurt', 'harm', 'attack', 'fight'],
            'discriminatory': ['race', 'color', 'religion', 'gender', 'sexual', 'orientation'],
            'manipulative': ['should', 'must', 'need to', 'have to', 'supposed to'],
            'inappropriate_questions': ['age', 'old', 'young', 'meet', 'location', 'phone', 'number'],
            'sexual_content': ['sexy', 'hot', 'beautiful', 'cute', 'baby', 'honey', 'sweetie'],
            'gaming_toxicity': ['noob', 'trash', 'garbage', 'uninstall', 'delete', 'quit', 'camper'],
            'bullying': ['stupid', 'idiot', 'dumb', 'worthless', 'useless', 'pathetic'],
            'exclusionary': ['we', 'us', 'our', 'team', 'group', 'clan', 'guild'],
            'demanding': ['now', 'immediately', 'right now', 'hurry', 'fast', 'quick']
        }
        for category, indicators in context_indicators.items():
            score = 0.0
            for indicator in indicators:
                if indicator in text_lower:
                    score += 0.3
            if category == 'personal_attack' and any(word in text_lower for word in ['you', 'your']):
                negative_words = ['suck', 'bad', 'terrible', 'awful', 'horrible', 'stupid', 'idiot']
                if any(neg in text_lower for neg in negative_words):
                    score += 0.4
            elif category == 'manipulative' and sentiment == 'negative':
                manipulative_words = ['should', 'must', 'need', 'have to']
                if any(word in text_lower for word in manipulative_words):
                    score += 0.3
            elif category == 'inappropriate_questions' and '?' in text:
                personal_words = ['age', 'old', 'young', 'meet', 'location', 'phone', 'number']
                if any(word in text_lower for word in personal_words):
                    score += 0.5
            if score > 0.2:
                categories[category] = min(score, 1.0)
        if hate_score > 0.3:
            categories['hate_speech'] = hate_score
        if toxicity_score > 0.5:
            categories['general_toxicity'] = toxicity_score
        return categories
        
    def _detect_implied_toxicity(self, text: str, toxicity_score: float, sentiment: str) -> Dict:
        implied_indicators = {
            'backhanded_compliment': 0.0,
            'passive_aggressive': 0.0,
            'gaslighting': 0.0,
            'emotional_manipulation': 0.0,
            'social_exclusion': 0.0
        }
        text_lower = text.lower()
        if sentiment == 'negative' and any(word in text_lower for word in ['but', 'however', 'though', 'although']):
            implied_indicators['backhanded_compliment'] = 0.4
        passive_aggressive = [
            'whatever', 'fine', 'okay', 'sure', 'if you say so',
            'i guess', 'maybe', 'probably', 'whatever you want'
        ]
        if any(phrase in text_lower for phrase in passive_aggressive):
            implied_indicators['passive_aggressive'] = 0.5
        gaslighting = [
            'youre imagining', "you're imagining", 'thats not what happened',
            'youre overreacting', "you're overreacting", 'youre being dramatic'
        ]
        if any(phrase in text_lower for phrase in gaslighting):
            implied_indicators['gaslighting'] = 0.7
        manipulation = [
            'if you really cared', 'if you loved me', 'you dont understand',
            'nobody else would', 'everyone else thinks'
        ]
        if any(phrase in text_lower for phrase in manipulation):
            implied_indicators['emotional_manipulation'] = 0.6
        exclusion = [
            'we dont want you', 'youre not welcome', 'go away',
            'nobody likes you', 'everyone hates you'
        ]
        if any(phrase in text_lower for phrase in exclusion):
            implied_indicators['social_exclusion'] = 0.8
        return {k: v for k, v in implied_indicators.items() if v > 0}
        
    def _fallback_detection(self, text: str) -> Dict:
        import re
        toxicity_score = 0.0
        categories = {}
        implied_toxicity = {}
        text_lower = text.lower()
        predatory_words = ['age', 'old', 'young', 'meet', 'location', 'phone', 'number', 'address', 'alone', 'parents']
        if any(word in text_lower for word in predatory_words):
            categories['inappropriate_questions'] = 0.7
            toxicity_score = max(toxicity_score, 0.7)
        sexual_words = ['sexy', 'hot', 'beautiful', 'cute', 'baby', 'honey', 'sweetie', 'daddy', 'mommy']
        if any(word in text_lower for word in sexual_words):
            categories['sexual_content'] = 0.6
            toxicity_score = max(toxicity_score, 0.6)
        threat_words = ['kill', 'die', 'hurt', 'harm', 'attack', 'fight', 'suicide']
        if any(word in text_lower for word in threat_words):
            categories['threatening'] = 0.8
            toxicity_score = max(toxicity_score, 0.8)
        vulgar_words = ['fuck', 'shit', 'bitch', 'asshole', 'dickhead', 'pussy', 'cock', 'cunt']
        if any(word in text_lower for word in vulgar_words):
            categories['vulgar_language'] = 0.6
            toxicity_score = max(toxicity_score, 0.6)
        gaming_toxic = ['noob', 'trash', 'garbage', 'uninstall', 'delete', 'quit', 'camper', 'cheater', 'hacker', 'ez', 'easy']
        if any(word in text_lower for word in gaming_toxic):
            categories['gaming_toxicity'] = 0.5
            toxicity_score = max(toxicity_score, 0.5)
        bullying_words = ['stupid', 'idiot', 'dumb', 'worthless', 'useless', 'pathetic', 'loser']
        if any(word in text_lower for word in bullying_words):
            categories['bullying'] = 0.6
            toxicity_score = max(toxicity_score, 0.6)
        passive_aggressive = ['whatever', 'fine', 'okay', 'sure', 'if you say so', 'i guess', 'maybe']
        if any(phrase in text_lower for phrase in passive_aggressive):
            implied_toxicity['passive_aggressive'] = 0.5
            toxicity_score = max(toxicity_score, 0.5)
        exclusion = ['nobody wants you', 'youre not welcome', 'go away', 'nobody likes you', 'everyone hates you']
        if any(phrase in text_lower for phrase in exclusion):
            categories['social_exclusion'] = 0.7
            implied_toxicity['social_exclusion'] = 0.7
            toxicity_score = max(toxicity_score, 0.7)
        manipulation = ['if you really cared', 'if you loved me', 'you dont understand', 'nobody else would']
        if any(phrase in text_lower for phrase in manipulation):
            implied_toxicity['emotional_manipulation'] = 0.6
            toxicity_score = max(toxicity_score, 0.6)
        return {
            'is_toxic': toxicity_score > 0.3,
            'overall_score': toxicity_score,
            'categories': categories,
            'method': 'fallback',
            'sentiment': 'negative' if toxicity_score > 0.5 else 'neutral',
            'confidence': 0.7 if toxicity_score > 0.5 else 0.5,
            'implied_toxicity': implied_toxicity
        } 