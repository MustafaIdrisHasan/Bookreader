"""Tests for Phase 5 anchor service: creation, listing, lookup by time."""
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.db.base import Base
from app.models.audio_asset import AudioAsset
from app.models.book import Book
from app.models.chapter import Chapter
from app.models.text_segment import TextSegment
from app.schemas.alignment import SegmentTimingAnchorCreate, SegmentTimingAnchorUpdate
from app.services.alignment.anchor_service import (
    attach_anchor,
    bulk_ingest_anchors,
    delete_anchor,
    find_nearest_segment_by_locator,
    find_segment_by_time,
    get_segments_between_times,
    list_book_anchors,
    list_chapter_anchors,
    update_anchor,
)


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
def sample_book_with_segments(db_session: Session) -> tuple[Book, Chapter, TextSegment, TextSegment, AudioAsset]:
    book = Book(id="book-1", title="Test Book")
    db_session.add(book)

    chapter = Chapter(
        id="ch-1",
        book_id=book.id,
        title="Chapter 1",
        order_index=0,
        start_locator="page:1",
        end_locator="page:1",
    )
    db_session.add(chapter)

    seg1 = TextSegment(
        id="seg-1",
        book_id=book.id,
        chapter_id=chapter.id,
        segment_type="paragraph",
        content="First paragraph.",
        order_index=0,
        start_locator="page:1#p:0",
        end_locator="page:1#p:0",
    )
    seg2 = TextSegment(
        id="seg-2",
        book_id=book.id,
        chapter_id=chapter.id,
        segment_type="paragraph",
        content="Second paragraph.",
        order_index=1,
        start_locator="page:1#p:1",
        end_locator="page:1#p:1",
    )
    db_session.add(seg1)
    db_session.add(seg2)

    audio = AudioAsset(
        id="audio-1",
        book_id=book.id,
        audio_path="/storage/audio/sample.mp3",
        filename="sample.mp3",
    )
    db_session.add(audio)

    db_session.commit()
    db_session.refresh(book)
    db_session.refresh(chapter)
    db_session.refresh(seg1)
    db_session.refresh(seg2)
    db_session.refresh(audio)

    return book, chapter, seg1, seg2, audio


def test_attach_anchor_creates_anchor(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, _, audio = sample_book_with_segments
    payload = SegmentTimingAnchorCreate(
        segment_id=seg1.id,
        audio_asset_id=audio.id,
        start_time_seconds=10.0,
        end_time_seconds=15.0,
        confidence_score=0.95,
        source_type="manual",
    )

    anchor = attach_anchor(db_session, book.id, payload)

    assert anchor.id
    assert anchor.book_id == book.id
    assert anchor.segment_id == seg1.id
    assert anchor.audio_asset_id == audio.id
    assert anchor.start_time_seconds == 10.0
    assert anchor.end_time_seconds == 15.0
    assert anchor.confidence_score == 0.95
    assert anchor.source_type == "manual"


def test_attach_anchor_with_null_end_time(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, _, audio = sample_book_with_segments
    payload = SegmentTimingAnchorCreate(
        segment_id=seg1.id,
        audio_asset_id=audio.id,
        start_time_seconds=5.0,
        end_time_seconds=None,
        source_type="auto",
    )

    anchor = attach_anchor(db_session, book.id, payload)

    assert anchor.start_time_seconds == 5.0
    assert anchor.end_time_seconds is None


def test_attach_anchor_rejects_invalid_segment(db_session: Session, sample_book_with_segments) -> None:
    book, _, _, _, audio = sample_book_with_segments
    payload = SegmentTimingAnchorCreate(
        segment_id="nonexistent-segment",
        audio_asset_id=audio.id,
        start_time_seconds=0.0,
        source_type="manual",
    )

    with pytest.raises(ValueError, match="segment_id does not belong"):
        attach_anchor(db_session, book.id, payload)


def test_attach_anchor_rejects_invalid_audio_asset(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, _, _ = sample_book_with_segments
    payload = SegmentTimingAnchorCreate(
        segment_id=seg1.id,
        audio_asset_id="nonexistent-audio",
        start_time_seconds=0.0,
        source_type="manual",
    )

    with pytest.raises(ValueError, match="audio_asset_id does not belong"):
        attach_anchor(db_session, book.id, payload)


def test_list_book_anchors_returns_sorted_by_time(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, seg2, audio = sample_book_with_segments
    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg2.id, audio_asset_id=audio.id, start_time_seconds=20.0, source_type="manual"))
    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg1.id, audio_asset_id=audio.id, start_time_seconds=10.0, source_type="manual"))

    anchors = list_book_anchors(db_session, book.id)

    assert len(anchors) == 2
    assert anchors[0].start_time_seconds == 10.0
    assert anchors[0].segment_id == seg1.id
    assert anchors[1].start_time_seconds == 20.0
    assert anchors[1].segment_id == seg2.id
    assert anchors[0].segment is not None
    assert anchors[0].segment.id == seg1.id


def test_list_chapter_anchors_filters_by_chapter(db_session: Session, sample_book_with_segments) -> None:
    book, chapter, seg1, seg2, audio = sample_book_with_segments
    ch2 = Chapter(id="ch-2", book_id=book.id, title="Chapter 2", order_index=1, start_locator="page:2", end_locator="page:2")
    db_session.add(ch2)
    seg3 = TextSegment(id="seg-3", book_id=book.id, chapter_id=ch2.id, segment_type="paragraph", content="Ch2 p.", order_index=0, start_locator="page:2#p:0", end_locator="page:2#p:0")
    db_session.add(seg3)
    db_session.commit()

    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg1.id, audio_asset_id=audio.id, start_time_seconds=10.0, source_type="manual"))
    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg3.id, audio_asset_id=audio.id, start_time_seconds=50.0, source_type="manual"))

    chapter_anchors = list_chapter_anchors(db_session, book.id, chapter.id)
    assert len(chapter_anchors) == 1
    assert chapter_anchors[0].segment_id == seg1.id


def test_find_segment_by_time_within_range(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, seg2, audio = sample_book_with_segments
    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg1.id, audio_asset_id=audio.id, start_time_seconds=10.0, end_time_seconds=20.0, source_type="manual"))
    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg2.id, audio_asset_id=audio.id, start_time_seconds=20.0, end_time_seconds=30.0, source_type="manual"))

    result = find_segment_by_time(db_session, book.id, audio.id, 15.0)
    assert result is not None
    assert result.segment_id == seg1.id
    assert result.start_time_seconds == 10.0


def test_find_segment_by_time_at_boundary(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, seg2, audio = sample_book_with_segments
    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg1.id, audio_asset_id=audio.id, start_time_seconds=10.0, end_time_seconds=20.0, source_type="manual"))
    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg2.id, audio_asset_id=audio.id, start_time_seconds=25.0, end_time_seconds=35.0, source_type="manual"))

    result = find_segment_by_time(db_session, book.id, audio.id, 22.0)
    assert result is not None
    assert result.segment_id == seg2.id


def test_find_segment_by_time_null_end_treats_as_point(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, _, audio = sample_book_with_segments
    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg1.id, audio_asset_id=audio.id, start_time_seconds=10.0, end_time_seconds=None, source_type="manual"))

    result = find_segment_by_time(db_session, book.id, audio.id, 10.0)
    assert result is not None
    assert result.segment_id == seg1.id


def test_get_segments_between_times(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, seg2, audio = sample_book_with_segments
    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg1.id, audio_asset_id=audio.id, start_time_seconds=10.0, end_time_seconds=20.0, source_type="manual"))
    attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg2.id, audio_asset_id=audio.id, start_time_seconds=25.0, end_time_seconds=35.0, source_type="manual"))

    results = get_segments_between_times(db_session, book.id, audio.id, 12.0, 30.0)
    assert len(results) == 2


def test_bulk_ingest_anchors(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, seg2, audio = sample_book_with_segments
    payloads = [
        SegmentTimingAnchorCreate(segment_id=seg1.id, audio_asset_id=audio.id, start_time_seconds=0.0, source_type="manual"),
        SegmentTimingAnchorCreate(segment_id=seg2.id, audio_asset_id=audio.id, start_time_seconds=10.0, source_type="manual"),
    ]

    anchors = bulk_ingest_anchors(db_session, book.id, payloads)

    assert len(anchors) == 2
    anchors_list = list_book_anchors(db_session, book.id)
    assert len(anchors_list) == 2


def test_update_anchor(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, _, audio = sample_book_with_segments
    anchor = attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg1.id, audio_asset_id=audio.id, start_time_seconds=10.0, source_type="manual"))

    updated = update_anchor(db_session, anchor.id, SegmentTimingAnchorUpdate(start_time_seconds=12.0, end_time_seconds=18.0))

    assert updated is not None
    assert updated.start_time_seconds == 12.0
    assert updated.end_time_seconds == 18.0


def test_attach_anchor_rejects_overlap_with_same_segment(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, _, audio = sample_book_with_segments
    attach_anchor(
        db_session,
        book.id,
        SegmentTimingAnchorCreate(
            segment_id=seg1.id,
            audio_asset_id=audio.id,
            start_time_seconds=10.0,
            end_time_seconds=20.0,
            source_type="manual",
        ),
    )

    with pytest.raises(ValueError, match="anchors cannot overlap within the same segment"):
        attach_anchor(
            db_session,
            book.id,
            SegmentTimingAnchorCreate(
                segment_id=seg1.id,
                audio_asset_id=audio.id,
                start_time_seconds=15.0,
                end_time_seconds=25.0,
                source_type="manual",
            ),
        )


def test_update_anchor_rejects_overlap_with_same_segment(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, _, audio = sample_book_with_segments
    first = attach_anchor(
        db_session,
        book.id,
        SegmentTimingAnchorCreate(
            segment_id=seg1.id,
            audio_asset_id=audio.id,
            start_time_seconds=0.0,
            end_time_seconds=5.0,
            source_type="manual",
        ),
    )
    second = attach_anchor(
        db_session,
        book.id,
        SegmentTimingAnchorCreate(
            segment_id=seg1.id,
            audio_asset_id=audio.id,
            start_time_seconds=8.0,
            end_time_seconds=12.0,
            source_type="manual",
        ),
    )

    with pytest.raises(ValueError, match="anchors cannot overlap within the same segment"):
        update_anchor(db_session, second.id, SegmentTimingAnchorUpdate(start_time_seconds=4.0, end_time_seconds=9.0))

    refreshed = update_anchor(db_session, first.id, SegmentTimingAnchorUpdate(start_time_seconds=0.5, end_time_seconds=4.5))
    assert refreshed is not None
    assert refreshed.start_time_seconds == 0.5


def test_delete_anchor(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, _, audio = sample_book_with_segments
    anchor = attach_anchor(db_session, book.id, SegmentTimingAnchorCreate(segment_id=seg1.id, audio_asset_id=audio.id, start_time_seconds=10.0, source_type="manual"))

    deleted = delete_anchor(db_session, anchor.id)
    assert deleted is True

    anchors = list_book_anchors(db_session, book.id)
    assert len(anchors) == 0


def test_find_nearest_segment_by_locator_pdf(db_session: Session, sample_book_with_segments) -> None:
    book, _, seg1, seg2, _ = sample_book_with_segments

    found = find_nearest_segment_by_locator(db_session, book.id, "page:1#p:0")
    assert found is not None
    assert found.id == seg1.id

    found = find_nearest_segment_by_locator(db_session, book.id, "page:1#p:1")
    assert found is not None
    assert found.id == seg2.id


def test_find_nearest_segment_by_locator_returns_none_for_unknown(db_session: Session, sample_book_with_segments) -> None:
    book, _, _, _, _ = sample_book_with_segments

    found = find_nearest_segment_by_locator(db_session, book.id, "invalid-locator")
    assert found is None
