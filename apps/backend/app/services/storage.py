from pathlib import Path
import shutil
import uuid

from fastapi import UploadFile

from app.config.settings import (
    AUDIO_STORAGE_PATH,
    BOOKS_STORAGE_PATH,
    CACHE_STORAGE_PATH,
    COVERS_STORAGE_PATH,
    STORAGE_PATH,
    SYNC_MAPS_STORAGE_PATH,
)


def ensure_storage_dirs() -> None:
    for path in (
        STORAGE_PATH,
        BOOKS_STORAGE_PATH,
        AUDIO_STORAGE_PATH,
        COVERS_STORAGE_PATH,
        CACHE_STORAGE_PATH,
        SYNC_MAPS_STORAGE_PATH,
    ):
        path.mkdir(parents=True, exist_ok=True)


def copy_upload_to_storage(upload: UploadFile, destination_dir: Path) -> str:
    destination_dir.mkdir(parents=True, exist_ok=True)
    source_name = Path(upload.filename or "file").name
    target_name = f"{uuid.uuid4().hex}{Path(source_name).suffix.lower()}"
    target_path = destination_dir / target_name

    upload.file.seek(0)
    with target_path.open("wb") as buffer:
        shutil.copyfileobj(upload.file, buffer)

    return str(target_path)


def storage_path_to_url(file_path: str) -> str:
    path = Path(file_path).resolve()
    relative = path.relative_to(STORAGE_PATH)
    return f"/storage/{relative.as_posix()}"
