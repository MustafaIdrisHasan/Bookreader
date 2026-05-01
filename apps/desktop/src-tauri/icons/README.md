# App Icons

Place icon files here before building. Tauri requires:

- `32x32.png`
- `128x128.png`
- `128x128@2x.png`
- `icon.icns` (macOS)
- `icon.ico` (Windows)

You can generate all sizes from a single source icon using the Tauri CLI:

```bash
npm run tauri icon path/to/source-icon.png
```

The source icon should be at least 1024×1024 px with transparency support (PNG).
