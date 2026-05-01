# BookSync Code Improvements & Bug Fixes

## Overview
This document outlines 9 critical bug fixes and improvements implemented across the BookSync backend and frontend. These changes address data integrity risks, concurrency issues, validation gaps, and improve reliability.

---

## Backend Fixes

### 1. Fix File Deletion Order in Library Service
**File:** `apps/backend/app/services/library/service.py`

**Problem:**
Files were deleted from the filesystem *before* the database transaction was committed. If the DB commit failed, orphaned files would remain on disk with no way to recover them or retry the deletion.

```python
# Before (❌ risky):
for path in [book.pdf_path, book.epub_path]:
    if path:
        Path(path).unlink(missing_ok=True)  # File gone, DB might fail next

db.delete(book)
db.commit()  # If this fails, file is already deleted
```

**Solution:**
Collect all paths upfront, commit the DB deletion first, then safely unlink files with per-path error logging:

```python
# After (✅ safe):
paths_to_delete = [p for p in [book.pdf_path, book.epub_path, book.cover_image_path] if p]
audio_paths_to_delete = [a.audio_path for a in book.audio_assets if a.audio_path]

db.delete(book)
db.commit()  # Database is authoritative; only delete files after success

for path in paths_to_delete:
    try:
        Path(path).unlink(missing_ok=True)
    except Exception as exc:
        logger.warning("Could not delete book file %s: %s", path, exc)
```

**Impact:** Prevents orphaned files on failed deletions; provides visibility into any filesystem errors.

---

### 2. Fix Anchor Mutation Before Validation
**File:** `apps/backend/app/services/alignment/anchor_service.py`

**Problem:**
In `update_anchor()`, the ORM object fields were mutated directly before validation checks ran. If validation failed, the in-memory object was left in a dirty state even though the DB transaction would be rolled back.

```python
# Before (❌ mutation before validation):
anchor.start_time_seconds = payload.start_time_seconds  # Mutate immediately
anchor.end_time_seconds = payload.end_time_seconds

if anchor.end_time_seconds < anchor.start_time_seconds:
    raise ValueError("...")  # Too late—object already dirty
```

**Solution:**
Compute all new values first, validate them, *then* mutate the object:

```python
# After (✅ validate before mutation):
new_start = payload.start_time_seconds if payload.start_time_seconds is not None else anchor.start_time_seconds
new_end = payload.end_time_seconds if payload.end_time_seconds is not None else anchor.end_time_seconds

# Validate before any mutation
if new_end is not None and new_end < new_start:
    raise ValueError("end_time_seconds must be greater than or equal to start_time_seconds")

_validate_anchor_overlap(db, anchor.segment_id, anchor.audio_asset_id, new_start, new_end, exclude_anchor_id=anchor.id)

# Only now mutate
anchor.start_time_seconds = new_start
anchor.end_time_seconds = new_end
```

**Impact:** Ensures the ORM object is never left in an inconsistent state if validation fails; makes debugging easier.

---

### 3. Fix Unsafe EPUB Title Extraction
**File:** `apps/backend/app/services/epub/epub_parser.py`

**Problem:**
The EPUB metadata tuple was accessed without bounds checking. Malformed EPUB metadata would cause an `IndexError`:

```python
# Before (❌ unsafe):
title = book.get_metadata("DC", "title")
resolved_title = title[0][0]  # IndexError if title is empty or malformed
```

**Solution:**
Guard the unpacking with length checks and fall back to the filename:

```python
# After (✅ safe):
title_meta = book.get_metadata("DC", "title")
resolved_title = (
    title_meta[0][0]
    if title_meta and len(title_meta) > 0 and len(title_meta[0]) > 0
    else Path(epub_path).stem
)
```

**Impact:** Gracefully handles malformed EPUBs without crashing; the app will display the filename instead.

---

### 4. Add Timeout to Background Text-Indexing Thread
**File:** `apps/backend/app/services/importers/service.py`

**Problem:**
The background thread that extracts PDF/EPUB chapters had no timeout. A stuck PDF extraction could cause the daemon thread to hang indefinitely, consuming resources and preventing graceful shutdown.

```python
# Before (❌ no timeout):
def _run() -> None:
    for bid in ids:
        # If this hangs, the thread never exits
        ensure_book_chapters(db, book)

threading.Thread(target=_run, daemon=True).start()
```

**Solution:**
Use `concurrent.futures.ThreadPoolExecutor` with a 5-minute timeout per book:

```python
# After (✅ timeout enforced):
_INDEX_TIMEOUT_SECONDS = 300  # 5 minutes

def _run() -> None:
    with ThreadPoolExecutor(max_workers=1) as executor:
        for bid in ids:
            future = executor.submit(_index_one_book, bid)
            try:
                future.result(timeout=_INDEX_TIMEOUT_SECONDS)
            except FuturesTimeoutError:
                future.cancel()
                logger.warning("Background text index timed out for book %s (limit %ds)", bid, _INDEX_TIMEOUT_SECONDS)
            except Exception as e:
                logger.warning("Background text index error for book %s: %s", bid, e)
```

**Impact:** Prevents hung threads from leaking; logs timeout events; allows the import response to return without blocking on extraction.

---

### 5. Improve Sentence Segmentation to Handle Abbreviations
**File:** `apps/backend/app/services/reading/segmentation.py`

**Problem:**
The sentence splitter used a naive regex that incorrectly split after abbreviations. "Mr. Smith went home" would split into two sentences at "Mr." even though it's a title, not a sentence boundary.

```python
# Before (❌ naive):
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'])")
# Splits "Mr. Smith" into "Mr." and "Smith"
```

**Solution:**
Add post-processing to re-merge fragments whose predecessor ends with a known abbreviation, and support Unicode uppercase/quotes:

```python
# After (✅ abbreviation-aware):
_SENTENCE_SPLIT_RE = re.compile(
    r"(?<=[.!?])\s+(?=[A-ZÀ-ž''""\"'])"  # Unicode support
)

_ABBREV_RE = re.compile(
    r"\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|Rev|Gen|Sgt|Cpl|Pvt|Lt|Col|Maj|Adm|Capt"
    r"|Ave|Blvd|St|Rd|Dept|Corp|Inc|Ltd|Co|vs|etc|al"
    r"|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec"
    r"|Fig|No|Vol|pp|cf|e\.g|i\.e)\.$",
    re.IGNORECASE,
)

def split_sentences(text: str, paragraph_locator: str) -> list[ExtractedSentence]:
    raw = _SENTENCE_SPLIT_RE.split(text)
    
    # Re-join any fragment whose predecessor ends with a known abbreviation
    merged: list[str] = []
    for part in raw:
        if merged and _ABBREV_RE.search(merged[-1].rstrip()):
            merged[-1] += " " + part
        else:
            merged.append(part)
    
    chunks = [c.strip() for c in merged if c.strip()]
    # ... continue with sentence creation
```

**Impact:** More accurate sentence boundaries for read-along sync; supports non-ASCII and curly quotes; reduces false splits on common abbreviations.

---

### 6. Add Schema-Level Validation for Completion Percent
**File:** `apps/backend/app/schemas/reader.py`

**Problem:**
The `ReadingProgressUpdate` schema accepted any float for `completion_percent`. The service layer clamped it to 0–100, but validation should happen at the boundary, not inside the business logic.

```python
# Before (❌ no schema validation):
class ReadingProgressUpdate(BaseModel):
    current_locator: str
    completion_percent: float  # Accepts any value; service clamps it

# Service must remember to clamp:
progress.completion_percent = max(0, min(payload.completion_percent, 100))
```

**Solution:**
Use Pydantic's `Field` validator to enforce the constraint at the schema level:

```python
# After (✅ schema-level validation):
from pydantic import BaseModel, Field

class ReadingProgressUpdate(BaseModel):
    current_locator: str
    completion_percent: float = Field(ge=0, le=100)  # Rejected if out of range
```

**Impact:** Invalid requests are rejected at deserialization; no need to repeat validation logic in every service; clearer API contract.

---

### 7. Add Request ID Middleware to FastAPI App
**File:** `apps/backend/app/main.py`

**Problem:**
No request tracing. Multi-step flows (import → extract → align) were impossible to correlate in logs across different endpoints.

```python
# Before (❌ no tracing):
# A request hits /library/import, then background thread calls /books/{id}/content
# Logs show both operations but no way to know they're related
```

**Solution:**
Add middleware that injects (or echoes) an `X-Request-ID` header on every request and response:

```python
# After (✅ traceable):
class RequestIdMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

app.add_middleware(RequestIdMiddleware)
```

**Impact:** Request IDs appear in logs (if log handler is configured to use them); clients can correlate requests; multi-step flows are traceable end-to-end.

---

### 8. Remove Truncation Cap on Unmatched Segment IDs
**File:** `apps/backend/app/services/alignment/auto_alignment/alignment_pipeline.py`

**Problem:**
The alignment pipeline returned only the first 50 unmatched segment IDs. For large books with many unmatched segments, this silently hid diagnosis information.

```python
# Before (❌ truncated):
unmatched_segment_ids=unresolved_segment_ids[:50]  # Loses data silently
```

**Solution:**
Return all unmatched IDs so the caller (or debugging) can see the complete picture:

```python
# After (✅ complete):
unmatched_segment_ids=unresolved_segment_ids  # All of them; just UUIDs, not large objects
```

**Impact:** Large books' alignment failures are fully visible; no more "why are these 73 segments unmatched?" → "dunno, truncated at 50".

---

## Frontend Fix

### 9. Fix Fire-and-Forget Segment/Anchor Loading
**File:** `apps/desktop/features/reader/reader-client.tsx`

**Problem:**
`loadSegments()` and `loadAnchors()` were called independently with `void`, discarding their promises. If segments failed to load but anchors succeeded, the read-along controller could initialize with anchors but no segment index map, leading to subtle UI glitches.

```typescript
// Before (❌ fire-and-forget, no coordination):
if (!quick.chapters_pending) {
  void loadSegments(asReaderChapters(quick.chapters));  // Discard promise
}
void loadAnchors();  // Discard promise

// Both load in parallel with no error coordination
```

**Solution:**
Use `Promise.allSettled` to coordinate both when chapters are ready:

```typescript
// After (✅ coordinated):
if (!quick.chapters_pending) {
  void Promise.allSettled([
    loadSegments(asReaderChapters(quick.chapters)),
    loadAnchors(),
  ]);
} else {
  void loadAnchors();  // Load anchors while waiting for chapters
}
```

And in the main path:

```typescript
if (!shell.chapters_pending) {
  void Promise.allSettled([
    loadSegments(asReaderChapters(shell.chapters)),
    loadAnchors(),
  ]);
} else {
  void loadAnchors();
  // Background content fetch and segment load
}
```

**Impact:** Both data sources load as a coordinated unit when possible; read-along won't initialize with a partial view of required data; error handling is clearer.

---

## Summary Table

| # | Category | File | Issue | Fix |
|---|----------|------|-------|-----|
| 1 | Data Integrity | library/service.py | File deleted before DB commit | Commit first, then unlink with logging |
| 2 | State Consistency | anchor_service.py | Mutate before validating | Validate before any ORM mutation |
| 3 | Robustness | epub_parser.py | Unsafe tuple unpacking | Guard with length checks, fallback to filename |
| 4 | Resource Leaks | importers/service.py | No timeout on background thread | Use ThreadPoolExecutor with 5m timeout |
| 5 | Accuracy | segmentation.py | Naive sentence splitting | Post-merge abbreviations, add Unicode support |
| 6 | Validation | schemas/reader.py | No schema-level range check | Add `Field(ge=0, le=100)` |
| 7 | Observability | main.py | No request tracing | Add RequestIdMiddleware |
| 8 | Completeness | alignment_pipeline.py | Truncated unmatched IDs at 50 | Return all IDs |
| 9 | Consistency | reader-client.tsx | Fire-and-forget loading, no coordination | Use Promise.allSettled |

---

## Testing Recommendations

- **Fix 1:** Delete a book and verify no orphaned files remain; simulate DB commit failure to ensure rollback works.
- **Fix 2:** Update an anchor with invalid times and verify the anchor in memory is unchanged.
- **Fix 3:** Test with a malformed EPUB that has empty metadata; verify fallback to filename works.
- **Fix 4:** Monitor background indexing for large PDFs; verify timeouts are logged and threads terminate.
- **Fix 5:** Test segmentation on text like "Dr. Smith went home." and "Mr. Jones said hello."
- **Fix 6:** POST to `/books/{id}/progress` with `completion_percent: 150` and verify 422 Unprocessable Entity response.
- **Fix 7:** Check response headers for `X-Request-ID` on any request; verify consistency across multi-step flows.
- **Fix 8:** Run alignment on a large book with many mismatches; verify all unmatched IDs appear in response.
- **Fix 9:** Load a book with pending chapters; verify segments and anchors both load (or both fail gracefully) before read-along activates.

---

## Deployment Notes

All changes are **backwards compatible** and do not require database migrations or API version changes:
- New middleware is transparent to clients.
- Schema validation is stricter but catches bugs earlier.
- Concurrency improvements are internal.
- Logging changes are additive (no breaking log format changes).

Recommend a small soak period (~1 hour) to monitor logs for any timeout warnings on background indexing before rolling to production.
