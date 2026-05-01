# Phase 10: Packaging — Prep and Verification Checklist

## Goal

Package BookSync as a distributable desktop application: static frontend, bundled FastAPI backend as a Tauri sidecar, native file dialogs, icons, and installers.

---

## Current State (Post Phase 9)

| Component | Status |
|-----------|--------|
| Tauri scaffold | ✅ Compiles, `tauri:dev` opens window via `devUrl` |
| Frontend | Next.js with `output: "standalone"` — **mismatch** with `frontendDist: "../out"` |
| Backend | Not bundled; runs via `uvicorn` in dev |
| File picking | HTML `<input type="file">` — to be replaced with Tauri dialog plugin |
| Icons | Placeholder README in `src-tauri/icons/` |

**Known mismatch:** `output: "standalone"` produces a Node server bundle, not static files. Tauri expects `frontendDist: "../out"` from `next export`. Production build will fail or show wrong content until this is resolved.

---

## Four Things Most Likely to Break

### 1. Sidecar path / target-triple mismatch

Tauri sidecars are picky. `externalBin` paths are relative to `src-tauri/tauri.conf.json`, and for bundled sidecars Tauri expects binaries with a `-$TARGET_TRIPLE` suffix for each platform/arch, e.g.:
- `booksync-backend-x86_64-pc-windows-msvc`
- `booksync-backend-aarch64-apple-darwin`
- `booksync-backend-x86_64-unknown-linux-gnu`

If the filename or location is off, the app builds but the sidecar won’t launch.

**Mitigation:**
- Put the packaged backend where `tauri.conf.json` expects it
- Match the sidecar name exactly in both `externalBin` and `Command.create(...)`
- Build/test once per target architecture, not just once on your dev machine

---

### 2. PyInstaller missing hidden imports / data files

PyInstaller often produces a binary that “builds fine” but crashes at runtime because dynamic imports, model files, package metadata, templates, or static assets were not bundled. This is especially common with FastAPI/Uvicorn stacks and ML-related packages.

**Mitigation:**
- Prefer a dedicated runtime entrypoint like `run_backend.py`
- Use a `.spec` file if needed, not just a one-line command
- Add hidden imports explicitly for anything dynamically imported
- **Test the packaged backend standalone first** before trying to launch it through Tauri

This is the classic trapdoor.

---

### 3. Tauri v2 plugin wiring and permissions

For native file dialogs, Tauri v2 uses the dialog plugin, and plugin setup/permissions can trip people up. The dialog APIs are provided by the plugin system, and Tauri’s permissions model is stricter in v2.

**Mitigation:**
- Use the Tauri dialog plugin consistently for file picking
- Double-check plugin installation/setup on both Rust and JS sides
- Verify permissions/capabilities are configured for the windows that need them
- Test file picking in the packaged app, not just in `tauri dev`

---

### 4. Frontend build mode mismatch

Tauri packaging wants static frontend assets or another deliberate runtime strategy. If the app is configured one way for Next dev and another for Tauri production, builds can succeed but open a blank or broken window.

**Mitigation:**
- Decide explicitly between:
  - **Static export** (`output: "export"`) for production → `next build` produces `out/`
  - **Sidecar server** approach for frontend delivery (if you want to run Next in production)
- Don’t leave dev and production using fundamentally different assumptions

---

## Recommended Phase 10 Order

Do the work in this sequence to avoid debugging multiple systems at once:

1. **Package backend with PyInstaller** — verify it runs by itself
2. **Wire it as a Tauri sidecar** — verify launch
3. **Fix frontend API base URL** — for packaged runtime (sidecar exposes API on localhost)
4. **Fix frontend build** — `output: "export"` + `frontendDist: "../out"` alignment
5. **Replace file inputs with Tauri dialogs**
6. **Add icons and build installers**

---

## Phase 10 Verification Checklist Prompt

Use this as a prompt when asking Cursor to verify or implement Phase 10 packaging:

```
Verify Phase 10 packaging in this order. Do not skip steps.

1. **Backend standalone** — In apps/backend:
   - Ensure run_backend.py (or equivalent) exists and starts uvicorn
   - Create/update PyInstaller .spec with hidden imports for FastAPI, uvicorn, SQLAlchemy, etc.
   - Build the binary: pyinstaller booksync_backend.spec (or equivalent)
   - Run the built binary by itself. Verify:
     - It starts and listens on a port
     - GET /health returns 200
     - No ImportError, no missing module crashes
   - Document the exact binary path and target-triple suffix

2. **Sidecar wiring** — In src-tauri/:
   - Add externalBin for the backend binary with correct path
   - Ensure binary name matches TARGET_TRIPLE suffix for the current platform
   - In Rust, use Command::new_sidecar(...) to launch it
   - Verify: tauri dev and tauri build both launch the sidecar
   - Verify: sidecar stdout/stderr are logged or visible for debugging

3. **Frontend API URL** — In apps/desktop:
   - Ensure API_BASE or equivalent resolves to the sidecar's URL (e.g. http://127.0.0.1:PORT) when running in Tauri
   - Use Tauri's resources or env to pass the port if dynamic
   - Verify: packaged app can reach the backend

4. **Frontend build mode** — In apps/desktop:
   - Change next.config.js to output: "export" for static build
   - Ensure frontendDist in tauri.conf.json points to the output dir (e.g. ../out)
   - Run next build and confirm out/ is populated
   - Run tauri build and confirm the window loads the app (no blank screen)

5. **Tauri dialog plugin** — If replacing file inputs:
   - Add @tauri-apps/plugin-dialog to Cargo.toml and capabilities
   - Add plugin-dialog to JS and configure permissions
   - Replace HTML file inputs with open() from the dialog plugin
   - Test in packaged app

6. **Icons and installers** — Add icon assets, run tauri build, verify installer output

Report any mismatch or failure at the step where it occurred. Do not proceed to the next step until the current step passes.
```

---

## References

- [Tauri v2: Embedding External Binaries (Sidecars)](https://v2.tauri.app/develop/sidecar/)
- [Tauri v2: @tauri-apps/plugin-dialog](https://tauri.app/reference/javascript/dialog/)
- Phase 9 report: `docs/phases/phase-9-polish-and-packaging.md`
