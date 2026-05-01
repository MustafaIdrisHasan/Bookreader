"""Piper offline neural TTS. Voice models live in storage/tts/piper/*.onnx."""
import json
import logging
import os
import urllib.request
import wave
from io import BytesIO
from pathlib import Path

from .base import TtsEngineInfo, TtsVoice

logger = logging.getLogger(__name__)

ENGINE_ID = "piper"
AUDIO_MIME = "audio/wav"

# Curated voice catalog. URLs follow the rhasspy/piper-voices repo convention.
RECOMMENDED_VOICES: list[dict[str, str]] = [
    {
        "id": "en_US-amy-medium",
        "name": "Amy",
        "lang": "en_US",
        "gender": "Female",
        "url": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/amy/medium/en_US-amy-medium.onnx",
        "config_url": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/amy/medium/en_US-amy-medium.onnx.json",
        "description": "American English female, warm and natural.",
    },
    {
        "id": "en_US-ryan-high",
        "name": "Ryan (high quality)",
        "lang": "en_US",
        "gender": "Male",
        "url": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/ryan/high/en_US-ryan-high.onnx",
        "config_url": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/ryan/high/en_US-ryan-high.onnx.json",
        "description": "American English male, clear narration voice.",
    },
    {
        "id": "en_GB-alan-medium",
        "name": "Alan (UK)",
        "lang": "en_GB",
        "gender": "Male",
        "url": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_GB/alan/medium/en_GB-alan-medium.onnx",
        "config_url": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_GB/alan/medium/en_GB-alan-medium.onnx.json",
        "description": "British English male, calm and articulate.",
    },
    {
        "id": "en_US-libritts_r-medium",
        "name": "LibriTTS-R (multi-speaker)",
        "lang": "en_US",
        "gender": "Mixed",
        "url": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/libritts_r/medium/en_US-libritts_r-medium.onnx",
        "config_url": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/libritts_r/medium/en_US-libritts_r-medium.onnx.json",
        "description": "Multiple American English speakers. Use voice index for variety.",
    },
]


def voices_dir() -> Path:
    base = Path(os.getenv("BOOKSYNC_PIPER_DIR", "storage/tts/piper")).resolve()
    base.mkdir(parents=True, exist_ok=True)
    return base


def is_available() -> bool:
    try:
        import piper  # noqa: F401

        return True
    except ImportError:
        return False


def _installed_voice_files() -> list[Path]:
    return sorted(voices_dir().glob("*.onnx"))


def list_installed_voices() -> list[TtsVoice]:
    voices: list[TtsVoice] = []
    for onnx_path in _installed_voice_files():
        stem = onnx_path.stem
        meta = next((v for v in RECOMMENDED_VOICES if v["id"] == stem), None)
        if meta:
            voices.append(
                TtsVoice(
                    id=stem,
                    name=meta["name"],
                    lang=meta["lang"],
                    gender=meta.get("gender"),
                    description=meta.get("description"),
                )
            )
            continue

        # Unknown model — derive a name from the filename.
        parts = stem.split("-")
        lang = parts[0] if parts else "en_US"
        name = " ".join(parts[1:]).title() if len(parts) > 1 else stem
        voices.append(TtsVoice(id=stem, name=name or stem, lang=lang))
    return voices


def list_recommended_voices() -> list[dict[str, str]]:
    installed = {v.id for v in list_installed_voices()}
    return [
        {**voice, "installed": voice["id"] in installed}
        for voice in RECOMMENDED_VOICES
    ]


def _download(url: str, dest: Path) -> None:
    logger.info("downloading piper asset", extra={"url": url, "dest": str(dest)})
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(url, timeout=120) as resp, tmp.open("wb") as out:
        while True:
            chunk = resp.read(1024 * 64)
            if not chunk:
                break
            out.write(chunk)
    tmp.replace(dest)


def download_voice(voice_id: str) -> dict[str, str]:
    meta = next((v for v in RECOMMENDED_VOICES if v["id"] == voice_id), None)
    if not meta:
        raise ValueError(f"Unknown Piper voice: {voice_id}")
    base = voices_dir()
    onnx = base / f"{voice_id}.onnx"
    cfg = base / f"{voice_id}.onnx.json"
    if not onnx.exists():
        _download(meta["url"], onnx)
    if not cfg.exists():
        _download(meta["config_url"], cfg)
    return {"id": voice_id, "path": str(onnx)}


_voice_cache: dict[str, object] = {}


def _load_voice(voice_id: str):
    if voice_id in _voice_cache:
        return _voice_cache[voice_id]
    from piper import PiperVoice

    onnx = voices_dir() / f"{voice_id}.onnx"
    if not onnx.exists():
        raise FileNotFoundError(
            f"Piper voice not installed: {voice_id}. Download it from the Voice settings panel."
        )
    cfg = voices_dir() / f"{voice_id}.onnx.json"
    pv = PiperVoice.load(str(onnx), config_path=str(cfg) if cfg.exists() else None)
    _voice_cache[voice_id] = pv
    return pv


def synthesize_wav(
    text: str,
    voice: str,
    *,
    rate: float = 1.0,
    pitch: float = 1.0,
    volume: float = 1.0,
) -> bytes:
    pv = _load_voice(voice)
    # Piper exposes length_scale (lower = faster), noise_scale, noise_w.
    length_scale = 1.0 / max(0.5, min(2.0, rate))
    buffer = BytesIO()
    with wave.open(buffer, "wb") as wav:
        try:
            pv.synthesize(text, wav, length_scale=length_scale)
        except TypeError:
            # Older piper API without keyword args
            pv.synthesize(text, wav)
    return buffer.getvalue()


def get_info() -> TtsEngineInfo:
    voices = list_installed_voices() if is_available() else []
    default = voices[0].id if voices else None
    note = None
    if is_available() and not voices:
        note = "No voices installed yet. Download one from the Voice settings panel."
    return TtsEngineInfo(
        id=ENGINE_ID,
        label="Piper (offline, neural)",
        available=is_available(),
        requires_internet=False,
        audio_mime=AUDIO_MIME,
        voices=voices,
        default_voice=default,
        install_hint="pip install piper-tts",
        note=note or "Fully offline neural voices. Models are ~30–80 MB each.",
    )
