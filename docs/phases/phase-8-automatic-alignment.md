# Phase 8: Automatic Alignment

## Alignment Architecture

Phase 8 adds a backend-only automatic alignment pipeline under `apps/backend/app/services/alignment/auto_alignment/`.

Pipeline flow:

1. Resolve the selected book and audio asset
2. Transcribe audio with `faster-whisper`
3. Normalize transcript text
4. Load paragraph-level text segments in reading order
5. Match transcript chunks to segments with a sequential matcher
6. Generate auto anchors with confidence scoring
7. Persist anchors through the existing anchor service
8. Return a run summary through `POST /alignment/run`

The editor and reader reuse the existing anchor endpoints, so newly generated anchors appear automatically without frontend redesign.

## Files Created

- `apps/backend/app/api/routes/alignment.py`
- `apps/backend/app/services/alignment/auto_alignment/__init__.py`
- `apps/backend/app/services/alignment/auto_alignment/transcription.py`
- `apps/backend/app/services/alignment/auto_alignment/text_matching.py`
- `apps/backend/app/services/alignment/auto_alignment/anchor_generation.py`
- `apps/backend/app/services/alignment/auto_alignment/aligner.py`
- `apps/backend/app/services/alignment/auto_alignment/alignment_pipeline.py`
- `apps/backend/scripts/run_alignment.py`
- `apps/backend/tests/test_auto_alignment.py`
- `docs/phases/phase-8-automatic-alignment.md`

## Dependencies Added

Added to `apps/backend/requirements.txt`:

- `faster-whisper`
- `sentence-transformers`
- `torch`
- `numpy`

The alignment code uses lazy imports so the API module graph does not fail immediately if these packages are not installed yet.

## Endpoint Behavior

New route:

- `POST /alignment/run`

Payload:

```json
{
  "book_id": "...",
  "audio_asset_id": "..."
}
```

Response includes:

- `anchors_created`
- `anchors_updated`
- `segments_considered`
- `segments_matched`
- `segments_unmatched`
- `segments_skipped_existing`
- `low_confidence_skipped`
- `transcript_chunks`
- `duration_seconds`
- `unmatched_segment_ids`

Safety behavior:

- existing anchors for the same audio asset are not regenerated
- low-confidence matches are skipped
- persistence still flows through existing anchor validation

## Matching Strategy

The matcher is designed to be robust but safe:

- transcript text is normalized by lowercasing, removing punctuation, and collapsing whitespace
- matching is sequential and order-aware
- contiguous transcript chunk windows are compared to paragraph segments
- scoring combines lexical similarity and token coverage
- semantic similarity via `sentence-transformers` is used when available
- final anchor confidence is `similarity * coverage`

This keeps the pipeline useful even when heavy ML dependencies are unavailable in test environments.

## Performance Notes

- The first implementation runs synchronously
- `faster-whisper` and embedding model imports are lazy
- alignment progress is logged with structured step-level messages
- sentence embedding scoring is currently per-candidate and not yet batched, so full-book runs will still be slower than an optimized production pipeline

## Known Limitations

- Long segments may still require manual correction in the Phase 7 editor
- Matching is paragraph-focused and does not yet use sentence-level refinement
- The initial semantic matching path is optional and not yet aggressively optimized
- The route is synchronous, so long books may take noticeable time to process
- I could not run backend tests in this shell because Python is not available on `PATH` here
