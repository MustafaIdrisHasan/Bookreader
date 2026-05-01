"""
BookSync backend entrypoint for PyInstaller packaging.

Starts the FastAPI application via uvicorn programmatically.
In development, use `uvicorn app.main:app --reload` instead.
"""
import os
import sys

import uvicorn


def main() -> None:
    host = os.getenv("BOOKSYNC_HOST", "127.0.0.1")
    port = int(os.getenv("BOOKSYNC_PORT", "8000"))

    uvicorn.run(
        "app.main:app",
        host=host,
        port=port,
        log_level="info",
    )


if __name__ == "__main__":
    # When running from a PyInstaller bundle, the working directory
    # may not be the backend source root. Ensure the app package
    # is importable by adding the directory containing this script.
    script_dir = os.path.dirname(os.path.abspath(__file__))
    if script_dir not in sys.path:
        sys.path.insert(0, script_dir)

    main()
