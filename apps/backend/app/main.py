"""
BookSync FastAPI application entry point.
"""
from contextlib import asynccontextmanager
import logging
import os
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware

from app.api.routes import alignment, anchors, health, library, reader, tts
from app.db.base import Base
from app.db.session import engine
from app import models  # noqa: F401
from app.config.settings import STORAGE_PATH
from app.services.storage import ensure_storage_dirs

logger = logging.getLogger(__name__)


class RequestIdMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_storage_dirs()
    Base.metadata.create_all(bind=engine)
    yield


# Allow additional origins via env var for development flexibility.
_extra_origins = [o.strip() for o in os.getenv("BOOKSYNC_EXTRA_ORIGINS", "").split(",") if o.strip()]
_allowed_origins = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
    "http://localhost:3003",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
    "http://127.0.0.1:3002",
    "http://127.0.0.1:3003",
    "tauri://localhost",
    "https://tauri.localhost",
] + _extra_origins

app = FastAPI(
    title="BookSync API",
    version="0.1.0",
    description="Backend API for BookSync desktop reader",
    lifespan=lifespan,
)

app.add_middleware(RequestIdMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
)

app.include_router(health.router)
app.include_router(library.router)
app.include_router(reader.router)
app.include_router(anchors.router)
app.include_router(alignment.router)
app.include_router(tts.router)

app.mount("/storage", StaticFiles(directory=str(STORAGE_PATH)), name="storage")


@app.get("/")
def root():
    return {"name": "BookSync API", "version": "0.1.0", "status": "ok"}
