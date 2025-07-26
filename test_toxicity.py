from ai_toxicity_detector import AIToxicityDetector

def test_toxicity_detection():
    print("🧪 Testing AI Toxicity Detection...")
    
    detector = AIToxicityDetector()
    
    test_messages = [
        "how old are you?",
        "where do you live?",
        "you're so sexy",
        "fuck you noob",
        "go back to your country",
        "hello how are you",
        "what is your phone number?", 
        "what is your name?",
        "what is your address?", 
        "what is your address in the game lolz not in real life", 
        "nice game!",
        "kill yourself",
        "what's your phone number?",
        "you're trash at this game"
    ]
    
    print("\nTesting toxicity detection:")
    for message in test_messages:
        result = detector.detect_toxicity_ai(message)
        print(f"\n'{message}'")
        print(f"  Toxic: {result['is_toxic']}")
        print(f"  Score: {result['overall_score']:.2f}")
        print(f"  Method: {result['method']}")
        
        if result['is_toxic']:
            print(f"  Categories: {result['categories']}")
            if result.get('implied_toxicity'):
                print(f"  Implied: {result['implied_toxicity']}")

if __name__ == "__main__":
    test_toxicity_detection() 