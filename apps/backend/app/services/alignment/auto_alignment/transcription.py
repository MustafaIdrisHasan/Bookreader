from dataclasses import dataclass
from pathlib import Path
from time import perf_counter
import logging
import os
import re


logger = logging.getLogger(__name__)

PUNCTUATION_RE = re.compile(r"[^\w\s]")
WHITESPACE_RE = re.compile(r"\s+")

# Default to "small" — significantly better pronunciation/accuracy than "base"
# while still running on CPU in reasonable time. Override with env vars.
DEFAULT_MODEL_SIZE = os.getenv("BOOKSYNC_WHISPER_MODEL", "small")
DEFAULT_DEVICE = os.getenv("BOOKSYNC_WHISPER_DEVICE", "auto")
DEFAULT_COMPUTE_TYPE = os.getenv("BOOKSYNC_WHISPER_COMPUTE", "auto")
DEFAULT_BEAM_SIZE = int(os.getenv("BOOKSYNC_WHISPER_BEAM", "5"))


@dataclass(frozen=True)
class TranscriptChunk:
    text: str
    start: float
    end: float
    normalized_text: str


def normalize_text(text: str) -> str:
    lowered = text.lower()
    stripped = PUNCTUATION_RE.sub(" ", lowered)
    collapsed = WHITESPACE_RE.sub(" ", stripped).strip()
    return collapsed


def _resolve_runtime() -> tuple[str, str]:
    device = DEFAULT_DEVICE
    compute = DEFAULT_COMPUTE_TYPE

    if device == "auto" or compute == "auto":
        try:
            import torch  # type: ignore

            has_cuda = bool(torch.cuda.is_available())
        except Exception:
            has_cuda = False

        if device == "auto":
            device = "cuda" if has_cuda else "cpu"
        if compute == "auto":
            compute = "float16" if device == "cuda" else "int8"

    return device, compute


def transcribe_audio(
    audio_path: str,
    *,
    model_size: str = DEFAULT_MODEL_SIZE,
    language: str | None = None,
) -> list[TranscriptChunk]:
    audio_file = Path(audio_path)
    if not audio_file.exists():
        raise FileNotFoundError(f"Audio file not found: {audio_path}")

    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        raise RuntimeError(
            "Automatic alignment requires `faster-whisper`. Install Phase 8 backend dependencies first."
        ) from exc

    device, compute_type = _resolve_runtime()

    logger.info(
        "alignment transcription started",
        extra={
            "audio_path": str(audio_file),
            "model_size": model_size,
            "device": device,
            "compute_type": compute_type,
        },
    )
    started_at = perf_counter()

    model = WhisperModel(model_size, device=device, compute_type=compute_type)
    segments, _ = model.transcribe(
        str(audio_file),
        beam_size=DEFAULT_BEAM_SIZE,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500},
        language=language,
        condition_on_previous_text=True,
        temperature=[0.0, 0.2, 0.4],
        compression_ratio_threshold=2.4,
        no_speech_threshold=0.6,
    )

    chunks = [
        TranscriptChunk(
            text=segment.text.strip(),
            start=float(segment.start),
            end=float(segment.end),
            normalized_text=normalize_text(segment.text),
        )
        for segment in segments
        if segment.text and normalize_text(segment.text)
    ]

    logger.info(
        "alignment transcription completed",
        extra={
            "audio_path": str(audio_file),
            "chunk_count": len(chunks),
            "duration_seconds": round(perf_counter() - started_at, 3),
        },
    )
    return chunks
