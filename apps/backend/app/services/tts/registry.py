"""Engine registry. Dispatches synth requests to Piper or Edge."""
from dataclasses import dataclass
from typing import AsyncIterator

from .base import TtsEngineInfo
from . import edge_engine, piper_engine


@dataclass
class SynthesisRequest:
    engine: str
    voice: str
    text: str
    rate: float = 1.0
    pitch: float = 1.0
    volume: float = 1.0


async def list_engines() -> list[TtsEngineInfo]:
    return [
        await edge_engine.get_info(),
        piper_engine.get_info(),
    ]


def synthesize_sync(req: SynthesisRequest) -> tuple[bytes, str]:
    if req.engine == piper_engine.ENGINE_ID:
        audio = piper_engine.synthesize_wav(
            req.text,
            req.voice,
            rate=req.rate,
            pitch=req.pitch,
            volume=req.volume,
        )
        return audio, piper_engine.AUDIO_MIME
    raise ValueError(f"Engine '{req.engine}' is not synchronous.")


async def synthesize_async(req: SynthesisRequest) -> tuple[AsyncIterator[bytes], str]:
    if req.engine == edge_engine.ENGINE_ID:
        return (
            edge_engine.synthesize_stream(
                req.text,
                req.voice,
                rate=req.rate,
                pitch=req.pitch,
                volume=req.volume,
            ),
            edge_engine.AUDIO_MIME,
        )
    raise ValueError(f"Engine '{req.engine}' is not asynchronous.")
