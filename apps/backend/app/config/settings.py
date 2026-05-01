"""
Application configuration.
"""
from pathlib import Path
import os


ROOT_DIR = Path(__file__).resolve().parents[4]
STORAGE_PATH = Path(os.getenv("STORAGE_PATH", ROOT_DIR / "storage")).resolve()
DATABASE_PATH = STORAGE_PATH / "booksync.db"
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DATABASE_PATH.as_posix()}")

BOOKS_STORAGE_PATH = STORAGE_PATH / "books"
AUDIO_STORAGE_PATH = STORAGE_PATH / "audio"
COVERS_STORAGE_PATH = STORAGE_PATH / "covers"
CACHE_STORAGE_PATH = STORAGE_PATH / "cache"
SYNC_MAPS_STORAGE_PATH = STORAGE_PATH / "sync_maps"

ALLOWED_TEXT_EXTENSIONS = {".pdf", ".epub"}
ALLOWED_AUDIO_EXTENSIONS = {".mp3", ".m4a", ".wav", ".aac"}
ALLOWED_IMPORT_EXTENSIONS = ALLOWED_TEXT_EXTENSIONS | ALLOWED_AUDIO_EXTENSIONS
