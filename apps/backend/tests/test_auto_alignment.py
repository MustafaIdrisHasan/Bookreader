"""Tests for Phase 8 automatic alignment pipeline."""

from pathlib import Path
import tempfile

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.db.base import Base
from app.models.audio_asset import AudioAsset
from app.models.book import Book
from app.models.chapter import Chapter
from app.models.text_segment import TextSegment
from app.services.alignment.auto_alignment.alignment_pipeline import run_alignment_pipeline
from app.services.alignment.auto_alignment.anchor_generation import generate_anchor_payloads
from app.services.alignment.auto_alignment.text_matching import (
    AlignmentSegment,
    SegmentMatch,
    match_transcript_to_segments,
)
from app.services.alignment.auto_alignment.transcription import TranscriptChunk, normalize_text
from app.services.alignment.anchor_service import list_book_anchors


@pytest.fixture
def db_session() -> Session:
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def sample_alignment_book(db_session: Session) -> tuple[Book, AudioAsset, list[TextSegment]]:
    with tempfile.TemporaryDirectory() as temp_dir:
        audio_path = Path(temp_dir) / "sample.mp3"
        audio_path.write_bytes(b"fake audio")

        book = Book(id="book-align", title="Aligned Book")
        db_session.add(book)

        chapter = Chapter(
            id="chapter-1",
            book_id=book.id,
            title="Chapter 1",
            order_index=0,
            start_locator="page:1",
            end_locator="page:2",
        )
        db_session.add(chapter)

        segments = [
            TextSegment(
                id="seg-a",
                book_id=book.id,
                chapter_id=chapter.id,
                segment_type="paragraph",
                content="The quick brown fox jumps over the lazy dog.",
                order_index=0,
                start_locator="page:1#p:0",
                end_locator="page:1#p:0",
            ),
            TextSegment(
                id="seg-b",
                book_id=book.id,
                chapter_id=chapter.id,
                segment_type="paragraph",
                content="Then the narrator continues into the second line.",
                order_index=1,
                start_locator="page:1#p:1",
                end_locator="page:1#p:1",
            ),
        ]
        for segment in segments:
            db_session.add(segment)

        audio = AudioAsset(
            id="audio-align",
            book_id=book.id,
            audio_path=str(audio_path),
            filename="sample.mp3",
            duration_seconds=60,
        )
        db_session.add(audio)
        db_session.commit()

        yield book, audio, segments


def test_normalize_text_strips_punctuation_and_whitespace() -> None:
    assert normalize_text(" Hello,\nWORLD!!  ") == "hello world"


def test_match_transcript_to_segments_prefers_ordered_matches() -> None:
    segments = [
        AlignmentSegment(id="seg-1", order_index=0, text="First paragraph", normalized_text="first paragraph"),
        AlignmentSegment(id="seg-2", order_index=1, text="Second paragraph", normalized_text="second paragraph"),
    ]
    transcript_chunks = [
        TranscriptChunk(text="First paragraph", start=0.0, end=1.0, normalized_text="first paragraph"),
        TranscriptChunk(text="Second paragraph", start=1.1, end=2.0, normalized_text="second paragraph"),
    ]

    result = match_transcript_to_segments(segments, transcript_chunks, similarity_threshold=0.5)

    assert len(result.matches) == 2
    assert result.matches[0].segment_id == "seg-1"
    assert result.matches[0].start_time_seconds == 0.0
    assert result.matches[1].segment_id == "seg-2"
    assert result.unmatched_segment_ids == []


def test_generate_anchor_payloads_skips_existing_and_low_confidence() -> None:
    matches = [
        SegmentMatch(
            segment_id="seg-1",
            chunk_start_index=0,
            chunk_end_index=0,
            transcript_text="first paragraph",
            transcript_normalized_text="first paragraph",
            start_time_seconds=0.0,
            end_time_seconds=1.0,
            similarity=0.9,
            coverage=0.9,
        ),
        SegmentMatch(
            segment_id="seg-2",
            chunk_start_index=1,
            chunk_end_index=1,
            transcript_text="weak paragraph",
            transcript_normalized_text="weak paragraph",
            start_time_seconds=1.1,
            end_time_seconds=2.0,
            similarity=0.6,
            coverage=0.4,
        ),
    ]

    result = generate_anchor_payloads(
        matches,
        audio_asset_id="audio-1",
        existing_segment_ids={"seg-1"},
        confidence_threshold=0.5,
    )

    assert result.anchors == []
    assert result.skipped_existing_segment_ids == ["seg-1"]
    assert result.low_confidence_segment_ids == ["seg-2"]


def test_run_alignment_pipeline_persists_generated_anchors(db_session: Session, sample_alignment_book) -> None:
    book, audio, segments = sample_alignment_book

    def fake_transcribe(_: str) -> list[TranscriptChunk]:
        return [
            TranscriptChunk(
                text="The quick brown fox jumps over the lazy dog",
                start=0.0,
                end=3.0,
                normalized_text="the quick brown fox jumps over the lazy dog",
            ),
            TranscriptChunk(
                text="Then the narrator continues into the second line",
                start=3.1,
                end=6.0,
                normalized_text="then the narrator continues into the second line",
            ),
        ]

    summary = run_alignment_pipeline(
        db_session,
        book_id=book.id,
        audio_asset_id=audio.id,
        transcribe_fn=fake_transcribe,
    )

    anchors = list_book_anchors(db_session, book.id)

    assert summary["anchors_created"] == 2
    assert summary["segments_unmatched"] == 0
    assert len(anchors) == 2
    assert anchors[0].segment_id == segments[0].id
    assert anchors[1].segment_id == segments[1].id
