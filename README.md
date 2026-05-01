# BookSync

Desktop-first, local-first reader for PDF, EPUB, and audiobooks with automatic audio-text synchronization. No cloud. No subscriptions. Calm, minimal UI.

## What it does

- **Import** PDF, EPUB, MP3, M4A, WAV, and AAC files into a local library
- **Read** books with continuous-scroll PDF or reflowable EPUB rendering
- **Listen** to linked audiobooks with in-reader playback controls
- **Auto-align** audio to text using Whisper transcription and semantic matching
- **Sync editor** to inspect and manually correct timing anchors
- **Read-along** — the text highlights and scrolls to follow audio playback

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 · TypeScript · Tailwind CSS |
| Backend | FastAPI · SQLAlchemy · SQLite |
| Desktop | Tauri 2 (scaffolded; full packaging in progress) |
| PDF rendering | react-pdf (pdf.js) |
| EPUB rendering | epubjs |
| Transcription | faster-whisper (optional) |
| Text matching | sentence-transformers (optional) |

## Project structure

```
apps/
  backend/          FastAPI + SQLite backend
  desktop/          Next.js frontend (Tauri wrapper in src-tauri/)
storage/            Local files — gitignored except .gitkeep
  books/            Imported PDFs and EPUBs
  audio/            Imported audio files
  covers/           Cover images
doc/
  README.md         Documentation index (see doc/ first)
  SETUP.md          Full setup guide
  IMPROVEMENTS.md   Improvement notes
  cursor.md         Project context for Cursor AI
  design/           UI reference and assets
  phases/           Phase reports and verification docs
scripts/
  dev.ps1           Prereq check (Windows/PowerShell)
  lint.ps1          Frontend lint
```

## Quick start (development)

**Prerequisites:** Node.js 18+, Python 3.11+

```powershell
# Terminal 1 — backend
cd apps\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

```powershell
# Terminal 2 — frontend
cd apps\desktop
npm install
npm run dev
```

| URL | Purpose |
|---|---|
| http://localhost:3000 | Frontend (Next.js) |
| http://localhost:8000 | Backend API (FastAPI) |
| http://localhost:8000/docs | Interactive API docs (Swagger) |

The root `/` redirects to `/library` automatically.

## Auto-alignment (optional)

Auto-alignment uses large ML models. Install separately:

```powershell
pip install -r apps\backend\requirements-ml.txt
```

Without these, the app works fully except for `POST /alignment/run`. You can still create and edit anchors manually in the Sync Editor.

## Desktop packaging (Tauri)

The Tauri project is scaffolded in `apps/desktop/src-tauri/`. Full packaging requires Rust to be installed.

**Prerequisites for Tauri:** [rustup.rs](https://rustup.rs/) + the [Tauri prerequisites for your OS](https://tauri.app/start/prerequisites/)

```powershell
# Install Rust, then:
cd apps\desktop
npm install
npm run tauri:dev   # development desktop window
npm run tauri:build # production installer
```

> **Note:** The current Tauri config points the webview to `http://localhost:3000`. Full packaging (bundling the backend + serving offline) is the next step after packaging readiness.

## Environment variables

Copy `.env.example` to `.env` in the project root and adjust if needed:

```env
STORAGE_PATH=./storage          # where books, audio, and the DB live
DATABASE_URL=sqlite:///./storage/booksync.db
```

Frontend: create `apps/desktop/.env.local` to override the API URL:
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

## Status

| Feature | Status |
|---|---|
| Local library (import, search, delete) | ✅ |
| PDF reader (continuous scroll, zoom, progress) | ✅ |
| EPUB reader (reflowable, font scale, progress) | ✅ |
| Audio playback (in-reader controls) | ✅ |
| Text segmentation | ✅ |
| Timing anchors (CRUD, validation) | ✅ |
| Manual sync editor | ✅ |
| Automatic alignment (Whisper + semantic) | ✅ |
| Read-along highlighting | ✅ |
| Tauri desktop window | 🔧 Scaffolded |
| Desktop packaging / installer | ⏳ Pending |
| Native file picker | ⏳ Pending |
| Audio duration for MP3/M4A | ✅ (requires mutagen) |
