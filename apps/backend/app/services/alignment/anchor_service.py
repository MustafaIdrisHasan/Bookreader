import re
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.audio_asset import AudioAsset
from app.models.segment_timing_anchor import SegmentTimingAnchor
from app.models.text_segment import TextSegment
from app.schemas.alignment import (
    SegmentTimingAnchorCreate,
    SegmentTimingAnchorRead,
    SegmentTimingAnchorUpdate,
    SegmentTimingAnchorWithSegmentRead,
)


PDF_LOCATOR_RE = re.compile(r"page:(\d+)(?:#p:(\d+))?(?:#s:(\d+))?")
EPUB_LOCATOR_RE = re.compile(r"(.+?)(?:#p:(\d+))?(?:#s:(\d+))?$")


@dataclass
class ParsedLocator:
    kind: str
    primary: str
    paragraph_index: int
    sentence_index: int


def _parse_locator(locator: str | None) -> ParsedLocator | None:
    if not locator:
        return None

    pdf_match = PDF_LOCATOR_RE.fullmatch(locator)
    if pdf_match:
        return ParsedLocator(
            kind="pdf",
            primary=pdf_match.group(1),
            paragraph_index=int(pdf_match.group(2) or 0),
            sentence_index=int(pdf_match.group(3) or 0),
        )

    epub_match = EPUB_LOCATOR_RE.fullmatch(locator)
    if epub_match:
        return ParsedLocator(
            kind="epub",
            primary=epub_match.group(1),
            paragraph_index=int(epub_match.group(2) or 0),
            sentence_index=int(epub_match.group(3) or 0),
        )

    return None


def _locator_distance(left: ParsedLocator, right: ParsedLocator) -> int:
    if left.kind != right.kind or left.primary != right.primary:
        return 1_000_000

    return abs(left.paragraph_index - right.paragraph_index) * 10 + abs(left.sentence_index - right.sentence_index)


def _validate_anchor_references(db: Session, book_id: str, payload: SegmentTimingAnchorCreate) -> tuple[TextSegment, AudioAsset]:
    segment = db.get(TextSegment, payload.segment_id)
    if not segment or segment.book_id != book_id:
        raise ValueError("segment_id does not belong to the target book")

    audio_asset = db.get(AudioAsset, payload.audio_asset_id)
    if not audio_asset or audio_asset.book_id != book_id:
        raise ValueError("audio_asset_id does not belong to the target book")

    return segment, audio_asset


def _anchor_overlaps(
    start_time_seconds: float,
    end_time_seconds: float | None,
    other_start_time_seconds: float,
    other_end_time_seconds: float | None,
) -> bool:
    current_end = end_time_seconds if end_time_seconds is not None else start_time_seconds
    other_end = other_end_time_seconds if other_end_time_seconds is not None else other_start_time_seconds
    return current_end > other_start_time_seconds and start_time_seconds < other_end


def _validate_anchor_overlap(
    db: Session,
    segment_id: str,
    audio_asset_id: str,
    start_time_seconds: float,
    end_time_seconds: float | None,
    *,
    exclude_anchor_id: str | None = None,
) -> None:
    anchors = db.scalars(
        select(SegmentTimingAnchor)
        .where(
            SegmentTimingAnchor.segment_id == segment_id,
            SegmentTimingAnchor.audio_asset_id == audio_asset_id,
        )
        .order_by(SegmentTimingAnchor.start_time_seconds, SegmentTimingAnchor.id)
    ).all()

    for anchor in anchors:
        if exclude_anchor_id and anchor.id == exclude_anchor_id:
            continue

        if _anchor_overlaps(
            start_time_seconds,
            end_time_seconds,
            anchor.start_time_seconds,
            anchor.end_time_seconds,
        ):
            raise ValueError("anchors cannot overlap within the same segment")


def list_book_anchors(db: Session, book_id: str) -> list[SegmentTimingAnchorWithSegmentRead]:
    statement = (
        select(SegmentTimingAnchor)
        .options(joinedload(SegmentTimingAnchor.segment))
        .where(SegmentTimingAnchor.book_id == book_id)
        .order_by(SegmentTimingAnchor.start_time_seconds, SegmentTimingAnchor.id)
    )
    anchors = db.scalars(statement).unique().all()
    return [SegmentTimingAnchorWithSegmentRead.model_validate(anchor) for anchor in anchors]


def list_chapter_anchors(db: Session, book_id: str, chapter_id: str) -> list[SegmentTimingAnchorWithSegmentRead]:
    statement = (
        select(SegmentTimingAnchor)
        .join(TextSegment, SegmentTimingAnchor.segment_id == TextSegment.id)
        .options(joinedload(SegmentTimingAnchor.segment))
        .where(SegmentTimingAnchor.book_id == book_id, TextSegment.chapter_id == chapter_id)
        .order_by(SegmentTimingAnchor.start_time_seconds, SegmentTimingAnchor.id)
    )
    anchors = db.scalars(statement).unique().all()
    return [SegmentTimingAnchorWithSegmentRead.model_validate(anchor) for anchor in anchors]


def attach_anchor(db: Session, book_id: str, payload: SegmentTimingAnchorCreate) -> SegmentTimingAnchor:
    _validate_anchor_references(db, book_id, payload)
    _validate_anchor_overlap(
        db,
        payload.segment_id,
        payload.audio_asset_id,
        payload.start_time_seconds,
        payload.end_time_seconds,
    )

    anchor = SegmentTimingAnchor(
        book_id=book_id,
        audio_asset_id=payload.audio_asset_id,
        segment_id=payload.segment_id,
        start_time_seconds=payload.start_time_seconds,
        end_time_seconds=payload.end_time_seconds,
        confidence_score=payload.confidence_score,
        source_type=payload.source_type,
    )
    db.add(anchor)
    db.commit()
    db.refresh(anchor)
    return anchor


def bulk_ingest_anchors(db: Session, book_id: str, payloads: list[SegmentTimingAnchorCreate]) -> list[SegmentTimingAnchor]:
    anchors: list[SegmentTimingAnchor] = []
    for payload in payloads:
        _validate_anchor_references(db, book_id, payload)
        _validate_anchor_overlap(
            db,
            payload.segment_id,
            payload.audio_asset_id,
            payload.start_time_seconds,
            payload.end_time_seconds,
        )
        anchor = SegmentTimingAnchor(
            book_id=book_id,
            audio_asset_id=payload.audio_asset_id,
            segment_id=payload.segment_id,
            start_time_seconds=payload.start_time_seconds,
            end_time_seconds=payload.end_time_seconds,
            confidence_score=payload.confidence_score,
            source_type=payload.source_type,
        )
        db.add(anchor)
        anchors.append(anchor)

    db.commit()
    for anchor in anchors:
        db.refresh(anchor)
    return anchors


def update_anchor(db: Session, anchor_id: str, payload: SegmentTimingAnchorUpdate) -> SegmentTimingAnchor | None:
    anchor = db.get(SegmentTimingAnchor, anchor_id)
    if not anchor:
        return None

    # Compute intended values without touching the ORM object yet
    new_start = payload.start_time_seconds if payload.start_time_seconds is not None else anchor.start_time_seconds
    new_end = payload.end_time_seconds if payload.end_time_seconds is not None else anchor.end_time_seconds
    new_confidence = payload.confidence_score if payload.confidence_score is not None else anchor.confidence_score
    new_source_type = payload.source_type if payload.source_type is not None else anchor.source_type

    # Validate before any mutation so the object is never left in a dirty state
    if new_end is not None and new_end < new_start:
        raise ValueError("end_time_seconds must be greater than or equal to start_time_seconds")

    _validate_anchor_overlap(
        db,
        anchor.segment_id,
        anchor.audio_asset_id,
        new_start,
        new_end,
        exclude_anchor_id=anchor.id,
    )

    anchor.start_time_seconds = new_start
    anchor.end_time_seconds = new_end
    anchor.confidence_score = new_confidence
    anchor.source_type = new_source_type

    db.add(anchor)
    db.commit()
    db.refresh(anchor)
    return anchor


def delete_anchor(db: Session, anchor_id: str) -> bool:
    anchor = db.get(SegmentTimingAnchor, anchor_id)
    if not anchor:
        return False

    db.delete(anchor)
    db.commit()
    return True


def find_nearest_segment_by_locator(db: Session, book_id: str, locator: str) -> TextSegment | None:
    target = _parse_locator(locator)
    if not target:
        return None

    segments = db.scalars(
        select(TextSegment)
        .where(TextSegment.book_id == book_id)
        .order_by(TextSegment.order_index)
    ).all()

    best_segment: TextSegment | None = None
    best_distance = 1_000_000

    for segment in segments:
        segment_locator = _parse_locator(segment.start_locator)
        if not segment_locator:
            continue

        distance = _locator_distance(target, segment_locator)
        if distance < best_distance:
            best_segment = segment
            best_distance = distance

    return best_segment


def find_segment_by_time(
    db: Session,
    book_id: str,
    audio_asset_id: str,
    time_seconds: float,
) -> SegmentTimingAnchorWithSegmentRead | None:
    anchors = db.scalars(
        select(SegmentTimingAnchor)
        .options(joinedload(SegmentTimingAnchor.segment))
        .where(
            SegmentTimingAnchor.book_id == book_id,
            SegmentTimingAnchor.audio_asset_id == audio_asset_id,
        )
        .order_by(SegmentTimingAnchor.start_time_seconds, SegmentTimingAnchor.id)
    ).unique().all()

    for anchor in anchors:
        anchor_end = anchor.end_time_seconds if anchor.end_time_seconds is not None else anchor.start_time_seconds
        if anchor.start_time_seconds <= time_seconds <= anchor_end:
            return SegmentTimingAnchorWithSegmentRead.model_validate(anchor)

    nearest = min(
        anchors,
        key=lambda anchor: abs(anchor.start_time_seconds - time_seconds),
        default=None,
    )
    return SegmentTimingAnchorWithSegmentRead.model_validate(nearest) if nearest else None


def get_segments_between_times(
    db: Session,
    book_id: str,
    audio_asset_id: str,
    start_time_seconds: float,
    end_time_seconds: float,
) -> list[SegmentTimingAnchorWithSegmentRead]:
    statement = (
        select(SegmentTimingAnchor)
        .options(joinedload(SegmentTimingAnchor.segment))
        .where(
            SegmentTimingAnchor.book_id == book_id,
            SegmentTimingAnchor.audio_asset_id == audio_asset_id,
            SegmentTimingAnchor.start_time_seconds <= end_time_seconds,
        )
        .order_by(SegmentTimingAnchor.start_time_seconds, SegmentTimingAnchor.id)
    )
    anchors = db.scalars(statement).unique().all()
    filtered = [
        anchor
        for anchor in anchors
        if (anchor.end_time_seconds if anchor.end_time_seconds is not None else anchor.start_time_seconds) >= start_time_seconds
    ]
    return [SegmentTimingAnchorWithSegmentRead.model_validate(anchor) for anchor in filtered]


def to_anchor_read(anchor: SegmentTimingAnchor) -> SegmentTimingAnchorRead:
    return SegmentTimingAnchorRead.model_validate(anchor)
