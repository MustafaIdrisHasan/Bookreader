# Phase 5 Anchor Implementation Verification

## Summary

Verification of the Phase 5 timing-anchor implementation across backend and frontend. No new features were added; only correctness checks, fixes, and test coverage improvements.

## 1. Backend Schemas, Models, and Route Payloads vs Frontend Expectations

### Backend Response (GET /books/{id}/anchors)

Returns `list[SegmentTimingAnchorWithSegmentRead]` — a flat array of objects:

```json
[
  {
    "id": "...",
    "book_id": "...",
    "audio_asset_id": "...",
    "segment_id": "...",
    "start_time_seconds": 10.0,
    "end_time_seconds": 15.0,
    "confidence_score": 0.95,
    "source_type": "manual",
    "segment": { "id": "...", "book_id": "...", "chapter_id": "...", ... }
  }
]
```

### Frontend Expectations

- **ReaderAnchor** type: `id`, `segment_id`, `start_time`, `end_time`, `confidence`
- **ReaderAnchorResponse**: accepts flat array or `{ anchors?: [...], items?: [...] }`
- Flat array format is compatible; frontend normalizer handles both shapes

### Field Name Mismatch (Fixed)

The backend uses `start_time_seconds`, `end_time_seconds`, and `confidence_score`. The frontend normalizer did not check these names and would fail to parse anchors from the API.

**Fix:** Updated `normalizeAnchor()` in `segment-utils.ts` to accept `start_time_seconds` and `end_time_seconds` first (matching backend), then fall back to `start_time`, `start_seconds`, etc. Same for `confidence_score` before `confidence`.

---

## 2. GET /books/{id}/anchors Response Shape vs Reader Types

| Backend Field         | Frontend ReaderAnchor | Normalizer Handling              |
|-----------------------|------------------------|----------------------------------|
| id                    | id                     | ✓                                |
| segment_id            | segment_id             | ✓                                |
| start_time_seconds    | start_time             | ✓ (fixed)                        |
| end_time_seconds      | end_time               | ✓ (fixed)                        |
| confidence_score     | confidence             | ✓ (fixed)                        |
| book_id               | book_id (optional)     | ✓                                |
| audio_asset_id        | —                      | Not needed for reader lookup     |
| source_type           | —                      | Not needed for reader lookup     |
| segment (embedded)   | —                      | Not used; segment_id is sufficient |

---

## 3. Anchor Normalization Utilities

### normalizeReaderAnchors

- Accepts flat array or `{ anchors, items }` wrapper
- Parses each item via `normalizeAnchor`
- Sorts by `start_time` then `end_time`
- **Correctness:** After fix, correctly maps backend `start_time_seconds`/`end_time_seconds`/`confidence_score` to `start_time`/`end_time`/`confidence`

### findAnchorByTime

- Binary-search style lookup over sorted `anchorsByTime`
- Returns anchor whose `[start_time, end_time]` contains timestamp, or nearest
- **Correctness:** Logic matches backend `find_segment_by_time` behavior

### findSegmentForTimestamp, findNextSegmentAnchor

- Rely on normalized anchor state; no schema dependencies
- **Correctness:** No issues found

---

## 4. DOM Metadata in PDF and EPUB Readers

### PDF Reader (`pdf-reader-pane.tsx`)

- Each page container: `data-page-number`, `data-chapter-id`, `data-segment-count`, `data-segment-ids`
- Hidden paragraph nodes per segment: `data-segment-id`, `data-segment-locator`, `data-segment-order`, `data-segment-chapter-id`, `data-anchor-start`, `data-anchor-end`
- `data-anchor-start` / `data-anchor-end` come from `firstAnchor.start_time` and `lastAnchor.end_time` (normalized)

### EPUB Reader (`epub-reader-pane.tsx`)

- Body: `data-chapter-id`, `data-segment-count`
- Block elements (p, li, blockquote): `data-segment-id`, `data-segment-order`, `data-segment-locator`, `data-segment-chapter-id`, `data-anchor-start`, `data-anchor-end`
- `clearSegmentAttributes` removes all segment/anchor attributes before re-applying

### Consistency

- Both readers use `data-segment-id` on segment-backed DOM nodes
- Both use `data-anchor-start` and `data-anchor-end` when anchors exist for a segment
- Metadata is applied in a consistent way; no mismatches found

---

## 5. Tests Added or Improved

### Backend (`apps/backend/tests/test_anchor_service.py`)

New tests for:

- **Anchor creation:** `attach_anchor` with full payload, null `end_time_seconds`, invalid segment/audio references
- **Anchor listing:** `list_book_anchors` (sorted by time), `list_chapter_anchors` (chapter filter)
- **Anchor lookup by time:** `find_segment_by_time` (within range, at boundary, null end as point)
- **Segments between times:** `get_segments_between_times`
- **CRUD:** `bulk_ingest_anchors`, `update_anchor`, `delete_anchor`
- **Locator lookup:** `find_nearest_segment_by_locator` for PDF locators

### Frontend

- No frontend test framework is configured in the desktop app (no Jest/Vitest). Normalization fixes were verified manually and through type consistency.

---

## 6. Fixes Applied

| Issue                                         | Fix                                                                 |
|----------------------------------------------|---------------------------------------------------------------------|
| Frontend ignores `start_time_seconds`         | Add `start_time_seconds` and `end_time_seconds` to normalizer       |
| Frontend ignores `confidence_score`          | Add `confidence_score` before `confidence` in normalizer            |
| Unused import in anchor tests                | Removed `SegmentTimingAnchor` from test imports                     |

---

## 7. Verification Checklist

- [x] Backend anchor schemas match frontend expectations after normalizer fix
- [x] GET /books/{id}/anchors response shape compatible with ReaderAnchor
- [x] Anchor normalization handles backend field names
- [x] DOM metadata (`data-segment-id`, `data-anchor-start`, `data-anchor-end`) present in PDF and EPUB readers
- [x] Backend tests for anchor creation, listing, lookup by time, CRUD, locator lookup
- [x] No new features introduced
- [x] Verification report generated

---

## Files Touched

- `apps/desktop/features/reader/segment-utils.ts` — normalization fix
- `apps/backend/tests/test_anchor_service.py` — new tests
- `docs/phases/phase-5-verification.md` — this report
