from dataclasses import dataclass
from typing import Iterable

from app.schemas.alignment import SegmentTimingAnchorCreate
from app.services.alignment.auto_alignment.text_matching import SegmentMatch


@dataclass(frozen=True)
class AnchorGenerationResult:
    anchors: list[SegmentTimingAnchorCreate]
    matched_segment_ids: list[str]
    unmatched_segment_ids: list[str]
    skipped_existing_segment_ids: list[str]
    low_confidence_segment_ids: list[str]


def generate_anchor_payloads(
    matches: Iterable[SegmentMatch],
    *,
    audio_asset_id: str,
    unmatched_segment_ids: Iterable[str] = (),
    existing_segment_ids: set[str] | None = None,
    confidence_threshold: float = 0.5,
) -> AnchorGenerationResult:
    existing_segment_ids = existing_segment_ids or set()
    anchors: list[SegmentTimingAnchorCreate] = []
    matched_segment_ids: list[str] = []
    skipped_existing_segment_ids: list[str] = []
    low_confidence_segment_ids: list[str] = []

    for match in matches:
        if match.segment_id in existing_segment_ids:
            skipped_existing_segment_ids.append(match.segment_id)
            continue

        confidence = match.confidence
        if confidence < confidence_threshold:
            low_confidence_segment_ids.append(match.segment_id)
            continue

        anchors.append(
            SegmentTimingAnchorCreate(
                segment_id=match.segment_id,
                audio_asset_id=audio_asset_id,
                start_time_seconds=match.start_time_seconds,
                end_time_seconds=match.end_time_seconds,
                confidence_score=confidence,
                source_type="auto",
            )
        )
        matched_segment_ids.append(match.segment_id)

    return AnchorGenerationResult(
        anchors=anchors,
        matched_segment_ids=matched_segment_ids,
        unmatched_segment_ids=list(unmatched_segment_ids),
        skipped_existing_segment_ids=skipped_existing_segment_ids,
        low_confidence_segment_ids=low_confidence_segment_ids,
    )
