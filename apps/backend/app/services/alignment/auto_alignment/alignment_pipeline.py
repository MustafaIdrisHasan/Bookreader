from dataclasses import asdict, dataclass
from pathlib import Path
from time import perf_counter
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.audio_asset import AudioAsset
from app.models.book import Book
from app.models.chapter import Chapter
from app.models.segment_timing_anchor import SegmentTimingAnchor
from app.models.text_segment import TextSegment
from app.services.alignment.anchor_service import attach_anchor, bulk_ingest_anchors
from app.services.alignment.auto_alignment.aligner import AutoAligner
from app.services.alignment.auto_alignment.transcription import TranscriptChunk, transcribe_audio


logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class AlignmentRunSummary:
    book_id: str
    audio_asset_id: str
    anchors_created: int
    anchors_updated: int
    segments_considered: int
    segments_matched: int
    segments_unmatched: int
    segments_skipped_existing: int
    low_confidence_skipped: int
    transcript_chunks: int
    duration_seconds: float
    unmatched_segment_ids: list[str]

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


def _resolve_audio_asset(db: Session, book_id: str, audio_asset_id: str) -> AudioAsset:
    book = db.get(Book, book_id)
    if not book:
        raise ValueError("Book not found.")

    audio_asset = db.get(AudioAsset, audio_asset_id)
    if not audio_asset or audio_asset.book_id != book_id:
        raise ValueError("Audio asset not found for the selected book.")

    audio_path = Path(audio_asset.audio_path)
    if not audio_path.exists():
        raise FileNotFoundError(f"Audio file not found: {audio_asset.audio_path}")

    return audio_asset


def _load_paragraph_segments(db: Session, book_id: str) -> list[TextSegment]:
    return db.scalars(
        select(TextSegment)
        .join(Chapter, TextSegment.chapter_id == Chapter.id)
        .where(TextSegment.book_id == book_id, TextSegment.segment_type == "paragraph")
        .order_by(Chapter.order_index, TextSegment.order_index)
    ).all()


def _existing_anchor_segment_ids(db: Session, book_id: str, audio_asset_id: str) -> set[str]:
    rows = db.scalars(
        select(SegmentTimingAnchor.segment_id).where(
            SegmentTimingAnchor.book_id == book_id,
            SegmentTimingAnchor.audio_asset_id == audio_asset_id,
        )
    ).all()
    return set(rows)


def run_alignment_pipeline(
    db: Session,
    *,
    book_id: str,
    audio_asset_id: str,
    transcribe_fn=None,
    aligner: AutoAligner | None = None,
) -> dict[str, object]:
    started_at = perf_counter()
    aligner = aligner or AutoAligner()
    transcribe_fn = transcribe_fn or transcribe_audio

    logger.info("alignment pipeline started", extra={"book_id": book_id, "audio_asset_id": audio_asset_id})
    audio_asset = _resolve_audio_asset(db, book_id, audio_asset_id)
    segments = _load_paragraph_segments(db, book_id)
    existing_segment_ids = _existing_anchor_segment_ids(db, book_id, audio_asset_id)

    if not segments:
        raise ValueError("No paragraph segments available for alignment.")

    candidate_segments = [segment for segment in segments if segment.id not in existing_segment_ids]
    if not candidate_segments:
        duration_seconds = round(perf_counter() - started_at, 3)
        return AlignmentRunSummary(
            book_id=book_id,
            audio_asset_id=audio_asset_id,
            anchors_created=0,
            anchors_updated=0,
            segments_considered=len(segments),
            segments_matched=0,
            segments_unmatched=0,
            segments_skipped_existing=len(existing_segment_ids),
            low_confidence_skipped=0,
            transcript_chunks=0,
            duration_seconds=duration_seconds,
            unmatched_segment_ids=[],
        ).to_dict()

    logger.info(
        "alignment transcription starting",
        extra={"book_id": book_id, "audio_asset_id": audio_asset_id, "audio_path": audio_asset.audio_path},
    )
    transcript_chunks: list[TranscriptChunk] = transcribe_fn(audio_asset.audio_path)

    matching_result = aligner.match(candidate_segments, transcript_chunks)
    generation_result = aligner.generate_anchors(
        matching_result,
        audio_asset_id=audio_asset_id,
        existing_segment_ids=existing_segment_ids,
    )

    logger.info(
        "alignment anchors generated",
        extra={
            "candidate_segment_count": len(candidate_segments),
            "matched_count": len(generation_result.matched_segment_ids),
            "unmatched_count": len(generation_result.unmatched_segment_ids),
            "low_confidence_count": len(generation_result.low_confidence_segment_ids),
        },
    )

    created_count = 0
    per_anchor_errors = 0
    if generation_result.anchors:
        try:
            bulk_ingest_anchors(db, book_id, generation_result.anchors)
            created_count = len(generation_result.anchors)
        except ValueError:
            for payload in generation_result.anchors:
                try:
                    attach_anchor(db, book_id, payload)
                    created_count += 1
                except ValueError as per_anchor_exc:
                    logger.warning(
                        "alignment anchor skipped",
                        extra={"segment_id": payload.segment_id, "reason": str(per_anchor_exc)},
                    )
                    per_anchor_errors += 1

    duration_seconds = round(perf_counter() - started_at, 3)
    unresolved_segment_ids = [
        *generation_result.unmatched_segment_ids,
        *generation_result.low_confidence_segment_ids,
    ]
    summary = AlignmentRunSummary(
        book_id=book_id,
        audio_asset_id=audio_asset_id,
        anchors_created=created_count,
        anchors_updated=per_anchor_errors,
        segments_considered=len(segments),
        segments_matched=len(generation_result.matched_segment_ids),
        segments_unmatched=len(unresolved_segment_ids),
        segments_skipped_existing=len(existing_segment_ids),
        low_confidence_skipped=len(generation_result.low_confidence_segment_ids),
        transcript_chunks=len(transcript_chunks),
        duration_seconds=duration_seconds,
        unmatched_segment_ids=unresolved_segment_ids,
    )

    logger.info(
        "alignment anchors saved",
        extra={
            "book_id": book_id,
            "audio_asset_id": audio_asset_id,
            "anchors_created": created_count,
            "duration_seconds": duration_seconds,
        },
    )
    return summary.to_dict()
