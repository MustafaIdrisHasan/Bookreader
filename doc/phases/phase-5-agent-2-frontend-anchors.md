# Phase 5 Agent 2: Frontend Anchor Awareness

## Goal
Prepare the frontend reader to load timing anchors, keep them in reader state, and expose anchor metadata in the DOM without introducing visible sync UI.

## System State Before Work
The reader already loaded structured text segments, stored segment lookup maps, and exposed `data-segment-id` metadata in EPUB and PDF reader surfaces. There was no anchor-aware state or timestamp lookup layer yet.

## Implementation Summary
Added anchor types, optional anchor loading, anchor lookup state, timestamp helper utilities, and invisible `data-anchor-start` / `data-anchor-end` metadata on segment-backed DOM nodes. Existing reading behavior remains unchanged if anchors are missing.

## Frontend Changes
- Extended reader types with `ReaderAnchor`, `ReaderAnchorResponse`, and `ReaderAnchorState`.
- Added anchor normalization and lookup utilities in `segment-utils.ts`.
- Updated `ReaderClient` to fetch `GET /books/{id}/anchors` non-blockingly when a book opens.
- Stored anchors in reader state as:
  - `anchors`
  - `anchorsBySegment`
  - `anchorsByTime`
- Updated EPUB and PDF reader infrastructure to stamp anchor timing metadata alongside existing segment ids.

## API Client Changes
- No new API client file changes were required.
- The reader now optionally requests `GET /books/{id}/anchors` using the existing resilient optional fetch helper.

## Files Created
- `doc/phases/phase-5-agent-2-frontend-anchors.md`

## Files Modified
- `apps/desktop/features/reader/types.ts`
- `apps/desktop/features/reader/segment-utils.ts`
- `apps/desktop/features/reader/reader-client.tsx`
- `apps/desktop/features/reader/components/pdf-reader-pane.tsx`
- `apps/desktop/features/reader/components/epub-reader-pane.tsx`
- `doc/cursor.md`

## Architectural Notes
- Anchor loading is optional and does not block reader startup.
- Segment-to-anchor lookup is O(1) through `anchorsBySegment`.
- Timestamp lookup uses the sorted `anchorsByTime` array and helper functions for later sync engine work.
- No visual sync behavior was introduced in this phase.

## Known Limitations
- PDF timing metadata is attached to hidden segment nodes associated with each page, not to native PDF text spans.
- EPUB timing metadata follows the current segment-to-block mapping strategy from Phase 4.
- No automatic alignment, read-along highlighting, or transcript UI is included.

## Testing Status
- Editor lint check on touched frontend files passed.
- Full package manager checks were not run in-shell because `node`/`npm` are unavailable on `PATH` in this environment.

## Resulting Capabilities
- The frontend can load and store timing anchors per book.
- The reader can resolve likely anchors and segment ids from timestamps.
- Segment-backed DOM nodes are ready for future sync highlighting via timing metadata.

## Handoff Notes for Next Phase
- Use `findAnchorByTime()`, `findSegmentForTimestamp()`, and `findNextSegmentAnchor()` as the base for sync playback state.
- Keep visual highlighting separate from anchor ingestion so the reading surface stays unchanged until sync UX is explicitly implemented.
