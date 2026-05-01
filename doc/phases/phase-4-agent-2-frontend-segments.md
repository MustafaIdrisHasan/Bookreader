# Phase 4 Agent 2: Frontend Segment Preparation

## Goal
Prepare the frontend reader to load, store, and reference structured text segments for future text/audio synchronization without changing the visible reading experience.

## System State Before Work
The desktop frontend already had a dedicated PDF and EPUB reader with chapter navigation, reading progress persistence, and calm reading-first styling. The reader was not yet aware of backend-provided structured text segments.

## Implementation Summary
Added a segment-aware reader state model, optional segment API fetching, normalization utilities, and invisible DOM metadata for rendered reading content. Existing reading behavior remains intact when segment data is missing or unavailable.

## Frontend Changes
- Extended reader types with `ReaderSegment`, `ReaderSegmentState`, and chapter segment metadata.
- Added `segment-utils.ts` to normalize segment payloads and build `segmentsByChapter`, `segmentIndexMap`, and `segmentLocatorMap`.
- Updated `ReaderClient` to fetch book-level and chapter-level segment data non-blockingly on open.
- Updated `ChapterSidebar` to carry chapter-to-segment metadata through data attributes.
- Updated `PDFReaderPane` to attach stable segment metadata to page containers and hidden semantic segment nodes.
- Updated `EPUBReaderPane` to tag rendered block elements with `data-segment-id` and related attributes after relocation/render.

## API Client Changes
- Added `apiOptional()` in `apps/desktop/lib/api.ts` for resilient optional frontend fetches.
- Reader now attempts:
  - `GET /books/{id}/segments`
  - `GET /books/{id}/segments/{chapterId}` for chapters not covered by the book-level payload

## Files Created
- `apps/desktop/features/reader/segment-utils.ts`
- `doc/phases/phase-4-agent-2-frontend-segments.md`

## Files Modified
- `apps/desktop/features/reader/types.ts`
- `apps/desktop/features/reader/reader-client.tsx`
- `apps/desktop/features/reader/components/chapter-sidebar.tsx`
- `apps/desktop/features/reader/components/pdf-reader-pane.tsx`
- `apps/desktop/features/reader/components/epub-reader-pane.tsx`
- `apps/desktop/lib/api.ts`
- `doc/cursor.md`

## Architectural Notes
- Segment loading is best-effort and does not block reader startup.
- Segment state is intentionally simple and centered on future lookup needs.
- Segment DOM metadata is invisible infrastructure only; no highlighting or sync UI was introduced.

## Known Limitations
- PDF pages currently expose stable segment metadata adjacent to rendered pages rather than mapping every visible PDF text span exactly.
- EPUB block tagging uses chapter order and rendered block order, which is suitable for preparation but not yet a final sync strategy.
- No audio alignment, read-along, transcript, or sync editing logic is included in this phase.

## Testing Status
- Editor lint check on touched frontend files passed.
- Full package manager checks were not run in-shell because `node`/`npm` are unavailable on `PATH` in this environment.

## Resulting Capabilities
- The frontend can fetch and store structured reader segments per book and per chapter.
- The reader can answer segment ordering, chapter membership, and locator-based lookup questions through state.
- Rendered reader surfaces now expose stable segment identifiers for future sync and highlighting work.

## Handoff Notes for Next Phase
- Use `segmentIndexMap` and `segmentLocatorMap` as the base for timestamp-to-segment navigation.
- Replace approximate PDF/EPUB DOM tagging with richer mapping only when sync behavior is implemented.
- Keep future sync UI additive so the current calm reading surface remains intact.
