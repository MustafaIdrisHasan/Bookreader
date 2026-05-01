# Handoff for Claude / next coding agent

Read this **before** making large edits. Treat it as marching orders plus a prioritized idea backlog.

## Start here (context files)

1. **[SESSION-CHANGES-read-aloud-tts-and-repo.md](SESSION-CHANGES-read-aloud-tts-and-repo.md)** — What already shipped recently (docs layout, read-aloud UI, Whisper defaults, Piper/Edge API stubs).
2. **[cursor.md](cursor.md)** — Long-form project truths: architecture, prior decisions, file map.
3. **[IMPROVEMENTS.md](IMPROVEMENTS.md)** — Existing backlog; merge new ideas rather than duplicating.
4. Root **[README.md](../README.md)** — Quick start, ports, env vars.

## Where the codebase stands

- **Stack:** FastAPI + SQLite backend (`apps/backend/`), Next.js 14 frontend (`apps/desktop/`), Tauri scaffold (`apps/desktop/src-tauri/`).
- **Read-aloud today:** Uses the **browser** Web Speech API only (`features/reader/use-tts-controller.ts`, `reader-audio-controls.tsx`). Preferences live in **`localStorage`** (`booksync.tts.prefs.v1`).
- **Backend TTS (optional):** Routes under **`GET/POST /tts/*`** (`apps/backend/app/api/routes/tts.py` → **`apps/backend/app/services/tts/`**) — Piper (offline WAV) + Edge (online streamed MP3 via **`edge-tts`**). **Not wired into the reader UI yet.** Install **`edge-tts`** / **`piper-tts`** only if you extend the feature.
- **Alignment:** Whisper via **`faster-whisper`** in **`app/services/alignment/auto_alignment/transcription.py`**, configurable with **`BOOKSYNC_WHISPER_*`** env vars (see **`.env.example`**).

Your job is to **improve** quality, cohesion, and user-facing polish while staying aligned with BookSync’s **local-first**, **no subscriptions** philosophy.

---

## Recommended improvement directions

Pick a slice; ship small PR-sized commits rather than rewriting everything.

### 1. Unify read-aloud: browser + backend engines

**Problem:** Piper/Edge exist on the API but the reader ignores them.

**Ideas:**

- Add **`useHybridTtsController`** or extend **`useTtsController`** with an **engine mode**: **`system`** | **`edge`** | **`piper`** (fetch voices from **`GET /tts/engines`** when backend is healthy).
- For Edge/Piper, synthesize chunks (paragraph or sliding window under size limits), play with **`<audio>`** or **AudioContext**, and mirror **pause / resume / stop / ±10–15 s** using **`currentTime`** (more accurate than char skip).
- Piper: surface **`recommended_voices`** and **`POST /tts/piper/download`** in **Settings** or the reader **Voice** panel (progress + errors).
- Keep **system speech** as the zero-install fallback.

### 2. Fix reader rough edges surfaced in logs

Dev logs showed many **`404`** responses for **`GET /books/{id}/segments/{segmentId}`** URLs with **`:** encoded as **`%3A`**. Audit:

- **`lib/api.ts`** segment URL construction vs backend route handlers in **`reader.py`** / **`anchors`**.
- Ensure segment IDs consistently match (`bookId:index` vs stored keys). Add a regression test once fixed.

### 3. Whisper and alignment ergonomics

- Document **recommended** **`BOOKSYNC_WHISPER_MODEL`** per hardware tier in **`doc/SETUP.md`** (tiny on low-RAM laptops, **`small`**/`**medium`** when GPU RAM allows).
- If alignment jobs are slow, consider **duration-based progress events** via WebSocket or SSE (optional stretch).
- Harden **`piper_engine.synthesize_wav`** against **`piper-tts`** API differences; pin a known-good version or branch on **`import`** shape.

### 4. Packaging and offline story

Root README already flags Tauri pointing at **`localhost:3000`**.

- Plan bundled static export or embedded server for **`tauri build`** users.
- Document “fully offline”: **local books + Piper** without Edge.

### 5. Tests and CI

- Expand **`apps/backend/tests/`** around segment APIs and TTS routes (mock **`edge_tts`** / **`piper`**).
- Frontend: Vitest/React Testing Library for **`useTtsController`** helpers (timing math, skip clamps), or **`reader-audio-controls`** snapshots for regression.

### 6. Repo hygiene from early pushes

- **`storage/booksync.db`**, **`test_storage`**, and **`.claude/settings.local.json`** may have landed in Git history review **`doc/cursor.md` / **`IMPROVEMENTS.md`** and **`.gitignore`**; trim sensitive or machine-local blobs if they should not ship.

### 7. UX polish (reader / library)

- Consistent typography and spacing vs **`doc/design/UI-REFERENCE.md`**.
- Keyboard shortcuts: space (play–pause audiobook / TTS), arrows (page/chapter).
- Accessible labels for sliders and **`aria-live`** regions for read-aloud state.

---

## Working agreement

- **Prefer** targeted changes tied to issues above over broad refactors.
- **Preserve** separation: core app works without **`requirements-ml.txt`** (alignment 503 until installed); TTS backends optional with clear UI copy.
- **Run** **`npm run build`** in **`apps/desktop`** and import or **`uvicorn`** smoke test **`apps/backend`** before declaring done.

When you finish a chunk, update **`SESSION-CHANGES-…`** or **`IMPROVEMENTS.md`** with one short bullet so the next agent knows where you stopped.
