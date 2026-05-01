from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.reader import ChapterRead, ReadingProgressRead


class AudioAssetRead(BaseModel):
    id: str
    book_id: str
    audio_path: str
    duration_seconds: int | None
    format: str | None
    filename: str
    part_number: int | None
    created_at: datetime

    model_config = {"from_attributes": True}


class BookListItem(BaseModel):
    id: str
    title: str
    author: str | None
    cover_image_path: str | None
    pdf_path: str | None
    epub_path: str | None
    preferred_text_source: str | None
    preferred_display_mode: str | None
    created_at: datetime
    updated_at: datetime
    audio_asset_count: int
    status: str


class BookRead(BaseModel):
    id: str
    title: str
    author: str | None
    cover_image_path: str | None
    pdf_path: str | None
    epub_path: str | None
    reader_file_url: str | None = Field(
        default=None,
        description="URL path for the active text file on the API host (e.g. /storage/books/….pdf).",
    )
    preferred_text_source: str | None
    preferred_display_mode: str | None
    created_at: datetime
    updated_at: datetime
    audio_assets: list[AudioAssetRead]
    chapters: list[ChapterRead] = []
    reading_progress: ReadingProgressRead | None = None
    status: str

    model_config = {"from_attributes": True}
