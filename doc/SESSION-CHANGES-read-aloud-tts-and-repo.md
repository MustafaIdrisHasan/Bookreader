# Session changelog: repo setup, docs layout, read-aloud, Whisper, backend TTS

This note captures work done across the Cursor sessions summarized by the maintainer (May 2026). Use it when orienting collaborators or filing follow-up issues.

## Repository and publishing

- A local Git repo was configured with **`origin`** pointing at **`https://github.com/MustafaIdrisHasan/Bookreader.git`**.
- Staged sources were committed and pushed (`main`), including the BookSync backend, desktop frontend, docs, and test fixtures as they existed at push time.

## Documentation layout (`doc/`)

- The former **`docs/`** tree was renamed to **`doc/`** and centralized:
  - **`doc/SETUP.md`**, **`doc/phases/`**, **`doc/design/`** (reference markdown + **`ui-reference.png`**).
  - Root **`IMPROVEMENTS.md`** and **`cursor.md`** moved under **`doc/`**.
- **`doc/README.md`** was added as a short index/table of contents.
- Cross-references that used **`docs/...`** paths were updated to **`doc/...`**.
- The root **`README.md`** project-structure section now describes the **`doc/`** layout instead of **`docs/`** plus separate root notes.

See also: [README.md](../README.md) and [doc/README.md](README.md).

## Frontend: read-aloud (browser Speech Synthesis API)

Goals: richer **free** TTS controls using voices already exposed by the OS/browser, plus clearer UI.

Implemented in:

- **`apps/desktop/features/reader/use-tts-controller.ts`**
  - Enumerates system voices (`voiceschanged`), sorts with English-first, labels online vs offline.
  - **Play / pause / resume / stop** mapped to **`speechSynthesis`** and utterance refs.
  - **Skip ±10 seconds** implemented by estimating character position (~14 chars/sec at rate 1, scaled by **`rate`**), cancelling, and restarting from a new substring.
  - **Rate, pitch, volume** with sensible clamps.
  - **Progress** tracked via **`onboundary`** (+ rough live estimate while speaking).
  - Preferences persisted in **`localStorage`** (`booksync.tts.prefs.v1`).
- **`apps/desktop/features/reader/components/reader-audio-controls.tsx`**
  - **Read aloud** controls when idle vs active (±10 s, pause/play, stop, thin progress indicator).
  - **Voice** popover: voice `<select>` plus sliders for speed, pitch, volume; UX hint for installing Windows **Natural** voices.
  - **Linked audiobook** row unchanged in spirit: **±15 s** seek, follow toggle; separated visually from read-aloud.
- **`apps/desktop/features/reader/reader-client.tsx`**
  - Wires **`useTtsController`** props into **`ReaderAudioControls`** (the exact props depend on current file state).

Human-sounding voices (no extra code):

- Install **Natural** voices in Windows (**Settings → Time & language → Speech**).
- Optionally use **Microsoft Edge**: exposes **online** neural voices labeled in the picker.

## Backend: alignment transcription (Whisper / faster-whisper)

File: **`apps/backend/app/services/alignment/auto_alignment/transcription.py`**

- Default Whisper size moved toward **`small`** via **`BOOKSYNC_WHISPER_MODEL`** default (better wording/phonetics vs **`base`**; heavier).
- **`BOOKSYNC_WHISPER_DEVICE`** / **`BOOKSYNC_WHISPER_COMPUTE`**: **`auto`** picks CUDA **`float16`** when available else CPU **`int8`**.
- **`BOOKSYNC_WHISPER_BEAM`** (default **5**).
- Decoding tightened for stability: **`beam_size`**, **`vad_filter`** with silence tuning, **`condition_on_previous_text`**, **`temperature`** ladder, thresholds for compression and silence.

Environment documentation: root **`.env.example`** Whisper section.

## Backend: optional neural TTS APIs (Piper + Edge)

Service code lives under **`apps/backend/app/services/tts/`**:

| Module | Role |
| --- | --- |
| **`base.py`** | **`TtsVoice`**, **`TtsEngineInfo`** dataclasses. |
| **`edge_engine.py`** | **`edge-tts`**: streamed **MPEG** audio; many online Microsoft neural voices (requires internet). |
| **`piper_engine.py`** | **Piper** offline **WAV**: curated Hugging Face voice URLs, **`storage/tts/piper/`** installs, **`POST /tts/piper/download`**. **`BOOKSYNC_PIPER_DIR`** override. |
| **`registry.py`** | **`list_engines`**, **`synthesize_sync`** (Piper), **`synthesize_async`** (Edge stream). |

HTTP routes: **`apps/backend/app/api/routes/tts.py`**

- **`GET /tts/engines`** — engine metadata; Piper responses include **`recommended_voices`** with **`installed`** flags.
- **`POST /tts/synthesize`** — **`engine`** **`piper`** | **`edge`**, **`voice`**, **`text`**, **`rate`**, **`pitch`**, **`volume`**.
- **`POST /tts/piper/download`** — download a curated Piper voice ONNX + JSON.

The router is **`include_router`**’d from **`apps/backend/app/main.py`** so these paths appear in OpenAPI at **`/docs`**.

**Dependencies:** not in core **`requirements.txt`**; install when needed:

```text
pip install edge-tts
pip install piper-tts
```

Without them, **`GET /tts/engines`** still runs but engines report **`available: false`** and synthesis returns **503** with an install hint.

**Frontend integration status:** the reader still uses **browser** speech for read-aloud. Calling **`POST /tts/synthesize`** from the UI (e.g. `<audio>` element with skip/seek) is a natural next step if you want Piper/Edge in-app.

## Frontend: unified read-aloud (system + Piper + Edge)

The reader now drives all three engines through one controller. Storage key bumped to **`booksync.tts.prefs.v2`** (engine, per-engine voice, rate, pitch, volume).

- **`apps/desktop/features/reader/use-tts-controller.ts`** — single hook, **`engineId: 'system' | 'edge' | 'piper'`**.
  - On mount, fetches **`GET /tts/engines`** and merges results with browser **`speechSynthesis`** voices.
  - **`system`** path: unchanged (**`SpeechSynthesisUtterance`** + char-offset skip).
  - **`edge`** / **`piper`** path: **`POST /tts/synthesize`** → audio Blob → **`HTMLAudioElement`** play, with true **`currentTime`**-based skip ±10 s, real pause/resume/stop, and **`timeupdate`**-driven progress.
  - **`downloadPiperVoice(id)`** wraps **`POST /tts/piper/download`**, then refreshes engines.
  - Per-engine voice memory: switching engines preserves each engine's last selection.
  - Surface state added: **`loadingEngines`**, **`loading`**, **`error`**, **`piperRecommendedVoices`**, **`piperDownloadingId`**.
- **`apps/desktop/features/reader/components/reader-audio-controls.tsx`**
  - Wider Voice popover (340 px) with three engine pills (System / Edge / Piper); pills disable when engine reports **`available: false`** and show an install-hint tooltip.
  - Voice **`<select>`** is **`<optgroup>`**-grouped by language, English-first.
  - Piper section lists curated voices with per-row **Download** button (spinner while downloading) and an *Installed* badge after success; an amber notice appears if the **`piper`** package isn't installed.
  - Inline error banner for synth/download failures; **`aria-label`** / **`aria-live`** on transport buttons and progress.
- **`apps/desktop/features/reader/reader-client.tsx`** — passes the new fields (engines, downloads, error) into the panel.

**Dependencies (still optional):** **`apps/backend/requirements-tts.txt`** ships with **`edge-tts>=6.1.0`** and **`piper-tts>=1.2.0`** so backends can be enabled in one command.

**Verified:** **`npm run build`** in **`apps/desktop`** is clean; **`/tts/engines`** returns the curated Piper recommendations even without the optional packages installed.

## How the project was run (dev smoke)

Typical two-terminal flow from the root **`README.md`**:

1. **Backend:** `cd apps/backend`, activate **`.venv`**, `pip install -r requirements.txt`, then `uvicorn app.main:app --reload` (port **8000**).
2. **Frontend:** `cd apps/desktop`, `npm install`, `npm run dev` (port **3000**).

URLs: app **`http://localhost:3000`**, API **`http://localhost:8000`**, Swagger **`http://localhost:8000/docs`**.

## Follow-ups (from session discussion)

- ~~Wire **Piper** and/or **Edge** synthesis into the reader UI~~ — **shipped** (engine tabs, audio element, true seek).
- ~~Add **`requirements-tts.txt`**~~ — **shipped**.
- Validate **Piper** **`PiperVoice.synthesize`** arguments against the installed **`piper-tts`** version (API drift across versions). The current code wraps the call with a **`TypeError`** fallback to the no-keyword form, but a real install + smoke test is still needed.
- Settings page entry to surface engine/voice selection outside the reader header (currently only reachable while a book is open).
- Keyboard shortcut audit (space = play/pause, ←/→ = skip) — handoff item #7.

---

*Generated for maintainers as a consolidated session log; amend as shipped behavior evolves.*
