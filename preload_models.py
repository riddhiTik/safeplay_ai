#!/usr/bin/env python3
"""
Preload AI Models for SafePlayAI OCR
This script downloads and caches the AI models before building the executable
"""

from transformers import pipeline, AutoTokenizer, AutoModelForSequenceClassification
import os

def preload_models():
    """Preload all AI models used in the application"""
    print("🔄 Preloading AI models...")
    
    try:
        # Create models directory if it doesn't exist
        os.makedirs("models", exist_ok=True)
        
        print("📥 Downloading toxicity classifier...")
        toxicity_pipeline = pipeline(
            "text-classification",
            model="unitary/toxic-bert",
            cache_dir="./models"
        )
        
        print("📥 Downloading multi-label classifier...")
        multi_label_pipeline = pipeline(
            "text-classification", 
            model="unitary/toxic-bert",
            cache_dir="./models"
        )
        
        print("📥 Downloading sentiment analyzer...")
        sentiment_pipeline = pipeline(
            "sentiment-analysis",
            model="cardiffnlp/twitter-roberta-base-sentiment-latest",
            cache_dir="./models"
        )
        
        print("✅ All AI models preloaded successfully!")
        print("📁 Models cached in: ./models")
        
    except Exception as e:
        print(f"❌ Error preloading models: {e}")
        print("⚠️ The executable will use fallback detection")

if __name__ == "__main__":
    preload_models() 