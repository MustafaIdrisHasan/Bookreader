from dataclasses import dataclass

from app.services.alignment.auto_alignment.anchor_generation import AnchorGenerationResult, generate_anchor_payloads
from app.services.alignment.auto_alignment.text_matching import (
    TextMatchingResult,
    match_transcript_to_segments,
)
from app.services.alignment.auto_alignment.transcription import TranscriptChunk


@dataclass
class AutoAligner:
    similarity_threshold: float = 0.6
    confidence_threshold: float = 0.5
    search_window: int = 12
    max_chunk_span: int = 3

    def match(self, segments: list[object], transcript_chunks: list[TranscriptChunk]) -> TextMatchingResult:
        from app.services.alignment.auto_alignment.text_matching import prepare_alignment_segments

        return match_transcript_to_segments(
            prepare_alignment_segments(segments),
            transcript_chunks,
            similarity_threshold=self.similarity_threshold,
            search_window=self.search_window,
            max_chunk_span=self.max_chunk_span,
        )

    def generate_anchors(
        self,
        matching_result: TextMatchingResult,
        *,
        audio_asset_id: str,
        existing_segment_ids: set[str],
    ) -> AnchorGenerationResult:
        return generate_anchor_payloads(
            matching_result.matches,
            audio_asset_id=audio_asset_id,
            unmatched_segment_ids=matching_result.unmatched_segment_ids,
            existing_segment_ids=existing_segment_ids,
            confidence_threshold=self.confidence_threshold,
        )
