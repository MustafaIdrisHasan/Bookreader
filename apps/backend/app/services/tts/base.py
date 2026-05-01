from dataclasses import dataclass, field


@dataclass
class TtsVoice:
    id: str
    name: str
    lang: str
    gender: str | None = None
    description: str | None = None


@dataclass
class TtsEngineInfo:
    id: str
    label: str
    available: bool
    requires_internet: bool
    audio_mime: str
    voices: list[TtsVoice] = field(default_factory=list)
    default_voice: str | None = None
    install_hint: str | None = None
    note: str | None = None
