from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

# In-memory storage for reports (replace with DB later)
reports = []

# Import the AI toxicity detector
from ai_toxicity_detector import AIToxicityDetector
ai_detector = AIToxicityDetector()

@app.route('/report', methods=['POST'])
def receive_report():
    data = request.get_json()
    if not data:
        return jsonify({'success': False, 'error': 'No JSON received'}), 400
    reports.append(data)
    return jsonify({'success': True}), 200

@app.route('/reports', methods=['GET'])
def get_reports():
    return jsonify({'reports': reports}), 200

@app.route('/analyze', methods=['POST'])
def analyze_text():
    data = request.get_json()
    if not data or 'text' not in data:
        return jsonify({'success': False, 'error': 'No text provided'}), 400
    text = data['text']
    result = ai_detector.detect_toxicity_ai(text)
    return jsonify({'success': True, 'result': result}), 200

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
