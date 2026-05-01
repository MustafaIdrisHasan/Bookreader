from pydantic import BaseModel

from app.schemas.book import BookRead


class ImportFilePreview(BaseModel):
    filename: str
    extension: str
    inferred_title: str
    kind: str


class MatchSuggestion(BaseModel):
    confidence: str
    score: int
    reason: str
    suggested_book_id: str | None
    suggested_book_title: str | None


class ImportResult(BaseModel):
    action: str
    message: str
    files: list[ImportFilePreview]
    book: BookRead | None = None
    suggested_match: MatchSuggestion | None = None


class ImportResponse(BaseModel):
    results: list[ImportResult]
