# Phase 6 Agent 2: Frontend Read-Along

## Goal
Implement a calm, playback-aware read-along experience in the frontend reader so audio time can activate segments, highlight text, auto-follow the reading position, and allow segment click-to-seek where the DOM supports it.

## System State Before Work
The reader already loaded segments and timing anchors, stored local lookup maps, and stamped `data-segment-id`, `data-anchor-start`, and `data-anchor-end` metadata into EPUB and PDF reader surfaces. There was no playback-driven highlighting or auto-follow behavior yet.

## Implementation Summary
Added a lightweight read-along controller, a minimal in-reader audio transport, playback-driven active segment resolution, subtle segment highlighting, follow-audio auto-scroll, and EPUB segment click-to-seek. The implementation avoids per-tick full-reader React churn by resolving playback updates locally and only updating React when the active segment actually changes.

## Frontend Changes
- Added `useReadAlongController` for local audio playback, anchor lookup, active segment resolution, manual-scroll pause tracking, and follow-audio state.
- Updated `ReaderClient` to load audio assets from the existing library detail endpoint and connect playback to the reader panes.
- Added minimal reader audio controls for play/pause, seek, and follow-audio toggle without redesigning the reader.
- Updated EPUB reader behavior to:
  - highlight the active segment
  - smooth-scroll it into view when appropriate
  - seek audio when an anchored segment is clicked
- Updated PDF reader behavior to:
  - resolve the active segment to the best available page container
  - highlight the active page region subtly
  - smooth-scroll that page into view when needed
- Added restrained read-along styling in global CSS for non-iframe reader DOM.

## New Utilities / Hooks
- `apps/desktop/features/reader/use-read-along-controller.ts`
- `filterAnchorsForAudioAsset()`
- `findFirstAnchorForSegment()`

## Files Created
- `apps/desktop/features/reader/use-read-along-controller.ts`
- `apps/desktop/features/reader/components/reader-audio-controls.tsx`
- `doc/phases/phase-6-agent-2-frontend-readalong.md`

## Files Modified
- `apps/desktop/features/reader/reader-client.tsx`
- `apps/desktop/features/reader/segment-utils.ts`
- `apps/desktop/features/reader/types.ts`
- `apps/desktop/features/reader/components/pdf-reader-pane.tsx`
- `apps/desktop/features/reader/components/epub-reader-pane.tsx`
- `apps/desktop/app/globals.css`
- `doc/cursor.md`

## DOM Highlight Strategy
- EPUB: imperatively sets `data-readalong-active="true"` on actual segment-tagged block elements inside the EPUB iframe and injects a tiny stylesheet into the iframe document.
- PDF: imperatively sets `data-readalong-active="true"` on the best matching page container using existing page-to-segment metadata; exact paragraph highlighting is still not possible with the current `react-pdf` surface.
- Existing `data-segment-id`, `data-anchor-start`, and `data-anchor-end` metadata remain the bridge for future sync refinement.

## Auto-Scroll Strategy
- Auto-follow runs only when the active segment changes, not on every playback tick.
- The controller pauses follow temporarily after recent manual wheel, pointer, touch, or keyboard interaction.
- Scroll only occurs if the active target is outside a comfortable viewport band.
- Scrolling uses smooth behavior and avoids aggressive snapping.

## Known Limitations
- EPUB provides the best read-along experience because the rendered DOM is semantic enough for real segment targeting and click-to-seek.
- PDF remains page-oriented: this phase highlights and follows the relevant page container rather than pretending to know the exact visible paragraph location.
- Audio asset URLs are derived on the frontend from stored `audio_path` values by mapping storage paths to the backend `/storage/...` mount.
- There is still no automatic alignment generation, transcript UI, or sync editor logic in this phase.

## Testing Status
- Editor lint checks on touched frontend files passed.
- Full package manager checks were not run in-shell because `node`/`npm` are unavailable on `PATH` in this environment.

## Resulting Capabilities
- Audio playback can now activate synced reader segments from local anchor data.
- The reader highlights the active synced location in a restrained way.
- The reader can auto-follow playback without aggressively fighting manual reader interaction.
- EPUB segments with anchor metadata can seek audio on click.
- PDF read-along works gracefully at page-level with future-ready hook points.

## Handoff Notes for Next Phase
- Improve PDF precision only if a more reliable text-to-page DOM bridge is introduced.
- If a shared audio player/store is added later, swap the local controller transport while keeping the current anchor-resolution logic.
- Keep future sync visuals additive and restrained so the reading-first interface remains intact.
