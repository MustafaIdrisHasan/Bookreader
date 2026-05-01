from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.book import AudioAssetRead, BookListItem, BookRead
from app.schemas.imports import ImportResponse
from app.services.importers.service import import_files, import_paths
from app.services.library.service import delete_book, get_book, list_books, to_book_list_item, to_book_read

router = APIRouter(prefix="/library", tags=["library"])


@router.get("/books", response_model=list[BookListItem])
def list_library_books(search: str | None = None, db: Session = Depends(get_db)) -> list[BookListItem]:
    return [to_book_list_item(book) for book in list_books(db, search)]


@router.get("/books/{book_id}", response_model=BookRead)
def get_library_book(book_id: str, db: Session = Depends(get_db)) -> BookRead:
    book = get_book(db, book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    return to_book_read(book)


@router.post("/import", response_model=ImportResponse)
def import_library_files(
    files: list[UploadFile] = File(...),
    confirm_book_id: str | None = Form(default=None),
    force_new: bool = Form(default=False),
    db: Session = Depends(get_db),
) -> ImportResponse:
    return import_files(db, files=files, confirm_book_id=confirm_book_id, force_new=force_new)


class ImportPathsPayload(BaseModel):
    paths: list[str]
    confirm_book_id: str | None = None
    force_new: bool = False


@router.post("/import-path", response_model=ImportResponse)
def import_library_paths(
    payload: ImportPathsPayload,
    db: Session = Depends(get_db),
) -> ImportResponse:
    for p in payload.paths:
        if not Path(p).exists():
            raise HTTPException(status_code=400, detail=f"File not found: {p}")
    return import_paths(
        db,
        paths=payload.paths,
        confirm_book_id=payload.confirm_book_id,
        force_new=payload.force_new,
    )


@router.post("/books/{book_id}/attach", response_model=ImportResponse)
def attach_files_to_book(
    book_id: str,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
) -> ImportResponse:
    return import_files(db, files=files, target_book_id=book_id)


@router.get("/books/{book_id}/audio-assets", response_model=list[AudioAssetRead])
def list_book_audio_assets(book_id: str, db: Session = Depends(get_db)) -> list[AudioAssetRead]:
    book = get_book(db, book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    return [AudioAssetRead.model_validate(asset) for asset in book.audio_assets]


@router.delete("/books/{book_id}")
def delete_library_book(book_id: str, db: Session = Depends(get_db)) -> dict[str, str]:
    book = delete_book(db, book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    return {"status": "deleted", "book_id": book_id}
