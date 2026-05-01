"""Import service: single transaction per import, no nested commits, SQLite-safe."""
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from dataclasses import dataclass
import logging
from pathlib import Path
import re
import sqlite3
import gc
import threading
import time

from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import select

import shutil
import uuid

from app.config.settings import (
    ALLOWED_AUDIO_EXTENSIONS,
    ALLOWED_IMPORT_EXTENSIONS,
    AUDIO_STORAGE_PATH,
    BOOKS_STORAGE_PATH,
)
from app.db.session import SessionLocal
from app.models.audio_asset import AudioAsset
from app.models.book import Book
from app.schemas.imports import ImportFilePreview, ImportResponse, ImportResult, MatchSuggestion
from app.services.audio.metadata import read_audio_metadata
from app.services.importers.matching import (
    infer_title_from_filename,
    normalize_title,
    pick_best_book_match,
)
from app.services.library.service import to_book_read, update_book_preferences
from app.services.reading.service import ensure_book_chapters, get_reading_book
from app.services.storage import copy_upload_to_storage

logger = logging.getLogger(__name__)

PART_NUMBER_RE = re.compile(r"(?:part|chapter|disc|track)[ _-]?(\d+)", re.IGNORECASE)

# Serializes import write phase to avoid SQLite lock contention.
_import_lock = threading.Lock()


_TEXT_ATTACH = frozenset({".pdf", ".epub"})


_INDEX_TIMEOUT_SECONDS = 300  # 5 minutes per book


def _index_one_book(bid: str) -> None:
    db = SessionLocal()
    try:
        book = get_reading_book(db, bid)
        if book and (book.pdf_path or book.epub_path):
            ensure_book_chapters(db, book)
            logger.info("Background text index finished for book %s", bid)
    except Exception as e:
        logger.warning("Background text index failed for book %s: %s", bid, e)
    finally:
        db.close()
        gc.collect()


def _schedule_text_indexing(book_ids: list[str]) -> None:
    """Build chapter index in a daemon thread so import HTTP returns immediately (PDF/EPUB)."""
    if not book_ids:
        return
    ids = list(dict.fromkeys(book_ids))  # preserve order, dedupe

    def _run() -> None:
        with ThreadPoolExecutor(max_workers=1) as executor:
            for bid in ids:
                future = executor.submit(_index_one_book, bid)
                try:
                    future.result(timeout=_INDEX_TIMEOUT_SECONDS)
                except FuturesTimeoutError:
                    future.cancel()
                    logger.warning("Background text index timed out for book %s (limit %ds)", bid, _INDEX_TIMEOUT_SECONDS)
                except Exception as e:
                    logger.warning("Background text index error for book %s: %s", bid, e)

    threading.Thread(target=_run, name="booksync-text-index", daemon=True).start()


@dataclass
class PreparedImportFile:
    upload: UploadFile
    extension: str
    filename: str
    inferred_title: str
    kind: str


@dataclass
class _CopiedFile:
    """Pre-copied file metadata for DB persistence (avoids I/O inside write lock)."""
    saved_path: str
    extension: str
    filename: str
    duration_seconds: int | None
    audio_format: str | None
    kind: str


def _parse_part_number(filename: str) -> int | None:
    match = PART_NUMBER_RE.search(Path(filename).stem)
    return int(match.group(1)) if match else None


def _kind_for_extension(extension: str) -> str:
    return "audio" if extension in ALLOWED_AUDIO_EXTENSIONS else "text"


def _prepare_files(files: list[UploadFile]) -> list[PreparedImportFile]:
    prepared: list[PreparedImportFile] = []
    for upload in files:
        filename = Path(upload.filename or "").name
        extension = Path(filename).suffix.lower()
        if not filename or extension not in ALLOWED_IMPORT_EXTENSIONS:
            raise HTTPException(status_code=400, detail=f"Unsupported file: {upload.filename}")
        prepared.append(
            PreparedImportFile(
                upload=upload,
                extension=extension,
                filename=filename,
                inferred_title=infer_title_from_filename(filename),
                kind=_kind_for_extension(extension),
            )
        )
    if not prepared:
        raise HTTPException(status_code=400, detail="No files provided.")
    return prepared


def _group_files(prepared_files: list[PreparedImportFile]) -> list[list[PreparedImportFile]]:
    groups: dict[str, list[PreparedImportFile]] = {}
    for item in prepared_files:
        groups.setdefault(normalize_title(item.inferred_title), []).append(item)
    return list(groups.values())


def _previews(files: list[PreparedImportFile]) -> list[ImportFilePreview]:
    return [
        ImportFilePreview(
            filename=item.filename,
            extension=item.extension.lstrip("."),
            inferred_title=item.inferred_title,
            kind=item.kind,
        )
        for item in files
    ]


def _load_books_for_matching(db: Session) -> list[Book]:
    stmt = select(Book).options(joinedload(Book.audio_assets))
    return list(db.scalars(stmt).unique().all())


def _attach_files_to_book(db: Session, book: Book, files: list[PreparedImportFile]) -> Book:
    """Attach files to a book within the current session. No commit."""
    for item in files:
        destination_dir = AUDIO_STORAGE_PATH if item.kind == "audio" else BOOKS_STORAGE_PATH
        saved_path = copy_upload_to_storage(item.upload, destination_dir)
        if item.extension == ".pdf":
            book.pdf_path = saved_path
        elif item.extension == ".epub":
            book.epub_path = saved_path
        else:
            duration_seconds, audio_format = read_audio_metadata(saved_path)
            db.add(
                AudioAsset(
                    book_id=book.id,
                    audio_path=saved_path,
                    duration_seconds=duration_seconds,
                    format=audio_format,
                    filename=item.filename,
                    part_number=_parse_part_number(item.filename),
                )
            )
    update_book_preferences(book)
    db.add(book)
    db.flush()
    db.refresh(book)
    return db.get(Book, book.id)


def _attach_path_files_to_book(
    db: Session, book: Book, group: list["PreparedPathFile"]
) -> Book:
    """Attach path-based files to a book within the current session. No commit."""
    for item in group:
        dest_dir = AUDIO_STORAGE_PATH if item.kind == "audio" else BOOKS_STORAGE_PATH
        saved_path = _copy_path_to_storage(item.source_path, dest_dir)
        if item.extension == ".pdf":
            book.pdf_path = saved_path
        elif item.extension == ".epub":
            book.epub_path = saved_path
        else:
            duration_seconds, audio_format = read_audio_metadata(saved_path)
            db.add(
                AudioAsset(
                    book_id=book.id,
                    audio_path=saved_path,
                    duration_seconds=duration_seconds,
                    format=audio_format,
                    filename=item.filename,
                    part_number=_parse_part_number(item.filename),
                )
            )
    update_book_preferences(book)
    db.add(book)
    db.flush()
    db.refresh(book)
    return db.get(Book, book.id)


def _copy_path_to_storage(source_path: str, destination_dir: Path) -> str:
    destination_dir.mkdir(parents=True, exist_ok=True)
    source = Path(source_path)
    target_name = f"{uuid.uuid4().hex}{source.suffix.lower()}"
    target_path = destination_dir / target_name
    shutil.copy2(source, target_path)
    return str(target_path)


@dataclass
class PreparedPathFile:
    source_path: str
    extension: str
    filename: str
    inferred_title: str
    kind: str


def _copy_path_group_to_storage(group: list[PreparedPathFile]) -> list[_CopiedFile]:
    """Copy path-based files to storage. Runs outside DB lock."""
    out: list[_CopiedFile] = []
    for item in group:
        dest = AUDIO_STORAGE_PATH if item.kind == "audio" else BOOKS_STORAGE_PATH
        path = _copy_path_to_storage(item.source_path, dest)
        dur, fmt = None, None
        if item.extension not in (".pdf", ".epub"):
            dur, fmt = read_audio_metadata(path)
        out.append(_CopiedFile(path, item.extension, item.filename, dur, fmt, item.kind))
    return out


def _copy_group_to_storage(group: list[PreparedImportFile]) -> list[_CopiedFile]:
    """Copy uploads to storage and read metadata. Runs outside DB lock."""
    out: list[_CopiedFile] = []
    for item in group:
        dest = AUDIO_STORAGE_PATH if item.kind == "audio" else BOOKS_STORAGE_PATH
        path = copy_upload_to_storage(item.upload, dest)
        dur, fmt = None, None
        if item.extension not in (".pdf", ".epub"):
            dur, fmt = read_audio_metadata(path)
        out.append(_CopiedFile(path, item.extension, item.filename, dur, fmt, item.kind))
    return out


def _attach_copied_files_to_book(db: Session, book: Book, copied: list[_CopiedFile]) -> Book:
    """Persist pre-copied files to a book. No file I/O, no commit."""
    for c in copied:
        if c.extension == ".pdf":
            book.pdf_path = c.saved_path
        elif c.extension == ".epub":
            book.epub_path = c.saved_path
        else:
            db.add(
                AudioAsset(
                    book_id=book.id,
                    audio_path=c.saved_path,
                    duration_seconds=c.duration_seconds,
                    format=c.audio_format,
                    filename=c.filename,
                    part_number=_parse_part_number(c.filename),
                )
            )
    update_book_preferences(book)
    db.add(book)
    db.flush()
    db.refresh(book)
    return book


def import_files(
    db: Session,
    files: list[UploadFile],
    confirm_book_id: str | None = None,
    target_book_id: str | None = None,
    force_new: bool = False,
) -> ImportResponse:
    """Import uploaded files. Single transaction, one commit at end."""
    t0 = time.perf_counter()
    scan_start = time.perf_counter()

    parse_start = time.perf_counter()
    prepared_files = _prepare_files(files)
    parse_ms = (time.perf_counter() - parse_start) * 1000

    load_start = time.perf_counter()
    existing_books = _load_books_for_matching(db)
    books_by_id = {b.id: b for b in existing_books}
    load_ms = (time.perf_counter() - load_start) * 1000

    group_start = time.perf_counter()
    groups = [prepared_files] if target_book_id else _group_files(prepared_files)
    group_ms = (time.perf_counter() - group_start) * 1000

    target_book = books_by_id.get(target_book_id) if target_book_id else None
    if target_book_id and not target_book:
        raise HTTPException(status_code=404, detail="Book not found.")
    confirmed_book = books_by_id.get(confirm_book_id) if confirm_book_id else None
    if confirm_book_id and not confirmed_book:
        raise HTTPException(status_code=404, detail="Confirmed book not found.")

    scan_ms = parse_ms + load_ms + group_ms
    logger.info("import phases: parse=%.1f load=%.1f group=%.1f ms | groups=%d", parse_ms, load_ms, group_ms, len(groups))

    results: list[ImportResult] = []
    books_created = 0
    files_attached = 0
    groups_processed = 0

    # Phase: match + copy files OUTSIDE lock (no DB writes, no lock)
    match_start = time.perf_counter()
    process_actions: list[tuple[Book | None, str, list[_CopiedFile], list[ImportFilePreview], str, bool]] = []
    for group in groups:
        preview_items = _previews(group)
        if target_book:
            copied = _copy_group_to_storage(group)
            process_actions.append((target_book, "", copied, preview_items, "attached", False))
            continue

        candidate_book = confirmed_book
        if not candidate_book and not force_new:
            match = pick_best_book_match(group[0].filename, existing_books)
            if match.confidence == "medium":
                results.append(
                    ImportResult(
                        action="confirmation_required",
                        message="Possible existing book match found. Confirm to attach.",
                        files=preview_items,
                        suggested_match=MatchSuggestion(
                            confidence=match.confidence,
                            score=match.score,
                            reason=match.reason,
                            suggested_book_id=match.suggested_book.id if match.suggested_book else None,
                            suggested_book_title=match.suggested_book.title if match.suggested_book else None,
                        ),
                    )
                )
                continue
            if match.confidence == "high":
                candidate_book = match.suggested_book

        created_new_book = False
        title_source = ""
        if not candidate_book:
            title_source = next(
                (item.inferred_title for item in group if item.kind == "text"),
                group[0].inferred_title,
            )
            created_new_book = True

        copied = _copy_group_to_storage(group)
        process_actions.append((candidate_book, title_source, copied, preview_items, "process", created_new_book))
        if candidate_book:
            existing_books.append(candidate_book)
        # else: will create in DB phase

    match_ms = (time.perf_counter() - match_start) * 1000

    books_to_index: list[Book] = []

    # Phase: DB writes ONLY inside lock (short hold time)
    try:
        with _import_lock:
            write_start = time.perf_counter()
            for book_or_none, title_source, copied, preview_items, action_type, created_new_book in process_actions:
                if action_type == "attached":
                    book = _attach_copied_files_to_book(db, book_or_none, copied)
                    if any(c.extension in _TEXT_ATTACH for c in copied):
                        books_to_index.append(book)
                    results.append(
                        ImportResult(
                            action="attached",
                            message="Files attached to existing book.",
                            files=preview_items,
                            book=to_book_read(book),
                        )
                    )
                else:
                    if book_or_none is None:
                        candidate_book = Book(title=title_source)
                        db.add(candidate_book)
                        db.flush()
                        books_created += 1
                    else:
                        candidate_book = book_or_none
                    book = _attach_copied_files_to_book(db, candidate_book, copied)
                    if any(c.extension in _TEXT_ATTACH for c in copied):
                        books_to_index.append(book)
                    results.append(
                        ImportResult(
                            action=(
                                "confirmed_and_attached"
                                if confirm_book_id
                                else "created"
                                if created_new_book
                                else "attached_by_match"
                            ),
                            message=(
                                "Files linked to the selected book."
                                if confirm_book_id
                                else "Created a new library entry."
                                if created_new_book
                                else "Matched and attached files to an existing book."
                            ),
                            files=preview_items,
                            book=to_book_read(book),
                        )
                    )
                files_attached += len(copied)
                groups_processed += 1

            db.commit()
            write_ms = (time.perf_counter() - write_start) * 1000
    except sqlite3.OperationalError as e:
        db.rollback()
        logger.exception("Import failed (SQLite): %s", e)
        raise HTTPException(
            status_code=503,
            detail="Database temporarily locked. Please retry the import.",
        ) from e
    except Exception as e:
        db.rollback()
        logger.exception("Import failed: %s", e)
        raise

    total_ms = (time.perf_counter() - t0) * 1000
    logger.info(
        "import complete: total=%.1f ms scan=%.1f match=%.1f write=%.1f | books=%d files=%d groups=%d",
        total_ms, scan_ms, match_ms, write_ms,
        books_created, files_attached, groups_processed,
    )

    _schedule_text_indexing([b.id for b in books_to_index])

    return ImportResponse(results=results)


def import_paths(
    db: Session,
    paths: list[str],
    confirm_book_id: str | None = None,
    force_new: bool = False,
) -> ImportResponse:
    """Import files by native paths (Tauri). Single transaction, one commit at end."""
    t0 = time.perf_counter()
    scan_start = time.perf_counter()

    prepared: list[PreparedPathFile] = []
    for p in paths:
        source = Path(p)
        filename = source.name
        extension = source.suffix.lower()
        if extension not in ALLOWED_IMPORT_EXTENSIONS:
            raise HTTPException(status_code=400, detail=f"Unsupported file: {filename}")
        prepared.append(
            PreparedPathFile(
                source_path=p,
                extension=extension,
                filename=filename,
                inferred_title=infer_title_from_filename(filename),
                kind=_kind_for_extension(extension),
            )
        )
    if not prepared:
        raise HTTPException(status_code=400, detail="No files provided.")

    load_start = time.perf_counter()
    existing_books = _load_books_for_matching(db)
    books_by_id = {b.id: b for b in existing_books}
    load_ms = (time.perf_counter() - load_start) * 1000

    group_start = time.perf_counter()
    groups_map: dict[str, list[PreparedPathFile]] = {}
    for item in prepared:
        groups_map.setdefault(normalize_title(item.inferred_title), []).append(item)
    file_groups = list(groups_map.values())
    group_ms = (time.perf_counter() - group_start) * 1000

    scan_ms = (time.perf_counter() - scan_start) * 1000
    logger.info("import_paths phases: parse=%.1f load=%.1f group=%.1f ms | groups=%d", scan_ms - load_ms - group_ms, load_ms, group_ms, len(file_groups))

    confirmed_book = books_by_id.get(confirm_book_id) if confirm_book_id else None
    if confirm_book_id and not confirmed_book:
        raise HTTPException(status_code=404, detail="Confirmed book not found.")
    results: list[ImportResult] = []
    books_created = 0
    files_attached = 0
    groups_processed = 0

    # Phase: match + copy files OUTSIDE lock (no DB writes, no lock)
    match_start = time.perf_counter()
    process_actions: list[tuple[Book | None, str, list[_CopiedFile], list[ImportFilePreview], bool]] = []
    for group in file_groups:
        preview_items = [
            ImportFilePreview(
                filename=item.filename,
                extension=item.extension.lstrip("."),
                inferred_title=item.inferred_title,
                kind=item.kind,
            )
            for item in group
        ]
        candidate_book = confirmed_book
        if not candidate_book and not force_new:
            match = pick_best_book_match(group[0].filename, existing_books)
            if match.confidence == "medium":
                results.append(
                    ImportResult(
                        action="confirmation_required",
                        message="Possible existing book match found. Confirm to attach.",
                        files=preview_items,
                        suggested_match=MatchSuggestion(
                            confidence=match.confidence,
                            score=match.score,
                            reason=match.reason,
                            suggested_book_id=match.suggested_book.id if match.suggested_book else None,
                            suggested_book_title=match.suggested_book.title if match.suggested_book else None,
                        ),
                    )
                )
                continue
            if match.confidence == "high":
                candidate_book = match.suggested_book

        created_new = False
        title_source = ""
        if not candidate_book:
            title_source = next(
                (i.inferred_title for i in group if i.kind == "text"),
                group[0].inferred_title,
            )
            created_new = True

        copied = _copy_path_group_to_storage(group)
        process_actions.append((candidate_book, title_source, copied, preview_items, created_new))
        if candidate_book:
            existing_books.append(candidate_book)

    match_ms = (time.perf_counter() - match_start) * 1000

    books_to_index: list[Book] = []

    # Phase: DB writes ONLY inside lock (short hold time)
    try:
        with _import_lock:
            write_start = time.perf_counter()
            for book_or_none, title_source, copied, preview_items, created_new in process_actions:
                if book_or_none is None:
                    candidate_book = Book(title=title_source)
                    db.add(candidate_book)
                    db.flush()
                    books_created += 1
                else:
                    candidate_book = book_or_none
                book = _attach_copied_files_to_book(db, candidate_book, copied)
                if any(c.extension in _TEXT_ATTACH for c in copied):
                    books_to_index.append(book)
                results.append(
                    ImportResult(
                        action="created" if created_new else "confirmed_and_attached" if confirm_book_id else "attached_by_match",
                        message="Created a new library entry." if created_new else "Files linked to the selected book." if confirm_book_id else "Matched and attached files to an existing book.",
                        files=preview_items,
                        book=to_book_read(book),
                    )
                )
                files_attached += len(copied)
                groups_processed += 1

            db.commit()
            write_ms = (time.perf_counter() - write_start) * 1000
    except sqlite3.OperationalError as e:
        db.rollback()
        logger.exception("import_paths failed (SQLite): %s", e)
        raise HTTPException(
            status_code=503,
            detail="Database temporarily locked. Please retry the import.",
        ) from e
    except Exception as e:
        db.rollback()
        logger.exception("import_paths failed: %s", e)
        raise

    total_ms = (time.perf_counter() - t0) * 1000
    logger.info(
        "import_paths complete: total=%.1f ms scan=%.1f match=%.1f write=%.1f | books=%d files=%d groups=%d",
        total_ms, scan_ms, match_ms, write_ms,
        books_created, files_attached, groups_processed,
    )

    _schedule_text_indexing([b.id for b in books_to_index])

    return ImportResponse(results=results)
