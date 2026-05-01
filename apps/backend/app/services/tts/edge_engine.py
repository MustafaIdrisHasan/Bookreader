"""Microsoft Edge online neural voices via the free `edge-tts` package."""
import logging
from typing import AsyncIterator

from .base import TtsEngineInfo, TtsVoice

logger = logging.getLogger(__name__)

ENGINE_ID = "edge"
AUDIO_MIME = "audio/mpeg"

_voices_cache: list[TtsVoice] | None = None


def is_available() -> bool:
    try:
        import edge_tts  # noqa: F401

        return True
    except ImportError:
        return False


async def list_voices() -> list[TtsVoice]:
    global _voices_cache
    if _voices_cache is not None:
        return _voices_cache
    if not is_available():
        return []
    import edge_tts

    try:
        raw = await edge_tts.list_voices()
    except Exception as exc:
        logger.warning("edge_tts list_voices failed: %s", exc)
        return []

    voices: list[TtsVoice] = []
    for v in raw:
        short = v.get("ShortName", "")
        if not short:
            continue
        friendly = v.get("FriendlyName") or short
        # FriendlyName is like "Microsoft Aria Online (Natural) - English (United States)"
        name = friendly
        if " - " in friendly:
            name = friendly.split(" - ", 1)[0]
        name = name.replace("Microsoft ", "").replace(" Online (Natural)", "")
        voices.append(
            TtsVoice(
                id=short,
                name=name,
                lang=v.get("Locale", ""),
                gender=v.get("Gender"),
            )
        )
    voices.sort(key=lambda v: (not v.lang.lower().startswith("en"), v.lang, v.name))
    _voices_cache = voices
    return voices


def _format_pct(value: float, base: float = 1.0) -> str:
    delta = int(round((value - base) * 100))
    return f"{delta:+d}%"


def _format_pitch(pitch: float) -> str:
    delta_hz = int(round((pitch - 1.0) * 50))
    return f"{delta_hz:+d}Hz"


async def synthesize_stream(
    text: str,
    voice: str,
    *,
    rate: float = 1.0,
    pitch: float = 1.0,
    volume: float = 1.0,
) -> AsyncIterator[bytes]:
    import edge_tts

    communicate = edge_tts.Communicate(
        text,
        voice=voice,
        rate=_format_pct(rate),
        pitch=_format_pitch(pitch),
        volume=_format_pct(volume),
    )
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio":
            data = chunk.get("data")
            if data:
                yield data


async def get_info() -> TtsEngineInfo:
    return TtsEngineInfo(
        id=ENGINE_ID,
        label="Microsoft Edge (online, neural)",
        available=is_available(),
        requires_internet=True,
        audio_mime=AUDIO_MIME,
        voices=await list_voices() if is_available() else [],
        default_voice="en-US-AriaNeural" if is_available() else None,
        install_hint="pip install edge-tts",
        note="300+ ultra-realistic voices streamed from Microsoft. Requires internet, no API key.",
    )
