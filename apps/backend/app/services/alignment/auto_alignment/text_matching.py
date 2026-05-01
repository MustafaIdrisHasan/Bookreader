from dataclasses import dataclass
from difflib import SequenceMatcher
from functools import lru_cache
from math import sqrt
from time import perf_counter
from typing import Sequence
import logging

from app.services.alignment.auto_alignment.transcription import TranscriptChunk, normalize_text


logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class AlignmentSegment:
    id: str
    order_index: int
    text: str
    normalized_text: str


@dataclass(frozen=True)
class SegmentMatch:
    segment_id: str
    chunk_start_index: int
    chunk_end_index: int
    transcript_text: str
    transcript_normalized_text: str
    start_time_seconds: float
    end_time_seconds: float
    similarity: float
    coverage: float

    @property
    def confidence(self) -> float:
        return max(0.0, min(1.0, self.similarity * self.coverage))


@dataclass(frozen=True)
class TextMatchingResult:
    matches: list[SegmentMatch]
    unmatched_segment_ids: list[str]


@lru_cache(maxsize=1)
def _get_embedding_model():
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError:
        return None
    return SentenceTransformer("all-MiniLM-L6-v2")


def _cosine_similarity(left: Sequence[float], right: Sequence[float]) -> float:
    numerator = sum(left_value * right_value for left_value, right_value in zip(left, right))
    left_norm = sqrt(sum(value * value for value in left))
    right_norm = sqrt(sum(value * value for value in right))
    if left_norm == 0 or right_norm == 0:
        return 0.0
    return numerator / (left_norm * right_norm)


def token_coverage(segment_text: str, transcript_text: str) -> float:
    segment_tokens = [token for token in segment_text.split(" ") if token]
    transcript_tokens = set(token for token in transcript_text.split(" ") if token)

    if not segment_tokens:
        return 0.0

    covered = sum(1 for token in segment_tokens if token in transcript_tokens)
    return covered / len(segment_tokens)


def lexical_similarity(segment_text: str, transcript_text: str) -> float:
    return SequenceMatcher(None, segment_text, transcript_text).ratio()


def semantic_similarity(segment_text: str, transcript_text: str) -> float | None:
    model = _get_embedding_model()
    if model is None:
        return None

    embeddings = model.encode([segment_text, transcript_text])
    return max(0.0, min(1.0, _cosine_similarity(embeddings[0], embeddings[1])))


def compute_similarity(segment_text: str, transcript_text: str) -> float:
    lexical = lexical_similarity(segment_text, transcript_text)
    semantic = semantic_similarity(segment_text, transcript_text)

    if semantic is None:
        return lexical

    return max(0.0, min(1.0, (semantic * 0.7) + (lexical * 0.3)))


def combine_chunks(chunks: Sequence[TranscriptChunk], start_index: int, end_index: int) -> tuple[str, str, float, float]:
    selected_chunks = chunks[start_index : end_index + 1]
    text = " ".join(chunk.text.strip() for chunk in selected_chunks if chunk.text.strip()).strip()
    normalized = " ".join(chunk.normalized_text for chunk in selected_chunks if chunk.normalized_text).strip()
    start = selected_chunks[0].start
    end = selected_chunks[-1].end
    return text, normalized, start, end


def match_transcript_to_segments(
    segments: Sequence[AlignmentSegment],
    transcript_chunks: Sequence[TranscriptChunk],
    *,
    similarity_threshold: float = 0.6,
    search_window: int = 12,
    max_chunk_span: int = 3,
) -> TextMatchingResult:
    logger.info(
        "alignment segment matching started",
        extra={"segment_count": len(segments), "transcript_chunk_count": len(transcript_chunks)},
    )
    started_at = perf_counter()

    matches: list[SegmentMatch] = []
    unmatched_segment_ids: list[str] = []
    chunk_cursor = 0

    for segment in segments:
        best_match: SegmentMatch | None = None
        max_start_index = min(len(transcript_chunks), chunk_cursor + search_window)

        for start_index in range(chunk_cursor, max_start_index):
            max_end_index = min(len(transcript_chunks), start_index + max_chunk_span)
            for end_index_exclusive in range(start_index + 1, max_end_index + 1):
                end_index = end_index_exclusive - 1
                transcript_text, normalized_transcript, start_time, end_time = combine_chunks(
                    transcript_chunks,
                    start_index,
                    end_index,
                )
                if not normalized_transcript:
                    continue

                similarity = compute_similarity(segment.normalized_text, normalized_transcript)
                coverage = token_coverage(segment.normalized_text, normalized_transcript)
                candidate = SegmentMatch(
                    segment_id=segment.id,
                    chunk_start_index=start_index,
                    chunk_end_index=end_index,
                    transcript_text=transcript_text,
                    transcript_normalized_text=normalized_transcript,
                    start_time_seconds=start_time,
                    end_time_seconds=end_time,
                    similarity=similarity,
                    coverage=coverage,
                )

                if best_match is None or candidate.confidence > best_match.confidence:
                    best_match = candidate

        if best_match and best_match.similarity >= similarity_threshold:
            matches.append(best_match)
            chunk_cursor = best_match.chunk_end_index + 1
        else:
            unmatched_segment_ids.append(segment.id)

    logger.info(
        "alignment segment matching completed",
        extra={
            "matched_count": len(matches),
            "unmatched_count": len(unmatched_segment_ids),
            "duration_seconds": round(perf_counter() - started_at, 3),
        },
    )
    return TextMatchingResult(matches=matches, unmatched_segment_ids=unmatched_segment_ids)


def prepare_alignment_segments(segments: Sequence[object]) -> list[AlignmentSegment]:
    prepared: list[AlignmentSegment] = []
    for index, segment in enumerate(segments):
        normalized = normalize_text(getattr(segment, "content", ""))
        if not normalized:
            continue
        prepared.append(
            AlignmentSegment(
                id=getattr(segment, "id"),
                order_index=getattr(segment, "order_index", index),
                text=getattr(segment, "content"),
                normalized_text=normalized,
            )
        )
    return prepared
