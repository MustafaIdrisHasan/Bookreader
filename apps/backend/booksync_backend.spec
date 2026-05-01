# -*- mode: python ; coding: utf-8 -*-
"""
PyInstaller spec for BookSync backend sidecar binary.

Build:  python build_backend.py
        (or: pyinstaller booksync_backend.spec --noconfirm)

The resulting binary is placed in dist/booksync-backend.
Rename it with the appropriate target-triple suffix for Tauri sidecar:
  booksync-backend-x86_64-pc-windows-msvc.exe   (Windows x64)
  booksync-backend-aarch64-apple-darwin          (macOS ARM)
  booksync-backend-x86_64-unknown-linux-gnu      (Linux x64)
"""
import sys
from pathlib import Path

block_cipher = None

a = Analysis(
    ["run_backend.py"],
    pathex=[str(Path(".").resolve())],
    binaries=[],
    datas=[],
    hiddenimports=[
        # -- uvicorn internals (dynamically imported) --
        "uvicorn.logging",
        "uvicorn.loops",
        "uvicorn.loops.auto",
        "uvicorn.loops.asyncio",
        "uvicorn.protocols",
        "uvicorn.protocols.http",
        "uvicorn.protocols.http.auto",
        "uvicorn.protocols.http.h11_impl",
        "uvicorn.protocols.http.httptools_impl",
        "uvicorn.protocols.websockets",
        "uvicorn.protocols.websockets.auto",
        "uvicorn.protocols.websockets.wsproto_impl",
        "uvicorn.protocols.websockets.websockets_impl",
        "uvicorn.lifespan",
        "uvicorn.lifespan.on",
        "uvicorn.lifespan.off",
        # -- FastAPI / Starlette --
        "fastapi",
        "starlette",
        "starlette.responses",
        "starlette.routing",
        "starlette.middleware",
        "starlette.middleware.cors",
        "starlette.staticfiles",
        "multipart",
        "multipart.multipart",
        # -- SQLAlchemy --
        "sqlalchemy",
        "sqlalchemy.dialects.sqlite",
        "sqlalchemy.ext.declarative",
        # -- Text parsing --
        "pypdf",
        "ebooklib",
        "ebooklib.epub",
        "bs4",
        # -- Audio metadata --
        "mutagen",
        # -- App modules (ensure all sub-packages are collected) --
        "app",
        "app.main",
        "app.models",
        "app.models.book",
        "app.models.audio_asset",
        "app.models.chapter",
        "app.models.reading_progress",
        "app.models.text_segment",
        "app.models.segment_timing_anchor",
        "app.schemas",
        "app.schemas.alignment",
        "app.schemas.book",
        "app.schemas.imports",
        "app.schemas.reader",
        "app.api",
        "app.api.routes",
        "app.api.routes.health",
        "app.api.routes.library",
        "app.api.routes.reader",
        "app.api.routes.anchors",
        "app.api.routes.alignment",
        "app.config",
        "app.config.settings",
        "app.db",
        "app.db.base",
        "app.db.session",
        "app.services",
        "app.services.storage",
        "app.services.library.service",
        "app.services.importers.service",
        "app.services.importers.matching",
        "app.services.reading.service",
        "app.services.reading.segments",
        "app.services.reading.segmentation",
        "app.services.reading.types",
        "app.services.progress.service",
        "app.services.alignment.anchor_service",
        "app.services.alignment.auto_alignment.alignment_pipeline",
        "app.services.alignment.auto_alignment.aligner",
        "app.services.alignment.auto_alignment.text_matching",
        "app.services.alignment.auto_alignment.anchor_generation",
        "app.services.alignment.auto_alignment.transcription",
        "app.services.pdf.pdf_extractor",
        "app.services.epub.epub_parser",
        "app.services.audio.metadata",
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        # Exclude heavy ML packages -- alignment gracefully 503s without them
        "torch",
        "transformers",
        "sentence_transformers",
        "faster_whisper",
        "numpy",
        "scipy",
        "sklearn",
        "matplotlib",
        "PIL",
        "tkinter",
    ],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="booksync-backend",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=True,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.zipfiles,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name="booksync-backend",
)
