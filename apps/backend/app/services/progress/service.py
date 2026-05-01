from datetime import datetime

from sqlalchemy.orm import Session

from app.models.book import Book
from app.models.reading_progress import ReadingProgress
from app.schemas.reader import ReadingProgressRead, ReadingProgressUpdate


def get_or_create_progress(db: Session, book: Book) -> ReadingProgress:
    progress = book.reading_progress
    if progress:
        return progress

    progress = ReadingProgress(book_id=book.id, current_locator=None, completion_percent=0)
    db.add(progress)
    db.commit()
    db.refresh(progress)
    return progress


def update_progress(db: Session, book: Book, payload: ReadingProgressUpdate) -> ReadingProgress:
    progress = get_or_create_progress(db, book)
    progress.current_locator = payload.current_locator
    progress.completion_percent = max(0, min(payload.completion_percent, 100))
    progress.last_opened_at = datetime.utcnow()
    db.add(progress)
    db.commit()
    db.refresh(progress)
    return progress


def to_progress_read(progress: ReadingProgress) -> ReadingProgressRead:
    return ReadingProgressRead.model_validate(progress)
