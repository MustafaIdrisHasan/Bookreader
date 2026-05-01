from argparse import ArgumentParser
from pathlib import Path
import logging
import sys


BACKEND_ROOT = Path(__file__).resolve().parents[1]

if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db.session import SessionLocal  # noqa: E402
from app.services.alignment.auto_alignment.alignment_pipeline import run_alignment_pipeline  # noqa: E402


def parse_args() -> ArgumentParser:
    parser = ArgumentParser(description="Run automatic audio-text alignment for a book.")
    parser.add_argument("--book", required=True, help="Book ID")
    parser.add_argument("--audio", required=True, help="Audio asset ID")
    return parser


def main() -> int:
    logging.basicConfig(level=logging.INFO)
    parser = parse_args()
    args = parser.parse_args()

    with SessionLocal() as session:
        summary = run_alignment_pipeline(
            session,
            book_id=args.book,
            audio_asset_id=args.audio,
        )

    print(summary)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
