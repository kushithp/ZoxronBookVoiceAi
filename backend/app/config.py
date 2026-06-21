import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent

# App Settings
APP_NAME = "BookVoice AI"
DEBUG = os.getenv("DEBUG", "True").lower() == "true"

# Database & Auth Mode
# Mode: "local" (SQLite + local JWT) or "firebase" (Firestore + Firebase Auth)
DB_MODE = os.getenv("DB_MODE", "local").lower()

# Local Database Settings
SQLITE_URL = os.getenv("SQLITE_URL", f"sqlite:///{BASE_DIR}/bookvoice.db")

# JWT Settings (for local auth mode)
JWT_SECRET = os.getenv("JWT_SECRET", "super-secret-bookvoice-key-change-this-in-production")
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days

# Firebase Settings (for firebase auth & database mode)
FIREBASE_CRED_PATH = os.getenv("FIREBASE_CRED_PATH", "")

# AI & TTS Settings
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3")
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "nomic-embed-text")

# Storage Directories
UPLOAD_DIR = BASE_DIR / "uploads"
AUDIO_CACHE_DIR = BASE_DIR / "audio_cache"
BIN_DIR = BASE_DIR / "bin"
PIPER_DIR = BIN_DIR / "piper"

# Create required directories if they don't exist
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
AUDIO_CACHE_DIR.mkdir(parents=True, exist_ok=True)
PIPER_DIR.mkdir(parents=True, exist_ok=True)
