# BookSync — Development Setup

## Prerequisites

| Tool | Version | Install |
|---|---|---|
| Node.js | 18+ | [nodejs.org](https://nodejs.org/) or `winget install OpenJS.NodeJS.LTS` |
| Python | 3.11+ | [python.org](https://www.python.org/downloads/) or `winget install Python.Python.3.12` |
| Rust *(Tauri only)* | latest stable | [rustup.rs](https://rustup.rs/) |

SQLite is bundled with Python — no separate install needed.

---

## 1. Backend setup

```powershell
cd apps\backend

# Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install core dependencies (fast — no ML packages)
pip install -r requirements.txt
```

### Optional: ML alignment dependencies

The automatic alignment feature (`POST /alignment/run`) requires large ML packages (~2 GB). Install only when needed:

```powershell
pip install -r requirements-ml.txt
```

| Package | Purpose | Size |
|---|---|---|
| `faster-whisper` | Audio transcription (Whisper via CTranslate2) | ~500 MB |
| `sentence-transformers` | Semantic text matching | ~300 MB |
| `torch` | Neural network inference | ~1.5 GB |
| `numpy` | Numerical operations | ~50 MB |

> Without these installed, the backend starts normally. The `/alignment/run` endpoint returns `503 Service Unavailable` if called.

---

## 2. Frontend setup

```powershell
cd apps\desktop
npm install
```

---

## 3. Running in development

Open two terminals from the project root:

```powershell
# Terminal 1 — backend (keep running)
cd apps\backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```

```powershell
# Terminal 2 — frontend (keep running)
cd apps\desktop
npm run dev
```

Or run the prereq-check script first:

```powershell
.\scripts\dev.ps1
```

### URLs

| URL | Description |
|---|---|
| `http://localhost:3000` | BookSync frontend |
| `http://localhost:8000` | Backend API |
| `http://localhost:8000/docs` | Interactive Swagger docs |
| `http://localhost:8000/health` | Health check |

---

## 4. Environment variables

Copy `.env.example` to `.env` in the project root:

```powershell
Copy-Item .env.example .env
```

Default values work for local development:

```env
STORAGE_PATH=./storage
DATABASE_URL=sqlite:///./storage/booksync.db
```

### Override the API base URL (frontend)

Create `apps/desktop/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

This is the default — only needed if your backend runs on a different port.

### Allow additional CORS origins

If you need to reach the backend from a non-standard origin:

```env
BOOKSYNC_EXTRA_ORIGINS=http://localhost:3001,http://192.168.1.100:3000
```

---

## 5. Storage layout

The backend creates these directories automatically on startup:

```
storage/
  books/        Imported PDFs and EPUBs
  audio/        Imported audio files
  covers/       Cover images
  cache/        Internal caches
  sync_maps/    Alignment data (future)
  booksync.db   SQLite database
```

All paths are relative to the project root (or to `STORAGE_PATH`).

---

## 6. Running tests

```powershell
cd apps\backend
.\.venv\Scripts\Activate.ps1
pytest
```

Tests require only core deps (no ML packages). They use an in-memory SQLite database.

---

## 7. Tauri desktop packaging

**Additional prerequisites:**
- Rust (stable) from [rustup.rs](https://rustup.rs/)
- [Tauri system dependencies](https://tauri.app/start/prerequisites/) for your OS

```powershell
cd apps\desktop
npm install          # installs @tauri-apps/cli
npm run tauri:dev    # opens a Tauri window pointing to http://localhost:3000
npm run tauri:build  # builds a native installer
```

Before building, add app icons to `src-tauri/icons/` (see `src-tauri/icons/README.md`).

> **Note:** The current config uses `devUrl: "http://localhost:3000"`, so the backend and Next.js dev server must both be running for the Tauri window to work. Full offline packaging (bundling the Python backend as a sidecar) is a future step.

---

## 8. Troubleshooting

### Backend won't start

- Ensure your virtual environment is activated: `.\.venv\Scripts\Activate.ps1`
- Check for port conflicts: another process may already be using port 8000

```powershell
netstat -an | findstr :8000
```

### Frontend shows "API error 500" or can't connect

- Confirm the backend is running at `http://localhost:8000`
- Check `apps/desktop/.env.local` for the correct `NEXT_PUBLIC_API_URL`
- The Settings page (`/settings`) shows backend status and the configured URL

### Auto-alignment returns 503

- Install ML dependencies: `pip install -r apps\backend\requirements-ml.txt`
- First run downloads Whisper and transformer models (~2 GB). Use a good internet connection.
- For long audiobooks, alignment can take several minutes. The request blocks synchronously — use the CLI for long books:

```powershell
cd apps\backend
.\.venv\Scripts\Activate.ps1
python scripts\run_alignment.py --book <book_id> --audio <audio_asset_id>
```

### EPUB won't open

- Verify the EPUB file is valid (test in Calibre or another reader)
- Some EPUBs with DRM cannot be opened
- Check the browser console for errors from epubjs

### PDF text-layer issues

- Ensure `pdfjs-dist` is installed (`npm install` should handle this)
- The PDF text layer is used for segment metadata; if it fails, reading still works but read-along won't highlight

### Audio file shows no duration

- Install `mutagen` (included in `requirements.txt`): `pip install mutagen>=1.47.0`
- Duration is read from the file's metadata. If the file has no metadata, duration remains null (the sync editor picks it up from the `<audio>` element at runtime)

### Port already in use

```powershell
# Find and kill process on port 8000
$pid = (netstat -ano | Select-String ":8000").ToString().Split()[-1]
taskkill /PID $pid /F
```

---

## 9. Known limitations

- **PDF read-along precision** — highlights track at the page level, not individual paragraphs. This is a pdf.js text-layer limitation.
- **Auto-alignment is synchronous** — on a long audiobook, the `POST /alignment/run` HTTP request blocks for the duration of the pipeline. Use the CLI script for books longer than ~30 minutes.
- **Audio duration for MP3/M4A** — requires `mutagen`. Without it, duration shows as null until the audio element loads the file.
- **Tauri packaging** — the Tauri project is scaffolded but not yet bundled for distribution. Native file pickers, system tray, and sidecar backend are future work.
- **No DRM support** — only unencrypted PDFs, EPUBs, and audio files are supported.
