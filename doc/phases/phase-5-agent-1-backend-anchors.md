# Phase 5: Agent 1 Backend Anchors

## Summary

Phase 5 adds deterministic timing-anchor infrastructure so audio timestamps can attach to text segments.

This phase does **not** implement:
- automatic alignment
- ML models
- Whisper transcription
- read-along highlighting

## What Was Built

### Model

Added `SegmentTimingAnchor` with:
- `id`
- `book_id`
- `audio_asset_id`
- `segment_id`
- `start_time_seconds`
- `end_time_seconds`
- `confidence_score`
- `source_type`

Multiple anchors per segment are supported so later phases can store paragraph- and sentence-level anchors side by side.

### Services

Added `services/alignment/anchor_service.py` for:
- creating anchors
- bulk ingesting anchors
- updating anchors
- deleting anchors
- listing anchors by book
- listing anchors by chapter
- helper lookups:
  - `find_nearest_segment_by_locator()`
  - `find_segment_by_time()`
  - `get_segments_between_times()`

### API

Added:
- `GET /books/{id}/anchors`
- `GET /books/{id}/anchors/{chapterId}`
- `POST /books/{id}/anchors`
- `PATCH /anchors/{anchorId}`
- `DELETE /anchors/{anchorId}`

`POST /books/{id}/anchors` supports both:
- single anchor payloads
- bulk ingest via `{"anchors": [...]}` payloads

## Files Touched

- `apps/backend/app/models/book.py`
- `apps/backend/app/models/audio_asset.py`
- `apps/backend/app/models/text_segment.py`
- `apps/backend/app/models/__init__.py`
- `apps/backend/app/models/segment_timing_anchor.py`
- `apps/backend/app/schemas/__init__.py`
- `apps/backend/app/schemas/alignment.py`
- `apps/backend/app/api/routes/__init__.py`
- `apps/backend/app/api/routes/anchors.py`
- `apps/backend/app/main.py`
- `apps/backend/app/services/alignment/__init__.py`
- `apps/backend/app/services/alignment/anchor_service.py`
- `doc/phases/phase-5-agent-1-backend-anchors.md`
- `doc/cursor.md`

## Notes

- The repo still uses SQLAlchemy `create_all()` on startup instead of Alembic migrations.
- The new anchor table is therefore created automatically when the backend starts.
- Helper functions are deterministic and offline-first.
- No new heavy dependencies were introduced.

## Remaining Gaps

- No automatic alignment pipeline yet
- No playback-driven anchor ingestion yet
- No manual anchor review workflow yet
- No confidence calibration or anchor conflict resolution yet

## Recommended Next Backend Step

Build the next backend layer that consumes these anchors:

- playback-aware sync navigation queries
- manual override/update workflows
- future alignment-engine ingestion endpoints built on top of `SegmentTimingAnchor`
