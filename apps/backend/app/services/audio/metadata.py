from pathlib import Path
import wave


def read_audio_metadata(audio_path: str) -> tuple[int | None, str | None]:
    """Return (duration_seconds, format_string) for an audio file.

    - WAV: read natively via the stdlib `wave` module (no extra deps).
    - MP3, M4A, AAC, OGG: use `mutagen` if installed.
    - Any other format or any error: returns (None, extension).
    """
    path = Path(audio_path)
    extension = path.suffix.lower().lstrip(".") or None

    # --- WAV: stdlib, always available ---
    if path.suffix.lower() == ".wav":
        try:
            with wave.open(str(path), "rb") as wav_file:
                frame_rate = wav_file.getframerate()
                frame_count = wav_file.getnframes()
                if frame_rate:
                    return int(frame_count / frame_rate), extension
        except (wave.Error, OSError):
            pass
        return None, extension

    # --- All other formats: try mutagen ---
    try:
        from mutagen import File as MutagenFile  # type: ignore[import-untyped]

        audio = MutagenFile(str(path))
        if audio is not None and audio.info is not None:
            duration = getattr(audio.info, "length", None)
            if duration is not None and duration > 0:
                return int(duration), extension
    except ImportError:
        pass
    except Exception:  # noqa: BLE001
        pass

    return None, extension
