from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload, with_loader_criteria

from app.models.book import Book
from app.models.chapter import Chapter
from app.models.text_segment import TextSegment
from app.schemas.reader import ChapterContentRead, ChapterRead, ParagraphRead, ReaderContentRead
from app.services.epub.epub_parser import extract_epub_book
from app.services.pdf.pdf_extractor import extract_pdf_book
from app.services.reading.segmentation import build_paragraph
from app.services.reading.types import ExtractedBook, ExtractedChapter, ExtractedParagraph
from app.services.storage import storage_path_to_url


def get_reading_book(db: Session, book_id: str) -> Book | None:
    """Load book for reader flows. Only paragraph segments are eager-loaded — sentence rows
    duplicate every string and can push RAM into 10GB+ on large PDFs; segments API loads
    full rows in its own query when needed."""
    statement = (
        select(Book)
        .options(
            joinedload(Book.audio_assets),
            joinedload(Book.chapters).joinedload(Chapter.text_segments),
            joinedload(Book.reading_progress),
            with_loader_criteria(
                TextSegment,
                lambda cls: cls.segment_type == "paragraph",
                include_aliases=True,
            ),
        )
        .where(Book.id == book_id)
    )
    return db.scalars(statement).unique().one_or_none()


def resolve_text_source(book: Book) -> tuple[str, str]:
    if book.preferred_text_source == "epub" and book.epub_path:
        return "epub", book.epub_path
    if book.preferred_text_source == "pdf" and book.pdf_path:
        return "pdf", book.pdf_path
    if book.epub_path:
        return "epub", book.epub_path
    if book.pdf_path:
        return "pdf", book.pdf_path
    raise ValueError("Book has no readable text source.")


def _extract_source_book(source_type: str, file_path: str) -> ExtractedBook:
    if source_type == "epub":
        return extract_epub_book(file_path)
    return extract_pdf_book(file_path)


def ensure_book_chapters(db: Session, book: Book) -> ExtractedBook:
    source_type, file_path = resolve_text_source(book)

    # SumatraPDF-style: use cached chapters from DB—never re-parse PDF on repeat opens
    refreshed_book = get_reading_book(db, book.id)
    existing = db.scalars(select(Chapter).where(Chapter.book_id == book.id).limit(1)).first()
    if existing and refreshed_book and refreshed_book.chapters:
        # Reader JSON only needs paragraph text/locators — do not split_sentences here
        # (would duplicate every string in RAM while sentences already live in the DB).
        return ExtractedBook(
            title=book.title,
            chapters=[
                ExtractedChapter(
                    title=ch.title,
                    order_index=ch.order_index,
                    start_locator=ch.start_locator,
                    end_locator=ch.end_locator,
                    paragraphs=[
                        ExtractedParagraph(
                            text=seg.content,
                            start_locator=seg.start_locator,
                            end_locator=seg.end_locator,
                            sentences=[],
                        )
                        for seg in sorted(ch.text_segments, key=lambda s: s.order_index)
                        if seg.segment_type == "paragraph"
                    ],
                )
                for ch in sorted(refreshed_book.chapters, key=lambda c: c.order_index)
            ],
        )

    extracted_book = _extract_source_book(source_type, file_path)

    db.execute(delete(TextSegment).where(TextSegment.book_id == book.id))
    db.execute(delete(Chapter).where(Chapter.book_id == book.id))
    for chapter in extracted_book.chapters:
        db.add(
            Chapter(
                book_id=book.id,
                title=chapter.title,
                order_index=chapter.order_index,
                start_locator=chapter.start_locator,
                end_locator=chapter.end_locator,
            )
        )

    db.commit()
    refreshed_book = get_reading_book(db, book.id)
    if not refreshed_book:
        return extracted_book

    chapter_id_map = {chapter.order_index: chapter.id for chapter in refreshed_book.chapters}
    for chapter in extracted_book.chapters:
        chapter_id = chapter_id_map.get(chapter.order_index)
        if not chapter_id:
            continue

        segment_order_index = 0
        for paragraph in chapter.paragraphs:
            db.add(
                TextSegment(
                    book_id=book.id,
                    chapter_id=chapter_id,
                    segment_type="paragraph",
                    content=paragraph.text,
                    order_index=segment_order_index,
                    start_locator=paragraph.start_locator,
                    end_locator=paragraph.end_locator,
                )
            )
            segment_order_index += 1

            for sentence in paragraph.sentences:
                db.add(
                    TextSegment(
                        book_id=book.id,
                        chapter_id=chapter_id,
                        segment_type="sentence",
                        content=sentence.text,
                        order_index=segment_order_index,
                        start_locator=sentence.start_locator,
                        end_locator=sentence.end_locator,
                    )
                )
                segment_order_index += 1

    db.commit()
    refreshed_book = get_reading_book(db, book.id)
    if refreshed_book:
        book.chapters = refreshed_book.chapters
    return extracted_book


def get_book_chapters(db: Session, book: Book) -> list[ChapterRead]:
    ensure_book_chapters(db, book)
    refreshed_book = get_reading_book(db, book.id)
    if not refreshed_book:
        return []
    return [ChapterRead.model_validate(chapter) for chapter in refreshed_book.chapters]


def _reader_content_read(
    book: Book,
    source_type: str,
    file_path: str,
    extracted_book: ExtractedBook,
    *,
    chapters_pending: bool = False,
) -> ReaderContentRead:
    return ReaderContentRead(
        book_id=book.id,
        title=book.title,
        source_type=source_type,
        file_url=storage_path_to_url(file_path),
        chapters=[
            ChapterContentRead(
                id=f"{book.id}:{chapter.order_index}",
                title=chapter.title,
                order_index=chapter.order_index,
                start_locator=chapter.start_locator,
                end_locator=chapter.end_locator,
                paragraphs=[
                    ParagraphRead(
                        text=paragraph.text,
                        start_locator=paragraph.start_locator,
                        end_locator=paragraph.end_locator,
                    )
                    for paragraph in chapter.paragraphs
                ],
            )
            for chapter in extracted_book.chapters
        ],
        chapters_pending=chapters_pending,
    )


def get_book_content_shell(db: Session, book: Book) -> ReaderContentRead:
    """Fast open: PDF file URL + placeholder chapter; no extraction. EPUB still extracts if uncached."""
    source_type, file_path = resolve_text_source(book)
    existing = db.scalars(select(Chapter).where(Chapter.book_id == book.id).limit(1)).first()
    if existing:
        extracted_book = ensure_book_chapters(db, book)
        return _reader_content_read(book, source_type, file_path, extracted_book, chapters_pending=False)
    if source_type == "pdf":
        placeholder = ExtractedBook(
            title=book.title,
            chapters=[
                ExtractedChapter(
                    title="Document",
                    order_index=0,
                    start_locator="page:1",
                    end_locator="page:1",
                    paragraphs=[],
                )
            ],
        )
        return _reader_content_read(book, source_type, file_path, placeholder, chapters_pending=True)
    # EPUB without cached chapters: return file URL immediately; full index via /content (same as PDF shell)
    epub_placeholder = ExtractedBook(
        title=book.title,
        chapters=[
            ExtractedChapter(
                title="Document",
                order_index=0,
                start_locator="",
                end_locator="",
                paragraphs=[],
            )
        ],
    )
    return _reader_content_read(book, source_type, file_path, epub_placeholder, chapters_pending=True)


def get_book_content(db: Session, book: Book) -> ReaderContentRead:
    source_type, file_path = resolve_text_source(book)
    extracted_book = ensure_book_chapters(db, book)
    return _reader_content_read(book, source_type, file_path, extracted_book, chapters_pending=False)
