# Phase 10: Desktop Packaging

## Overview

Phase 10 packages BookSync as a distributable desktop application. The backend runs as a Tauri sidecar binary (built with PyInstaller), the frontend is a static Next.js export served by Tauri's webview, and native OS file dialogs replace the browser HTML file input when running inside Tauri.

## Architecture

```
┌────────────────────────────────────────────────────┐
│  Tauri Shell (native window)                       │
│                                                    │
│  ┌──────────────────┐  ┌───────────────────────┐   │
│  │  Next.js static  │  │  Python sidecar       │   │
│  │  export (out/)   │  │  (booksync-backend)   │   │
│  │                  │  │                       │   │
│  │  ← fetch() →     │  │  FastAPI on :8000     │   │
│  └──────────────────┘  └───────────────────────┘   │
│                                                    │
│  Storage: %APPDATA%/BookSync/storage/              │
└────────────────────────────────────────────────────┘
```

On startup, `lib.rs` launches the `booksync-backend` sidecar with `STORAGE_PATH` set to the OS app-data directory. The frontend communicates with it via `http://localhost:8000`.

## What Changed

### Backend

| File | Change |
|------|--------|
| `apps/backend/run_backend.py` | **New.** Uvicorn entrypoint for PyInstaller. Reads `BOOKSYNC_HOST` and `BOOKSYNC_PORT` from env. |
| `apps/backend/booksync_backend.spec` | **New.** PyInstaller spec with all hidden imports (uvicorn internals, FastAPI, Starlette, SQLAlchemy, app modules) and ML exclusions. |
| `apps/backend/build_backend.py` | **New.** Build helper that runs PyInstaller and copies the binary with the correct target-triple suffix. |
| `apps/backend/app/api/routes/library.py` | Added `POST /library/import-path` endpoint that accepts native file paths. |
| `apps/backend/app/services/importers/service.py` | Added `import_paths()` function for path-based imports and `_copy_path_to_storage()` helper. |

### Frontend

| File | Change |
|------|--------|
| `apps/desktop/next.config.js` | Changed `output: "standalone"` to `output: "export"` with `images: { unoptimized: true }`. |
| `apps/desktop/app/page.tsx` | Replaced server-side `redirect()` with client-side `router.replace()` for static export compatibility. |
| `apps/desktop/app/(app)/reader/page.tsx` | Rewired to read `bookId` from `useSearchParams()` instead of dynamic `[bookId]` route segment. |
| `apps/desktop/app/(app)/reader/[bookId]/page.tsx` | **Deleted.** Dynamic route replaced by query-param routing. |
| `apps/desktop/app/(app)/layout.tsx` | Updated reader session detection for query-param routing. Added `Suspense` boundary for `useSearchParams`. |
| `apps/desktop/features/library/components/book-details-modal.tsx` | Updated reader link from `/reader/{id}` to `/reader?bookId={id}`. |
| `apps/desktop/features/library/components/import-dialog.tsx` | Added Tauri native file dialog support (dual mode: HTML input in browser, native dialog in Tauri). Uses `POST /library/import-path` for native paths. |
| `apps/desktop/package.json` | Added `@tauri-apps/plugin-dialog` dependency. |

### Tauri / Rust

| File | Change |
|------|--------|
| `apps/desktop/src-tauri/tauri.conf.json` | Added `bundle.externalBin` pointing to the sidecar binary. |
| `apps/desktop/src-tauri/Cargo.toml` | Added `tauri-plugin-dialog = "2"` dependency. |
| `apps/desktop/src-tauri/src/lib.rs` | Rewired to launch backend sidecar on startup with `STORAGE_PATH` env, register dialog plugin, and log sidecar output. |
| `apps/desktop/src-tauri/capabilities/default.json` | **New.** Tauri v2 capabilities: `core:default`, `shell:allow-spawn`, `shell:allow-execute`, `dialog:allow-open`. |

### Icons

| File | Change |
|------|--------|
| `apps/desktop/src-tauri/icons/*` | **New.** Full icon set generated via `cargo tauri icon`: `icon.ico`, `icon.icns`, `32x32.png`, `128x128.png`, `128x128@2x.png`, plus mobile and Appx variants. |

## Build Instructions

### Backend binary

```bash
cd apps/backend
pip install pyinstaller
python build_backend.py
# Output: dist/booksync-backend/booksync-backend.exe (Windows)
```

The build script automatically creates a copy with the target-triple suffix needed by Tauri (e.g. `booksync-backend-x86_64-pc-windows-msvc.exe`).

### Frontend static export

```bash
cd apps/desktop
npm install
npm run build
# Output: out/ directory with static HTML/JS/CSS
```

### Full desktop installer

```bash
cd apps/desktop
npm run tauri:build
# Output: src-tauri/target/release/bundle/ (MSI, NSIS, etc.)
```

## Key Decisions

1. **Static export with query-param routing**: Dynamic `[bookId]` route replaced with `/reader?bookId=xxx` to satisfy `output: "export"` requirements without `generateStaticParams`.

2. **Hard-coded port 8000**: Both sidecar and frontend default to `localhost:8000`. Dynamic port allocation deferred.

3. **App-data storage**: In production, `STORAGE_PATH` is set to the OS app-data directory by the Rust launcher. In dev, it defaults to `<project-root>/storage/`.

4. **Dual import mode**: HTML file input works in browser dev mode; Tauri native dialog used when `__TAURI_INTERNALS__` is detected, calling `POST /library/import-path` with filesystem paths.

5. **ML packages excluded**: PyInstaller spec excludes torch, transformers, etc. The alignment endpoint gracefully returns 503 when ML dependencies aren't available.

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Sidecar won't start | Check that the binary name matches `externalBin` entry plus target triple. Run the binary standalone first to verify it starts. |
| PyInstaller missing modules | Add to `hiddenimports` in `booksync_backend.spec` and rebuild. |
| Port 8000 already in use | Set `BOOKSYNC_PORT` env var or kill the conflicting process. |
| Frontend routing broken | Ensure `next.config.js` has `output: "export"` and the `out/` directory exists. |
| Icons not showing | Re-run `npx tauri icon <source.png>` and verify files in `src-tauri/icons/`. |
| Storage not found in packaged app | Verify `STORAGE_PATH` env is passed by `lib.rs` setup handler. |
