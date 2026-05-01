# Phase 4: Alignment Prep

## Summary

Phase 4 adds deterministic text segmentation and locator infrastructure for future audiobook-to-text synchronization work.

This phase does **not** implement:
- alignment algorithms
- timestamp generation
- read-along highlighting
- transcript generation
- sync editing

## What Was Built

### Backend

- Added `TextSegment` persistence with `paragraph` and `sentence` segment types
- Extended PDF and EPUB extraction to produce:
  - chapters
  - paragraphs
  - sentence splits using deterministic regex heuristics
- Added segment locators that match the reader:
  - PDF: `page:<n>#p:<i>` and `page:<n>#p:<i>#s:<j>`
  - EPUB: `<chapter-href>#p:<i>` and `<chapter-href>#p:<i>#s:<j>`
- Materialized segments in SQLite alongside chapters
- Added segment APIs:
  - `GET /books/{id}/segments`
  - `GET /books/{id}/segments/{chapterId}`

### Frontend

- Reader now loads segments when a book opens
- Reader state now carries:
  - `segments`
  - `segmentsByChapter`
  - `segmentIndexMap`
  - `segmentLocatorMap`
- EPUB paragraphs receive `data-segment-id` attributes for future sync/highlighting work
- PDF reader now keeps page-to-segment locator metadata loaded and attached to the rendered page containers

## Files Touched

### Backend

- `apps/backend/app/models/book.py`
- `apps/backend/app/models/chapter.py`
- `apps/backend/app/models/__init__.py`
- `apps/backend/app/models/text_segment.py`
- `apps/backend/app/schemas/reader.py`
- `apps/backend/app/schemas/__init__.py`
- `apps/backend/app/api/routes/reader.py`
- `apps/backend/app/services/reading/types.py`
- `apps/backend/app/services/reading/segmentation.py`
- `apps/backend/app/services/reading/service.py`
- `apps/backend/app/services/reading/segments.py`
- `apps/backend/app/services/pdf/pdf_extractor.py`
- `apps/backend/app/services/epub/epub_parser.py`
- `apps/backend/tests/test_pdf_extractor.py`
- `apps/backend/tests/test_epub_parser.py`

### Frontend

- `apps/desktop/features/reader/types.ts`
- `apps/desktop/features/reader/segment-utils.ts`
- `apps/desktop/features/reader/components/pdf-reader-pane.tsx`
- `apps/desktop/features/reader/components/epub-reader-pane.tsx`

## Notes

- Paragraph segmentation is the primary stable unit for later alignment.
- Sentence segmentation is included as lightweight optional infrastructure.
- The system is deterministic and independent of audio.
- There were no earlier phase report files present to extend; this report starts the phase report history.

## Remaining Gaps

- No timestamps are attached to segments yet
- No alignment or confidence scoring yet
- No read-along highlighting yet
- PDF paragraph DOM mapping is still page-oriented because `react-pdf` does not expose reliable paragraph blocks

## Recommended Next Step

Phase 5 should introduce timing-anchor ingestion and alignment scaffolding:

- define timestamp anchor models
- attach anchors to `TextSegment`
- prepare manual override structures before full automatic alignment
