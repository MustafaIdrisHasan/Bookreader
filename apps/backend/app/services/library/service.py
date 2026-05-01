import logging
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.book import Book
from app.schemas.book import AudioAssetRead, BookListItem, BookRead
from app.schemas.reader import ChapterRead, ReadingProgressRead
from app.services.storage import storage_path_to_url

logger = logging.getLogger(__name__)


def _reader_file_url(book: Book) -> str | None:
    file_path: str | None = None
    if book.preferred_text_source == "epub" and book.epub_path:
        file_path = book.epub_path
    elif book.preferred_text_source == "pdf" and book.pdf_path:
        file_path = book.pdf_path
    elif book.epub_path:
        file_path = book.epub_path
    elif book.pdf_path:
        file_path = book.pdf_path
    if not file_path:
        return None
    return storage_path_to_url(file_path)


def book_status(book: Book) -> str:
    has_text = bool(book.pdf_path or book.epub_path)
    has_audio = bool(book.audio_assets)

    if has_text and has_audio:
        return "Ready for Next Phase"
    if has_audio:
        return "Audio Attached"
    return "Text Only"


def update_book_preferences(book: Book) -> None:
    if book.epub_path:
        book.preferred_text_source = "epub"
    elif book.pdf_path:
        book.preferred_text_source = "pdf"
    else:
        book.preferred_text_source = None

    book.preferred_display_mode = "text" if book.preferred_text_source else "audio"


def list_books(db: Session, search: str | None = None) -> list[Book]:
    statement = (
        select(Book)
        .options(joinedload(Book.audio_assets), joinedload(Book.chapters), joinedload(Book.reading_progress))
        .order_by(Book.updated_at.desc())
    )
    if search:
        statement = statement.where(Book.title.ilike(f"%{search.strip()}%"))
    return list(db.scalars(statement).unique().all())


def get_book(db: Session, book_id: str) -> Book | None:
    statement = (
        select(Book)
        .options(joinedload(Book.audio_assets), joinedload(Book.chapters), joinedload(Book.reading_progress))
        .where(Book.id == book_id)
    )
    return db.scalars(statement).unique().one_or_none()


def delete_book(db: Session, book_id: str) -> Book | None:
    book = get_book(db, book_id)
    if not book:
        return None

    # Collect paths before the DB row is gone
    paths_to_delete = [p for p in [book.pdf_path, book.epub_path, book.cover_image_path] if p]
    audio_paths_to_delete = [a.audio_path for a in book.audio_assets if a.audio_path]

    # Commit first — only touch the filesystem after a successful DB delete
    db.delete(book)
    db.commit()

    for path in paths_to_delete:
        try:
            Path(path).unlink(missing_ok=True)
        except Exception as exc:
            logger.warning("Could not delete book file %s: %s", path, exc)

    for path in audio_paths_to_delete:
        try:
            Path(path).unlink(missing_ok=True)
        except Exception as exc:
            logger.warning("Could not delete audio file %s: %s", path, exc)

    return book


def to_book_list_item(book: Book) -> BookListItem:
    return BookListItem(
        id=book.id,
        title=book.title,
        author=book.author,
        cover_image_path=book.cover_image_path,
        pdf_path=book.pdf_path,
        epub_path=book.epub_path,
        preferred_text_source=book.preferred_text_source,
        preferred_display_mode=book.preferred_display_mode,
        created_at=book.created_at,
        updated_at=book.updated_at,
        audio_asset_count=len(book.audio_assets),
        status=book_status(book),
    )


def to_book_read(book: Book) -> BookRead:
    return BookRead(
        id=book.id,
        title=book.title,
        author=book.author,
        cover_image_path=book.cover_image_path,
        pdf_path=book.pdf_path,
        epub_path=book.epub_path,
        reader_file_url=_reader_file_url(book),
        preferred_text_source=book.preferred_text_source,
        preferred_display_mode=book.preferred_display_mode,
        created_at=book.created_at,
        updated_at=book.updated_at,
        audio_assets=[AudioAssetRead.model_validate(asset) for asset in book.audio_assets],
        chapters=[ChapterRead.model_validate(chapter) for chapter in book.chapters],
        reading_progress=ReadingProgressRead.model_validate(book.reading_progress) if book.reading_progress else None,
        status=book_status(book),
    )
