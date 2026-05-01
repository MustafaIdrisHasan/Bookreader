"""
Build the BookSync backend into a standalone executable via PyInstaller.

Usage:
    python build_backend.py

The output is placed in dist/booksync-backend/.
After building, rename the executable with the target-triple suffix
for Tauri sidecar integration:

  Windows x64:  booksync-backend-x86_64-pc-windows-msvc.exe
  macOS ARM:    booksync-backend-aarch64-apple-darwin
  Linux x64:    booksync-backend-x86_64-unknown-linux-gnu
"""
import platform
import shutil
import subprocess
import sys
from pathlib import Path


SPEC_FILE = Path(__file__).parent / "booksync_backend.spec"
DIST_DIR = Path(__file__).parent / "dist"

TARGET_TRIPLES = {
    ("Windows", "AMD64"): "x86_64-pc-windows-msvc",
    ("Windows", "x86_64"): "x86_64-pc-windows-msvc",
    ("Darwin", "arm64"): "aarch64-apple-darwin",
    ("Darwin", "x86_64"): "x86_64-apple-darwin",
    ("Linux", "x86_64"): "x86_64-unknown-linux-gnu",
    ("Linux", "aarch64"): "aarch64-unknown-linux-gnu",
}


def detect_target_triple() -> str:
    system = platform.system()
    machine = platform.machine()
    triple = TARGET_TRIPLES.get((system, machine))
    if not triple:
        print(f"Warning: unknown platform {system}/{machine}, using generic name")
        return ""
    return triple


def main() -> None:
    if not SPEC_FILE.exists():
        print(f"Error: spec file not found at {SPEC_FILE}")
        sys.exit(1)

    print("Building BookSync backend with PyInstaller...")
    result = subprocess.run(
        [sys.executable, "-m", "PyInstaller", str(SPEC_FILE), "--noconfirm"],
        cwd=str(SPEC_FILE.parent),
    )

    if result.returncode != 0:
        print("PyInstaller build failed.")
        sys.exit(result.returncode)

    triple = detect_target_triple()
    if not triple:
        print(f"Build complete. Output in {DIST_DIR / 'booksync-backend'}")
        return

    source_dir = DIST_DIR / "booksync-backend"
    ext = ".exe" if platform.system() == "Windows" else ""
    source_exe = source_dir / f"booksync-backend{ext}"
    target_exe = source_dir / f"booksync-backend-{triple}{ext}"

    if source_exe.exists() and not target_exe.exists():
        shutil.copy2(source_exe, target_exe)
        print(f"Copied sidecar binary: {target_exe.name}")

    print(f"Build complete. Sidecar binary: {target_exe}")
    print(f"\nTo test standalone: {source_exe}")


if __name__ == "__main__":
    main()
