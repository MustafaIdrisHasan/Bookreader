from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.chapter import Chapter
from app.models.text_segment import TextSegment
from app.schemas.reader import ChapterSegmentsRead, TextSegmentRead


def list_book_segments_grouped(db: Session, book_id: str) -> list[ChapterSegmentsRead]:
    chapters = db.scalars(select(Chapter).where(Chapter.book_id == book_id).order_by(Chapter.order_index)).all()
    segments = db.scalars(
        select(TextSegment)
        .where(TextSegment.book_id == book_id)
        .order_by(TextSegment.chapter_id, TextSegment.order_index)
    ).all()

    grouped: dict[str, list[TextSegment]] = {chapter.id: [] for chapter in chapters}
    for segment in segments:
        grouped.setdefault(segment.chapter_id, []).append(segment)

    return [
        ChapterSegmentsRead(
            chapter_id=chapter.id,
            chapter_title=chapter.title,
            segments=[TextSegmentRead.model_validate(segment) for segment in grouped.get(chapter.id, [])],
        )
        for chapter in chapters
    ]


def get_chapter_segments(db: Session, book_id: str, chapter_id: str) -> ChapterSegmentsRead | None:
    chapter = db.scalar(select(Chapter).where(Chapter.id == chapter_id, Chapter.book_id == book_id))
    if not chapter:
        return None

    segments = db.scalars(
        select(TextSegment)
        .where(TextSegment.book_id == book_id, TextSegment.chapter_id == chapter_id)
        .order_by(TextSegment.order_index)
    ).all()

    return ChapterSegmentsRead(
        chapter_id=chapter.id,
        chapter_title=chapter.title,
        segments=[TextSegmentRead.model_validate(segment) for segment in segments],
    )
