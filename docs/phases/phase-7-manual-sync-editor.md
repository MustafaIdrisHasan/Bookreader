# Phase 7: Manual Sync Editor

## Editor Architecture

Phase 7 adds a dedicated sync editing layer under `apps/desktop/features/sync-editor/` without redesigning the reader system.

The editor is composed of:

- `SyncEditorPage.tsx`
  - loads the editor shell
  - lets the user choose a book and audio asset
  - renders the audio player, timeline, segment list, and controls
- `use-anchor-editor.ts`
  - fetches book details, segments, and anchors
  - tracks selected segment and selected anchor
  - owns local editable anchor state
  - seeks audio imperatively
  - creates, updates, and deletes anchors through the backend
- `AnchorTimeline.tsx`
  - renders anchor markers against audio duration
  - supports marker selection
  - supports drag-to-adjust start time with audio preview
- `SegmentList.tsx`
  - shows segments in reading order
  - shows the current anchor timing per segment
  - selects the segment or its anchor on click
- `AnchorControls.tsx`
  - edits start and end times
  - jumps to anchor position
  - saves changes
  - creates and deletes anchors
- `anchor-editor-utils.ts`
  - formatting, clamping, validation, and audio URL helpers

## Files Created

- `apps/desktop/features/sync-editor/SyncEditorPage.tsx`
- `apps/desktop/features/sync-editor/AnchorTimeline.tsx`
- `apps/desktop/features/sync-editor/SegmentList.tsx`
- `apps/desktop/features/sync-editor/AnchorControls.tsx`
- `apps/desktop/features/sync-editor/use-anchor-editor.ts`
- `apps/desktop/features/sync-editor/anchor-editor-utils.ts`
- `docs/phases/phase-7-manual-sync-editor.md`

## Backend Changes

Minimal backend changes were added to support the editor workflow cleanly:

- Added `POST /anchors` in `apps/backend/app/api/routes/anchors.py` for single-anchor creation
- Added overlap validation in `apps/backend/app/services/alignment/anchor_service.py`
  - anchors for the same segment and audio asset cannot overlap
- Added backend tests in `apps/backend/tests/test_anchor_service.py` for overlap validation on create and update

No schema changes were made.

## UI Capabilities

The Phase 7 editor can now:

- view anchors for a selected book
- select anchors from a timeline
- select segments from a reading-order list
- adjust anchor start time by dragging timeline markers
- edit anchor start and end time in control inputs
- create new anchors for the selected segment
- delete anchors
- jump audio playback to the selected anchor
- persist anchor changes to the backend

The layout follows the requested structure:

- audio player + anchor timeline on top
- segment list on the left
- anchor controls on the right

## Validation

The editor validates:

- selected segment exists
- `start_time <= end_time`
- times stay within audio duration when duration is known
- anchors do not overlap within the same segment and audio asset

Invalid edits show UI feedback and block saving.

## Limitations

- The editor currently uses paragraph-level segments only, matching the stable sync unit introduced in earlier phases.
- No waveform visualization is included yet.
- Audio transport is editor-scoped rather than shared with the reader player.
- Backend tests were extended, but automated frontend tests were not added because the desktop app still has no configured frontend test framework.
- I could not run backend tests in this shell because Python is not available on `PATH` in this environment.
