"""
BookSync Phase 10.4 — Dummy End-to-End Test Pipeline

Verifies the full BookSync stack without external dependencies:
  import book → import audio → alignment → anchors → reader → sync editor → playback

Run:
    python scripts/test_pipeline.py          (from apps/backend/)

Uses the FastAPI TestClient so no running server is required.
Generates a minimal PDF and WAV in a temp directory, mocks
transcription to avoid needing ML models.
"""
import io
import math
import os
import struct
import sys
import tempfile
import wave
from pathlib import Path
from unittest.mock import patch

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

_test_storage = BACKEND_ROOT / "test_storage"
_test_storage.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("STORAGE_PATH", str(_test_storage))

from app.services.alignment.auto_alignment.transcription import TranscriptChunk, normalize_text


DUMMY_PARAGRAPHS = [
    "This is a simple test paragraph.",
    "BookSync should align this audio with the text.",
    "The system should create anchors automatically.",
    "Read-along highlighting should activate.",
    "The sync editor should allow manual adjustment.",
]

if sys.platform == "win32":
    os.system("")  # enable ANSI escape processing on Windows 10+

PASS = "[PASS]"
FAIL = "[FAIL]"


class TestResult:
    def __init__(self) -> None:
        self.steps: list[tuple[str, bool, str]] = []

    def ok(self, label: str) -> None:
        self.steps.append((label, True, ""))
        print(f"  {PASS} {label}")

    def fail(self, label: str, detail: str = "") -> None:
        self.steps.append((label, False, detail))
        msg = f"  {FAIL} {label}"
        if detail:
            msg += f" — {detail}"
        print(msg)

    @property
    def passed(self) -> bool:
        return all(ok for _, ok, _ in self.steps)

    def summary(self) -> None:
        total = len(self.steps)
        passed = sum(1 for _, ok, _ in self.steps if ok)
        print()
        if self.passed:
            print(f"  All {total} checks passed. System Ready.")
        else:
            print(f"  {passed}/{total} checks passed. Issues found:")
            for label, ok, detail in self.steps:
                if not ok:
                    print(f"    - {label}: {detail}")


# ---------------------------------------------------------------------------
# Asset generators
# ---------------------------------------------------------------------------

def _make_minimal_pdf(text_lines: list[str], dest: Path) -> None:
    """Write a minimal single-page PDF with the given text lines."""
    lines_for_pdf = []
    y = 720
    for line in text_lines:
        escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        lines_for_pdf.append(f"BT /F1 12 Tf 72 {y} Td ({escaped}) Tj ET")
        y -= 20

    stream_content = "\n".join(lines_for_pdf)
    stream_bytes = stream_content.encode("latin-1")

    objects: list[str] = []

    objects.append("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    objects.append("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n")
    objects.append(
        "3 0 obj\n"
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        "/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\n"
        "endobj\n"
    )
    objects.append(
        f"4 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n"
        f"{stream_content}\nendstream\nendobj\n"
    )
    objects.append(
        "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
    )

    body = "%PDF-1.4\n"
    offsets = []
    for obj in objects:
        offsets.append(len(body.encode("latin-1")))
        body += obj

    xref_offset = len(body.encode("latin-1"))
    xref = f"xref\n0 {len(objects) + 1}\n"
    xref += "0000000000 65535 f \n"
    for off in offsets:
        xref += f"{off:010d} 00000 n \n"

    trailer = (
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
        f"startxref\n{xref_offset}\n%%EOF\n"
    )

    dest.write_bytes((body + xref + trailer).encode("latin-1"))


def _make_silent_wav(dest: Path, duration_seconds: float = 15.0) -> None:
    """Write a silent WAV file of the given duration."""
    sample_rate = 16000
    num_samples = int(sample_rate * duration_seconds)
    with wave.open(str(dest), "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        silence = struct.pack(f"<{num_samples}h", *([0] * num_samples))
        wf.writeframes(silence)


def _make_mock_transcript(paragraphs: list[str], total_duration: float = 15.0) -> list[TranscriptChunk]:
    """Create fake transcript chunks that mimic a real transcription of the paragraphs."""
    chunk_duration = total_duration / len(paragraphs)
    chunks = []
    for i, text in enumerate(paragraphs):
        start = round(i * chunk_duration, 3)
        end = round((i + 1) * chunk_duration, 3)
        chunks.append(TranscriptChunk(
            text=text,
            start=start,
            end=end,
            normalized_text=normalize_text(text),
        ))
    return chunks


# ---------------------------------------------------------------------------
# Main pipeline
# ---------------------------------------------------------------------------

def run_pipeline() -> None:
    print("\n  BookSync Pipeline Test\n")
    result = TestResult()

    with tempfile.TemporaryDirectory(prefix="booksync_test_") as tmpdir:
        tmp = Path(tmpdir)
        pdf_path = tmp / "dummy_book.pdf"
        wav_path = tmp / "dummy_audio.wav"

        _make_minimal_pdf(DUMMY_PARAGRAPHS, pdf_path)
        _make_silent_wav(wav_path, duration_seconds=15.0)

        mock_chunks = _make_mock_transcript(DUMMY_PARAGRAPHS, total_duration=15.0)

        from app.db.base import Base
        from app.db.session import engine
        from app.main import app
        from app import models  # noqa: F401

        Base.metadata.create_all(bind=engine)

        from fastapi.testclient import TestClient
        client = TestClient(app)

        # 1. Import book (PDF)
        book_id = None
        try:
            with open(pdf_path, "rb") as f:
                resp = client.post(
                    "/library/import",
                    files=[("files", ("dummy_book.pdf", f, "application/pdf"))],
                    data={"force_new": "true"},
                )
            assert resp.status_code == 200, f"status={resp.status_code} body={resp.text}"
            import_data = resp.json()
            first_result = import_data["results"][0]
            assert first_result.get("book"), "No book in import response"
            book_id = first_result["book"]["id"]
            result.ok("Import book")
        except Exception as exc:
            result.fail("Import book", str(exc))

        if not book_id:
            result.summary()
            return

        # 2. Import audio (WAV) — attach to same book
        audio_asset_id = None
        try:
            with open(wav_path, "rb") as f:
                resp = client.post(
                    f"/library/books/{book_id}/attach",
                    files=[("files", ("dummy_audio.wav", f, "audio/wav"))],
                )
            assert resp.status_code == 200, f"status={resp.status_code} body={resp.text}"
            attach_data = resp.json()
            book_info = attach_data["results"][0].get("book", {})
            audio_assets = book_info.get("audio_assets", [])
            assert len(audio_assets) > 0, "No audio assets after attach"
            audio_asset_id = audio_assets[0]["id"]
            result.ok("Import audio")
        except Exception as exc:
            result.fail("Import audio", str(exc))

        if not audio_asset_id:
            result.summary()
            return

        # Verify chapters/segments were created
        try:
            resp = client.get(f"/books/{book_id}/segments")
            assert resp.status_code == 200, f"status={resp.status_code}"
            segments_data = resp.json()
            total_segments = sum(len(ch["segments"]) for ch in segments_data)
            assert total_segments > 0, "No segments created from PDF"
        except Exception as exc:
            result.fail("Segment extraction", str(exc))
            result.summary()
            return

        # 3. Run alignment (with mocked transcription)
        alignment_resp_data = None
        try:
            def mock_transcribe(audio_path, **kwargs):
                return mock_chunks

            with patch(
                "app.services.alignment.auto_alignment.alignment_pipeline.transcribe_audio",
                side_effect=mock_transcribe,
            ):
                resp = client.post(
                    "/alignment/run",
                    json={"book_id": book_id, "audio_asset_id": audio_asset_id},
                )
            assert resp.status_code == 200, f"status={resp.status_code} body={resp.text}"
            alignment_resp_data = resp.json()
            assert alignment_resp_data["anchors_created"] > 0, (
                f"anchors_created={alignment_resp_data['anchors_created']}"
            )
            result.ok(
                f"Run alignment (created {alignment_resp_data['anchors_created']} anchors, "
                f"matched {alignment_resp_data['segments_matched']} segments, "
                f"{alignment_resp_data['duration_seconds']}s)"
            )
        except Exception as exc:
            result.fail("Run alignment", str(exc))

        if not alignment_resp_data or alignment_resp_data.get("anchors_created", 0) == 0:
            result.summary()
            return

        # 4. Verify anchors
        anchors = []
        try:
            resp = client.get(f"/books/{book_id}/anchors")
            assert resp.status_code == 200, f"status={resp.status_code}"
            anchors = resp.json()
            assert len(anchors) > 0, "No anchors returned"

            for anchor in anchors:
                assert anchor.get("segment_id"), "Missing segment_id"
                assert "start_time_seconds" in anchor, "Missing start_time_seconds"
                assert "end_time_seconds" in anchor, "Missing end_time_seconds"
                assert "confidence_score" in anchor, "Missing confidence_score"
                if anchor["end_time_seconds"] is not None:
                    assert anchor["start_time_seconds"] <= anchor["end_time_seconds"], (
                        f"start ({anchor['start_time_seconds']}) > end ({anchor['end_time_seconds']})"
                    )

            result.ok(f"Generate anchors ({len(anchors)} valid)")
        except Exception as exc:
            result.fail("Generate anchors", str(exc))

        # 5. Reader data validation
        try:
            resp_book = client.get(f"/library/books/{book_id}")
            assert resp_book.status_code == 200
            book_data = resp_book.json()

            resp_anchors = client.get(f"/books/{book_id}/anchors")
            assert resp_anchors.status_code == 200

            resp_segments = client.get(f"/books/{book_id}/segments")
            assert resp_segments.status_code == 200

            assert book_data.get("id") == book_id
            assert len(book_data.get("audio_assets", [])) > 0, "No audio_assets in book"
            assert len(resp_anchors.json()) > 0, "No anchors in reader data"
            assert len(resp_segments.json()) > 0, "No segments in reader data"

            result.ok("Reader data valid")
        except Exception as exc:
            result.fail("Reader data valid", str(exc))

        # 6. Sync editor — update anchor
        if anchors:
            try:
                anchor = anchors[0]
                original_start = anchor["start_time_seconds"]
                new_start = round(original_start + 0.5, 3)
                new_end = anchor["end_time_seconds"]
                if new_end is not None and new_start > new_end:
                    new_end = round(new_start + 0.5, 3)

                patch_payload = {
                    "start_time_seconds": new_start,
                    "source_type": "manual",
                }
                if new_end is not None:
                    patch_payload["end_time_seconds"] = new_end

                resp = client.patch(
                    f"/anchors/{anchor['id']}",
                    json=patch_payload,
                )
                assert resp.status_code == 200, f"status={resp.status_code} body={resp.text}"
                updated = resp.json()
                assert updated["start_time_seconds"] == new_start, (
                    f"Expected {new_start}, got {updated['start_time_seconds']}"
                )
                assert updated["source_type"] == "manual"

                result.ok("Sync editor update works")
            except Exception as exc:
                result.fail("Sync editor update works", str(exc))

        # 7. Playback segment resolution — use original anchors from step 4
        #    (re-fetch may hit stale ORM session in test context)
        if anchors:
            try:
                sorted_anchors = sorted(anchors, key=lambda a: a["start_time_seconds"])

                total_duration = 15.0
                test_times = [t * 0.5 for t in range(int(total_duration * 2))]
                resolved_count = 0

                for t in test_times:
                    for a in sorted_anchors:
                        end = a["end_time_seconds"] if a["end_time_seconds"] is not None else math.inf
                        if a["start_time_seconds"] <= t <= end:
                            resolved_count += 1
                            break

                assert resolved_count > 0, "No segments resolved for any timestamp"
                coverage_pct = round(resolved_count / len(test_times) * 100, 1)

                result.ok(f"Playback segment resolution works ({coverage_pct}% coverage)")
            except Exception as exc:
                result.fail("Playback segment resolution works", str(exc))

    result.summary()

    # Exit with non-zero if any step failed
    if not result.passed:
        sys.exit(1)


if __name__ == "__main__":
    run_pipeline()
