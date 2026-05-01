"""Text-to-speech routes (Piper offline + Edge online)."""
import logging
from dataclasses import asdict

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

from app.services.tts import SynthesisRequest, list_engines, synthesize_async, synthesize_sync
from app.services.tts import edge_engine, piper_engine

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/tts", tags=["tts"])


class SynthesizeBody(BaseModel):
    engine: str = Field(..., description="'piper' or 'edge'")
    voice: str = Field(..., description="Voice id within the engine")
    text: str = Field(..., min_length=1, max_length=20_000)
    rate: float = Field(1.0, ge=0.5, le=2.0)
    pitch: float = Field(1.0, ge=0.5, le=2.0)
    volume: float = Field(1.0, ge=0.0, le=1.0)


class DownloadVoiceBody(BaseModel):
    voice_id: str


@router.get("/engines")
async def get_engines():
    engines = await list_engines()
    payload = []
    for engine in engines:
        info = asdict(engine)
        if engine.id == piper_engine.ENGINE_ID:
            info["recommended_voices"] = piper_engine.list_recommended_voices()
        payload.append(info)
    return {"engines": payload}


@router.post("/synthesize")
async def synthesize(body: SynthesizeBody):
    req = SynthesisRequest(
        engine=body.engine,
        voice=body.voice,
        text=body.text,
        rate=body.rate,
        pitch=body.pitch,
        volume=body.volume,
    )

    if body.engine == piper_engine.ENGINE_ID:
        if not piper_engine.is_available():
            raise HTTPException(
                status_code=503,
                detail="Piper is not installed. Run: pip install piper-tts",
            )
        try:
            audio, mime = synthesize_sync(req)
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except Exception as exc:
            logger.exception("piper synthesis failed")
            raise HTTPException(status_code=500, detail=str(exc)) from exc
        return Response(content=audio, media_type=mime)

    if body.engine == edge_engine.ENGINE_ID:
        if not edge_engine.is_available():
            raise HTTPException(
                status_code=503,
                detail="edge-tts is not installed. Run: pip install edge-tts",
            )
        try:
            stream, mime = await synthesize_async(req)
        except Exception as exc:
            logger.exception("edge synthesis init failed")
            raise HTTPException(status_code=500, detail=str(exc)) from exc

        async def gen():
            try:
                async for chunk in stream:
                    yield chunk
            except Exception as exc:
                logger.warning("edge stream error: %s", exc)

        return StreamingResponse(gen(), media_type=mime)

    raise HTTPException(status_code=400, detail=f"Unknown engine '{body.engine}'.")


@router.post("/piper/download")
def piper_download_voice(body: DownloadVoiceBody):
    if not piper_engine.is_available():
        raise HTTPException(
            status_code=503,
            detail="Piper is not installed. Run: pip install piper-tts",
        )
    try:
        result = piper_engine.download_voice(body.voice_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("piper voice download failed")
        raise HTTPException(status_code=500, detail=f"Download failed: {exc}") from exc
    return {"ok": True, **result}
