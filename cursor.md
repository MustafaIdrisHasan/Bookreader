# BookSync Project Context

## What It Is

BookSync is a desktop-first, local-first reading application for PDF, EPUB, and audiobooks. It should feel like a believable consumer desktop product, not a dashboard. Quality bar: Kindle, Apple Books, Audible, Notion.

## Product Rules

- Desktop-first and local-first
- Reading must work offline
- EPUB is the preferred text source when available
- PDF remains important for page-accurate reading
- Transcription is fallback-only when audio is the only source
- Manual sync correction must always exist in later phases
- UI should stay calm, premium, restrained, and typography-first
- Backend code should be modular, explicit, and easy to debug

## Tech Stack

Tauri · Next.js App Router · TypeScript · Tailwind · FastAPI · SQLite

## Supported File Types

PDF, EPUB, MP3, M4A, WAV, AAC

## Product Modes

1. Text-only reading
2. Synced text + audio read-along
3. Audio-only transcript fallback

## Architecture Direction

- Frontend: desktop app shell, library-first UX, feature folders under `apps/desktop/features`
- Backend: thin FastAPI routes, service layer for business logic, SQLite persistence, local filesystem asset storage
- Storage: imported text assets in `storage/books`, audio in `storage/audio`, database at `storage/booksync.db`
- Matching: start with filename/title heuristics now, keep it understandable and extensible for later phases
- Reader/sync/transcription systems should build on top of the library foundation, not bypass it

## UI Direction

Editorial, premium, warm, reading-first. The visual system uses:
- Warm cream/sand backgrounds (`cream-100`: `#f5efe6`)
- Charcoal dark panels for sidebar and editing surfaces (`charcoal-900`: `#1c1c22`)
- Muted coral-red accents for primary actions and selected states (`coral-500`: `#c96b5b`)
- Georgia serif display headings + Inter body text
- Large rounded corners (20–28px) and warm-toned shadows

Avoid neon, glossy SaaS styling, heavy gradients, glassmorphism, fake AI widgets, and clutter.

## Current Progress

- [x] Repo scaffold
- [x] Frontend shell
- [x] Backend shell
- [x] Tauri scaffolded (dev window works; installer pending)
- [x] Library page
- [x] Import flow
- [x] Reader engine
- [x] PDF reader
- [x] EPUB reader
- [x] Audio player
- [x] File linking foundation
- [x] Text extraction
- [x] Timing anchor infrastructure
- [x] Alignment engine
- [x] Sync highlighting
- [x] Sync editor
- [x] Phase 9 polish and stability
- [x] Phase 9.5 visual refresh (cream/charcoal/coral design system)
- [x] Visual consistency audit — zero old style remnants, design reference created
- [x] Phase 10 desktop packaging (PyInstaller sidecar, static export, native dialogs, icons)

## Current State

Phase 10 desktop packaging is complete. The application can now be built as a distributable desktop binary. The FastAPI backend is packaged via PyInstaller and runs as a Tauri sidecar. The Next.js frontend uses `output: "export"` for static HTML/JS/CSS served by Tauri's webview. Native file dialogs replace the browser HTML input when running inside Tauri. Application icons have been generated for all platforms. Dynamic reader routes have been restructured to use query parameters for static export compatibility.

- Backend now has persistent `Book` and `AudioAsset` models in SQLite
- Library routes support list, detail, import, attach, audio listing, and delete
- Import service validates files, copies them into app-managed storage, creates/updates records, and returns match suggestions when confidence is medium
- Matching currently uses normalized title, base filename similarity, and directory hints when available
- Audio metadata is lightweight for now: format is inferred by extension, WAV duration is read directly, other formats use a clean placeholder path for later improvement
- Frontend library screen supports search, import, match confirmation, book grid, and a details modal
- Backend now extracts usable chapter/paragraph structures from PDF and EPUB sources
- Reader routes provide chapters, structured content, and persisted reading progress
- Frontend now has a dedicated reader session with chapter sidebar, top bar controls, continuous PDF reading, EPUB typography controls, and progress persistence
- Agent 2 Phase 4 frontend work added segment-aware reader state, optional segment loading, and invisible segment DOM metadata for future sync phases
- Agent 2 Phase 5 frontend work added anchor-aware reader state, optional timing anchor loading, and invisible anchor metadata on segment DOM nodes
- Agent 2 Phase 6 frontend work added playback-aware read-along behavior, subtle synced highlighting, auto-follow scrolling, and EPUB segment click-to-seek
- Phase 6 verification reviewed frontend read-along correctness, fixed EPUB multi-document metadata application, and confirmed the current implementation is safe to build on with known PDF precision limits
- Phase 7 added a manual sync editor for viewing, creating, adjusting, deleting, and jumping to anchors against paragraph-level text segments
- Phase 8 added automatic audio-text alignment using Whisper transcription, sequential segment matching, confidence-scored anchor generation, and a backend alignment endpoint
- Backend now supports `SegmentTimingAnchor` records that attach audio timestamps to text segments
- Anchor APIs exist for listing, creating, bulk ingesting, updating, and deleting timing anchors
- Alignment APIs now support running backend auto-alignment and persisting generated anchors through existing validation
- Backend helper functions now support locator-based and time-based segment lookup for future sync navigation
- Backend reading services now also exist in the cleaner `pdf/pdf_extractor.py`, `epub/epub_parser.py`, and `reading/` module layout
- Backend extraction coverage now includes simple PDF and EPUB parser tests
- End-to-end verification pass: confirmed all API field name mappings, fixed silent error swallowing in `api.ts`, added NaN guards, enforced `source_type: "manual"` on anchor edits, added "Auto-Align" trigger in sync editor, polished empty/error/success states throughout

## Completed Work

- Built the Phase 1 local library system
- Added SQLite persistence and startup initialization
- Added `Book` and `AudioAsset` models and response schemas
- Added import, attach, matching, and storage services
- Added desktop-style library UI with import dialog and book details modal
- Added local persistence documentation for database and imported assets
- Built the Phase 2 reading foundation
- Added `Chapter` and `ReadingProgress` models
- Added PDF and EPUB extraction services and persisted chapter records
- Added reading progress APIs and reader content APIs
- Refined the frontend reader into a dedicated reading surface instead of a dashboard-style shell
- Upgraded the PDF experience to continuous scrolling with visible page tracking, zoom, and page navigation
- Polished the EPUB experience with calmer typography, reflowable reading, chapter jumps, and font scaling
- Kept reading progress resume and persistence wired to the existing reader endpoints without backend changes
- Agent 2 prepared the frontend reader for future text/audio sync by adding structured segment state, resilient segment API loading, and hidden segment identifiers in reader rendering
- Agent 2 extended the frontend reader with timing-anchor state, timestamp lookup helpers, and hidden `data-anchor-start` / `data-anchor-end` metadata for future sync phases
- Agent 2 implemented the frontend read-along experience with lightweight playback-driven sync resolution, restrained highlighting, follow-audio scrolling, and minimal in-reader audio controls
- Verified Phase 6 frontend read-along behavior, fixed EPUB iframe coverage for segment metadata, and documented remaining limitations
- Built the Phase 7 manual sync editor UI and persistence flow
- Added a dedicated sync-editor module with timeline, segment list, control panel, and local editing hook
- Added minimal backend support for single-anchor creation and overlap validation
- Built the Phase 8 automatic alignment backend pipeline
- Added lazy Whisper transcription, order-aware segment matching, confidence-based anchor generation, and a CLI entry point for development runs
- Added an alignment route that stores generated anchors through the existing anchor service so the sync editor can review results immediately
- Completed end-to-end verification and polish: fixed API error surfacing, NaN input validation, source_type tracking, event listener churn in timeline, unstable callback deps; added Auto-Align button to sync editor, improved book-details modal, polished all empty/error/success states across library, reader, and sync editor
- Phase 9 product polish and packaging readiness: active sidebar nav with state, live-status settings page, sync status in audio controls, FastAPI lifespan migration, mutagen for MP3/M4A duration, split core/ML requirements, Tauri v2 scaffold (tauri.conf.json + Rust project), complete README rewrite, comprehensive SETUP.md
- Phase 9.5 visual refresh: implemented cohesive editorial design system (cream/charcoal/coral), restyled all 18 frontend files, added Tailwind design tokens, Inter font via next/font, Georgia serif headings, warm shadows, coral read-along highlight, charcoal sidebar + chapter nav + sync editor header
- Visual consistency audit: fixed PDF/EPUB reader panes (removed all slate/hardcoded-hex/cold-shadow remnants, updated EPUB inline read-along CSS to coral, updated EPUB theme colors to cream-50/charcoal-900), verified zero old style classes remain across entire frontend, verified all routes/imports/API wiring, created `docs/design/UI-REFERENCE.md` design system reference with saved mockup image
- Phase 10 desktop packaging: PyInstaller backend binary with hidden imports, Tauri sidecar launch with STORAGE_PATH env, static Next.js export with query-param reader routing, native file dialog integration, path-based import endpoint, application icons for all platforms
- Built the Phase 5 backend timing-anchor foundation
- Added `SegmentTimingAnchor` persistence and relationships to books, audio assets, and text segments
- Added anchor CRUD and bulk ingest APIs
- Added deterministic helper lookups for locator and time-based anchor navigation
- Refined the backend reading architecture to match the requested module layout
- Added backend tests for PDF and EPUB extraction
- Phase 5 verification: fixed frontend anchor normalization for backend field names (`start_time_seconds`, `end_time_seconds`, `confidence_score`), added anchor service tests, verified DOM metadata consistency

## Changed Files

### Phase 10 desktop packaging
- `apps/backend/run_backend.py` *(new)* — Uvicorn entrypoint for PyInstaller
- `apps/backend/booksync_backend.spec` *(new)* — PyInstaller spec with hidden imports
- `apps/backend/build_backend.py` *(new)* — Build helper script
- `apps/backend/app/api/routes/library.py` — Added `POST /library/import-path` endpoint
- `apps/backend/app/services/importers/service.py` — Added `import_paths()` for native path imports
- `apps/desktop/next.config.js` — Changed to `output: "export"` with `images: { unoptimized: true }`
- `apps/desktop/app/page.tsx` — Client-side redirect for static export
- `apps/desktop/app/(app)/reader/page.tsx` — Query-param reader routing
- `apps/desktop/app/(app)/reader/[bookId]/page.tsx` *(deleted)* — Replaced by query-param routing
- `apps/desktop/app/(app)/layout.tsx` — Updated reader detection, added Suspense boundary
- `apps/desktop/features/library/components/book-details-modal.tsx` — Reader link uses query param
- `apps/desktop/features/library/components/import-dialog.tsx` — Tauri native dialog + path-based import
- `apps/desktop/package.json` — Added `@tauri-apps/plugin-dialog`
- `apps/desktop/src-tauri/tauri.conf.json` — Added `externalBin` for sidecar
- `apps/desktop/src-tauri/Cargo.toml` — Added `tauri-plugin-dialog`
- `apps/desktop/src-tauri/src/lib.rs` — Sidecar launch + dialog plugin + STORAGE_PATH env
- `apps/desktop/src-tauri/capabilities/default.json` *(new)* — Tauri v2 permissions
- `apps/desktop/src-tauri/icons/*` *(new)* — Full icon set (ico, icns, png variants)

### Phase 9.5 visual refresh + consistency audit
- `apps/desktop/tailwind.config.ts` — design tokens (cream, charcoal, coral, shadows, fonts)
- `apps/desktop/app/globals.css` — base styles, coral read-along highlight, editorial scrollbar
- `apps/desktop/app/layout.tsx` — Inter font loading, cream body
- `apps/desktop/app/(app)/layout.tsx` — charcoal sidebar with coral active states
- `apps/desktop/app/(app)/reader/page.tsx` — coral empty state
- `apps/desktop/app/(app)/settings/page.tsx` — cream/coral settings
- `apps/desktop/features/library/library-client.tsx` — cream library
- `apps/desktop/features/library/components/book-card.tsx` — editorial cards
- `apps/desktop/features/library/components/book-details-modal.tsx` — coral modal
- `apps/desktop/features/library/components/import-dialog.tsx` — coral import
- `apps/desktop/features/reader/reader-client.tsx` — cream loading/error, control refactor
- `apps/desktop/features/reader/components/reader-layout.tsx` — cream surround
- `apps/desktop/features/reader/components/reader-header.tsx` — cream header
- `apps/desktop/features/reader/components/chapter-sidebar.tsx` — charcoal sidebar
- `apps/desktop/features/reader/components/reader-audio-controls.tsx` — coral controls
- `apps/desktop/features/reader/components/reading-progress-indicator.tsx` — coral bar
- `apps/desktop/features/reader/components/pdf-reader-pane.tsx` — cream bg, warm shadows, cream labels
- `apps/desktop/features/reader/components/epub-reader-pane.tsx` — cream bg, coral read-along highlight, cream-50/charcoal-900 theme
- `apps/desktop/features/sync-editor/SyncEditorPage.tsx` — charcoal header
- `apps/desktop/features/sync-editor/AnchorTimeline.tsx` — coral markers
- `apps/desktop/features/sync-editor/SegmentList.tsx` — cream table
- `apps/desktop/features/sync-editor/AnchorControls.tsx` — coral controls
- `docs/design/UI-REFERENCE.md` *(new)* — design system reference
- `docs/design/ui-reference.png` *(new)* — saved mockup image
- `docs/phases/phase-9-visual-refresh-and-run-readiness.md` *(new)*

### Phase 9 additions
- `apps/desktop/app/(app)/layout.tsx`
- `apps/desktop/app/(app)/settings/page.tsx`
- `apps/desktop/features/reader/components/reader-audio-controls.tsx`
- `apps/desktop/package.json`
- `apps/desktop/src-tauri/tauri.conf.json` *(new)*
- `apps/desktop/src-tauri/Cargo.toml` *(new)*
- `apps/desktop/src-tauri/src/lib.rs` *(new)*
- `apps/desktop/src-tauri/src/main.rs` *(new)*
- `apps/desktop/src-tauri/build.rs` *(new)*
- `apps/desktop/src-tauri/icons/README.md` *(new)*
- `apps/backend/app/main.py`
- `apps/backend/app/services/audio/metadata.py`
- `apps/backend/requirements.txt`
- `apps/backend/requirements-ml.txt` *(new)*
- `README.md`
- `docs/SETUP.md`
- `docs/phases/phase-9-polish-and-packaging.md` *(new)*

### Previous phases
- `apps/desktop/lib/api.ts`
- `apps/desktop/features/sync-editor/anchor-editor-utils.ts`
- `apps/desktop/features/sync-editor/use-anchor-editor.ts`
- `apps/desktop/features/sync-editor/SyncEditorPage.tsx`
- `apps/desktop/features/sync-editor/AnchorTimeline.tsx`
- `apps/desktop/features/sync-editor/SegmentList.tsx`
- `apps/desktop/app/(app)/reader/page.tsx`
- `apps/desktop/features/library/components/book-details-modal.tsx`
- `apps/backend/app/services/alignment/auto_alignment/alignment_pipeline.py`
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
- `apps/desktop/features/reader/segment-utils.ts`
- `apps/backend/tests/test_anchor_service.py`
- `docs/phases/phase-5-agent-1-backend-anchors.md`
- `docs/phases/phase-5-verification.md`
- `apps/desktop/features/reader/use-read-along-controller.ts`
- `apps/desktop/features/reader/components/reader-audio-controls.tsx`
- `apps/desktop/features/reader/reader-client.tsx`
- `apps/desktop/features/reader/segment-utils.ts`
- `apps/desktop/features/reader/types.ts`
- `apps/desktop/features/reader/components/pdf-reader-pane.tsx`
- `apps/desktop/features/reader/components/epub-reader-pane.tsx`
- `apps/desktop/app/globals.css`
- `docs/phases/phase-6-agent-2-frontend-readalong.md`
- `docs/phases/phase-6-verification.md`
- `apps/desktop/app/(app)/sync/page.tsx`
- `apps/desktop/features/sync-editor/SyncEditorPage.tsx`
- `apps/desktop/features/sync-editor/AnchorTimeline.tsx`
- `apps/desktop/features/sync-editor/SegmentList.tsx`
- `apps/desktop/features/sync-editor/AnchorControls.tsx`
- `apps/desktop/features/sync-editor/use-anchor-editor.ts`
- `apps/desktop/features/sync-editor/anchor-editor-utils.ts`
- `docs/phases/phase-7-manual-sync-editor.md`
- `apps/backend/app/api/routes/alignment.py`
- `apps/backend/app/services/alignment/__init__.py`
- `apps/backend/app/services/alignment/auto_alignment/__init__.py`
- `apps/backend/app/services/alignment/auto_alignment/transcription.py`
- `apps/backend/app/services/alignment/auto_alignment/text_matching.py`
- `apps/backend/app/services/alignment/auto_alignment/anchor_generation.py`
- `apps/backend/app/services/alignment/auto_alignment/aligner.py`
- `apps/backend/app/services/alignment/auto_alignment/alignment_pipeline.py`
- `apps/backend/app/schemas/alignment.py`
- `apps/backend/app/schemas/__init__.py`
- `apps/backend/app/api/routes/__init__.py`
- `apps/backend/app/main.py`
- `apps/backend/tests/test_auto_alignment.py`
- `apps/backend/scripts/run_alignment.py`
- `apps/backend/requirements.txt`
- `docs/phases/phase-8-automatic-alignment.md`
- `cursor.md`

## Files Created

- `apps/backend/run_backend.py`
- `apps/backend/booksync_backend.spec`
- `apps/backend/build_backend.py`
- `apps/desktop/src-tauri/capabilities/default.json`
- `docs/phases/phase-10-desktop-packaging.md`
- `apps/backend/app/models/segment_timing_anchor.py`
- `apps/backend/app/schemas/alignment.py`
- `apps/backend/app/api/routes/anchors.py`
- `apps/backend/app/services/alignment/anchor_service.py`
- `apps/backend/tests/test_anchor_service.py`
- `docs/phases/phase-5-agent-1-backend-anchors.md`
- `docs/phases/phase-5-verification.md`
- `apps/desktop/features/reader/use-read-along-controller.ts`
- `apps/desktop/features/reader/components/reader-audio-controls.tsx`
- `docs/phases/phase-6-agent-2-frontend-readalong.md`
- `docs/phases/phase-6-verification.md`
- `apps/desktop/features/sync-editor/SyncEditorPage.tsx`
- `apps/desktop/features/sync-editor/AnchorTimeline.tsx`
- `apps/desktop/features/sync-editor/SegmentList.tsx`
- `apps/desktop/features/sync-editor/AnchorControls.tsx`
- `apps/desktop/features/sync-editor/use-anchor-editor.ts`
- `apps/desktop/features/sync-editor/anchor-editor-utils.ts`
- `docs/phases/phase-7-manual-sync-editor.md`
- `apps/backend/app/api/routes/alignment.py`
- `apps/backend/app/services/alignment/auto_alignment/__init__.py`
- `apps/backend/app/services/alignment/auto_alignment/transcription.py`
- `apps/backend/app/services/alignment/auto_alignment/text_matching.py`
- `apps/backend/app/services/alignment/auto_alignment/anchor_generation.py`
- `apps/backend/app/services/alignment/auto_alignment/aligner.py`
- `apps/backend/app/services/alignment/auto_alignment/alignment_pipeline.py`
- `apps/backend/tests/test_auto_alignment.py`
- `apps/backend/scripts/run_alignment.py`
- `docs/phases/phase-8-automatic-alignment.md`

## Components Created

- `ReaderAudioControls`
- `SyncEditorPage`
- `AnchorTimeline`
- `SegmentList`
- `AnchorControls`

## Remaining Work

- Test `npm run tauri:build` end-to-end on Windows (and macOS/Linux if available)
- Make alignment endpoint asynchronous (background task queue) for long audiobooks
- Stabilize and expand audio playback beyond reader-scoped transport if a global player is added
- Improve PDF sync precision if a reliable visible-text bridge becomes available
- Batch embedding inference and transcript windowing for faster full-book alignment runs
- Dynamic port allocation for sidecar if port 8000 conflicts become an issue

## Next Recommended Step

**Phase 11: Precision Sync & Reading Intelligence**

Extend existing `TextSegment` and `SegmentTimingAnchor` models to support sentence-level anchors. Enhance the alignment pipeline to generate sentence anchors. Do NOT create parallel segmentation systems.

## Phase Reports

- `docs/phases/phase-10-desktop-packaging.md`
- `docs/phases/phase-10-prep.md`
- `docs/phases/phase-9-visual-refresh-and-run-readiness.md`
- `docs/phases/phase-9-polish-and-packaging.md`
- `docs/phases/final-e2e-verification.md`
- `docs/phases/phase-4-agent-2-frontend-segments.md`
- `docs/phases/phase-5-agent-2-frontend-anchors.md`
- `docs/phases/phase-5-agent-1-backend-anchors.md`
- `docs/phases/phase-5-verification.md`
- `docs/phases/phase-6-agent-2-frontend-readalong.md`
- `docs/phases/phase-6-verification.md`
- `docs/phases/phase-7-manual-sync-editor.md`
- `docs/phases/phase-8-automatic-alignment.md`

## Cursor Instructions

After each substantial task:
1. Update this file
2. Summarize what changed
3. List files touched
4. Note remaining work
5. Suggest the next implementation step
