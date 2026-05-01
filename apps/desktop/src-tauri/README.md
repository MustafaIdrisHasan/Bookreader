# Tauri (planned)

Tauri will be wired here to wrap the Next.js frontend as a desktop application.

To add Tauri, run from `apps/desktop`:

```bash
npm install --save-dev @tauri-apps/cli
npx tauri init
```

This will create the Rust project structure. Point the Tauri webview to the Next.js dev server or built output.
