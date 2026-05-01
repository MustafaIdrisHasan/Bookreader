from dataclasses import dataclass
from difflib import SequenceMatcher
from pathlib import Path
import re

from app.models.book import Book


TITLE_TOKEN_RE = re.compile(r"[^a-z0-9]+")


@dataclass
class MatchResult:
    confidence: str
    score: int
    reason: str
    suggested_book: Book | None


def normalize_title(value: str) -> str:
    normalized = TITLE_TOKEN_RE.sub(" ", value.lower()).strip()
    return " ".join(normalized.split())


def infer_title_from_filename(filename: str) -> str:
    return Path(filename).stem.replace("_", " ").replace("-", " ").strip()


def directory_hint(filename: str) -> str:
    parent = Path(filename).parent
    return "" if str(parent) == "." else normalize_title(parent.name)


def pick_best_book_match(filename: str, books: list[Book]) -> MatchResult:
    inferred_title = infer_title_from_filename(filename)
    normalized_inferred = normalize_title(inferred_title)
    incoming_dir = directory_hint(filename)

    best_score = 0
    best_reason = "No close match found."
    best_book: Book | None = None

    for book in books:
        score = 0
        reason_parts: list[str] = []

        normalized_book_title = normalize_title(book.title)
        if normalized_book_title == normalized_inferred:
            score += 80
            reason_parts.append("normalized title matches")
        else:
            similarity = SequenceMatcher(None, normalized_inferred, normalized_book_title).ratio()
            if similarity >= 0.9:
                score += 65
                reason_parts.append("titles are very similar")
            elif similarity >= 0.78:
                score += 45
                reason_parts.append("titles are similar")

        existing_names = [
            Path(path).stem
            for path in (book.pdf_path, book.epub_path)
            if path
        ]
        for asset in book.audio_assets:
            existing_names.append(Path(asset.filename).stem)

        normalized_names = {normalize_title(name) for name in existing_names if name}
        if normalized_inferred in normalized_names:
            score += 15
            reason_parts.append("base filename matches existing asset")

        book_dir_hints = {
            directory_hint(path)
            for path in (book.pdf_path, book.epub_path)
            if path
        }
        if incoming_dir and incoming_dir in book_dir_hints:
            score += 10
            reason_parts.append("same directory hint")

        if score > best_score:
            best_score = score
            best_book = book
            best_reason = ", ".join(reason_parts) if reason_parts else "No close match found."

    if best_score >= 90:
        confidence = "high"
    elif best_score >= 70:
        confidence = "medium"
    else:
        confidence = "low"

    return MatchResult(
        confidence=confidence,
        score=best_score,
        reason=best_reason,
        suggested_book=best_book if best_score >= 70 else None,
    )
