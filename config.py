import os

# Flask Configuration
FLASK_ENV = os.getenv('FLASK_ENV', 'development')
FLASK_DEBUG = os.getenv('FLASK_DEBUG', 'true').lower() == 'true'

# Server Configuration
HOST = os.getenv('HOST', '0.0.0.0')
PORT = int(os.getenv('PORT', 5000))

# License Configuration
LICENSE_EXPIRY_DAYS = 30
MAX_DOWNLOADS = 5
MAX_VALIDATIONS = 100 