import requests

data = {
    "child_id": "test_child_001",
    "message": "This is a test toxic message",
    "categories": {"vulgar": 1.0},
    "window_title": "Test Game",
    "region": "bottom_chat",
    "confidence": 0.95,
    "method": "ai",
    "sentiment": "negative",
    "timestamp": "2024-06-01T12:00:00",
    "screenshot_path": "/path/to/screenshot.png"
}

response = requests.post("http://127.0.0.1:5000/report", json=data)
print("Status code:", response.status_code)
print("Response:", response.json())
