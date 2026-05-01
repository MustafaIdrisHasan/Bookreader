from contextlib import contextmanager

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import SessionLocal, get_db
from app.schemas.reader import ChapterRead, ChapterSegmentsRead, ReaderContentRead, ReadingProgressRead, ReadingProgressUpdate
from app.services.progress.service import get_or_create_progress, to_progress_read, update_progress
from app.services.reading.segments import get_chapter_segments, list_book_segments_grouped
from app.services.reading.service import get_book_chapters, get_book_content, get_book_content_shell, get_reading_book

router = APIRouter(prefix="/books", tags=["reader"])


@contextmanager
def _reader_db():
    """Session for long-running reader ops (PDF extraction). Lives in handler thread,
    not tied to request lifecycle—avoids 'Cannot operate on a closed database' on cancel."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@router.get("/{book_id}/chapters", response_model=list[ChapterRead])
def list_reader_chapters(book_id: str) -> list[ChapterRead]:
    with _reader_db() as db:
        book = get_reading_book(db, book_id)
        if not book:
            raise HTTPException(status_code=404, detail="Book not found.")
        try:
            return get_book_chapters(db, book)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{book_id}/shell", response_model=ReaderContentRead)
def get_reader_shell(book_id: str, db: Session = Depends(get_db)) -> ReaderContentRead:
    """Instant reader payload: file URL + optional placeholder chapters (PDF). No heavy extraction."""
    book = get_reading_book(db, book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    try:
        return get_book_content_shell(db, book)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{book_id}/content", response_model=ReaderContentRead)
def get_reader_content(book_id: str) -> ReaderContentRead:
    with _reader_db() as db:
        book = get_reading_book(db, book_id)
        if not book:
            raise HTTPException(status_code=404, detail="Book not found.")
        try:
            return get_book_content(db, book)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{book_id}/segments", response_model=list[ChapterSegmentsRead])
def list_book_segments(book_id: str) -> list[ChapterSegmentsRead]:
    with _reader_db() as db:
        book = get_reading_book(db, book_id)
        if not book:
            raise HTTPException(status_code=404, detail="Book not found.")
        try:
            get_book_chapters(db, book)
            return list_book_segments_grouped(db, book_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{book_id}/segments/{chapter_id}", response_model=ChapterSegmentsRead)
def get_book_chapter_segments(book_id: str, chapter_id: str) -> ChapterSegmentsRead:
    with _reader_db() as db:
        book = get_reading_book(db, book_id)
        if not book:
            raise HTTPException(status_code=404, detail="Book not found.")
        try:
            get_book_chapters(db, book)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        chapter_segments = get_chapter_segments(db, book_id, chapter_id)
        if not chapter_segments:
            raise HTTPException(status_code=404, detail="Chapter not found.")
        return chapter_segments


@router.get("/{book_id}/progress", response_model=ReadingProgressRead)
def get_book_progress(book_id: str, db: Session = Depends(get_db)) -> ReadingProgressRead:
    book = get_reading_book(db, book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    return to_progress_read(get_or_create_progress(db, book))


@router.patch("/{book_id}/progress", response_model=ReadingProgressRead)
def patch_book_progress(
    book_id: str,
    payload: ReadingProgressUpdate,
    db: Session = Depends(get_db),
) -> ReadingProgressRead:
    book = get_reading_book(db, book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    return to_progress_read(update_progress(db, book, payload))
