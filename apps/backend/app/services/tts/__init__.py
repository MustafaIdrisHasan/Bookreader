"""TTS engines (Piper offline + Edge online). Optional, lazy-loaded."""
from .base import TtsEngineInfo, TtsVoice
from .registry import (
    SynthesisRequest,
    list_engines,
    synthesize_async,
    synthesize_sync,
)

__all__ = [
    "TtsEngineInfo",
    "TtsVoice",
    "SynthesisRequest",
    "list_engines",
    "synthesize_async",
    "synthesize_sync",
]
