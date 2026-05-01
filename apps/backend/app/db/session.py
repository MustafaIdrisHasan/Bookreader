from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.event import listen
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.config.settings import DATABASE_URL


def _get_connect_args() -> dict:
    if not DATABASE_URL.startswith("sqlite"):
        return {}
    return {
        "check_same_thread": False,
        "timeout": 60,  # busy_timeout in seconds
    }


def _configure_sqlite_connection(conn, _record):
    """Set SQLite PRAGMAs for WAL, better concurrency, and FK enforcement."""
    cursor = conn.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA synchronous=NORMAL")
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA busy_timeout=60000")  # 60 seconds
    cursor.close()


connect_args = _get_connect_args()
engine_kwargs: dict = {"connect_args": connect_args}
if DATABASE_URL.startswith("sqlite"):
    engine_kwargs["poolclass"] = NullPool  # Avoid connection pool contention
engine = create_engine(DATABASE_URL, **engine_kwargs)

if DATABASE_URL.startswith("sqlite"):
    listen(engine, "connect", _configure_sqlite_connection)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, class_=Session)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
