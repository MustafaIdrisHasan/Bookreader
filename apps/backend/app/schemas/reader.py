from datetime import datetime

from pydantic import BaseModel, Field


class ChapterRead(BaseModel):
    id: str
    book_id: str
    title: str
    order_index: int
    start_locator: str
    end_locator: str

    model_config = {"from_attributes": True}


class ParagraphRead(BaseModel):
    text: str
    start_locator: str
    end_locator: str


class TextSegmentRead(BaseModel):
    id: str
    book_id: str
    chapter_id: str
    segment_type: str
    content: str
    order_index: int
    start_locator: str
    end_locator: str

    model_config = {"from_attributes": True}


class ChapterSegmentsRead(BaseModel):
    chapter_id: str
    chapter_title: str
    segments: list[TextSegmentRead]


class ChapterContentRead(BaseModel):
    id: str
    title: str
    order_index: int
    start_locator: str
    end_locator: str
    paragraphs: list[ParagraphRead]


class ReaderContentRead(BaseModel):
    book_id: str
    title: str
    source_type: str
    file_url: str
    chapters: list[ChapterContentRead]
    # True when PDF shell is shown; client should call /content to finish indexing
    chapters_pending: bool = False


class ReadingProgressRead(BaseModel):
    id: str | None = None
    book_id: str
    current_locator: str | None
    completion_percent: float
    last_opened_at: datetime | None = None

    model_config = {"from_attributes": True}


class ReadingProgressUpdate(BaseModel):
    current_locator: str
    completion_percent: float = Field(ge=0, le=100)
