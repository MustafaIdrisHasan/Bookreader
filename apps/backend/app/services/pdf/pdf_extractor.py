from pathlib import Path

from pypdf import PdfReader

from app.services.reading.types import ExtractedBook, ExtractedChapter, ExtractedParagraph
from app.services.reading.segmentation import build_paragraph


def _normalize_paragraphs(text: str, page_number: int, paragraph_offset: int) -> list[ExtractedParagraph]:
    chunks = [chunk.strip() for chunk in text.replace("\r", "\n").split("\n\n")]
    normalized_chunks = [chunk.replace("\n", " ") for chunk in chunks if chunk]
    return [
        build_paragraph(chunk, f"page:{page_number}#p:{paragraph_offset + index}")
        for index, chunk in enumerate(normalized_chunks)
    ]


def _detect_heading(text: str) -> str | None:
    for raw_line in text.splitlines()[:8]:
        line = raw_line.strip()
        if not line:
            continue
        lowered = line.lower()
        if lowered.startswith("chapter ") or lowered.startswith("prologue") or lowered.startswith("epilogue"):
            return line
        if line.isupper() and 4 <= len(line) <= 80:
            return line.title()
    return None


def extract_pdf_book(pdf_path: str) -> ExtractedBook:
    reader = PdfReader(pdf_path, strict=False)
    current_title = "Opening Pages"
    current_start_page = 1
    current_paragraphs: list[ExtractedParagraph] = []
    chapters: list[ExtractedChapter] = []

    try:
        pages = reader.pages
        for index, page in enumerate(pages, start=1):
            text = page.extract_text() or ""
            heading = _detect_heading(text)

            if heading and current_paragraphs:
                chapters.append(
                    ExtractedChapter(
                        title=current_title,
                        order_index=len(chapters),
                        start_locator=f"page:{current_start_page}",
                        end_locator=f"page:{index - 1}",
                        paragraphs=current_paragraphs,
                    )
                )
                current_title = heading
                current_start_page = index
                current_paragraphs = []
            elif not chapters and index == 1 and heading:
                current_title = heading

            current_paragraphs.extend(_normalize_paragraphs(text, index, len(current_paragraphs)))

            if index % 10 == 0 and current_paragraphs:
                chapters.append(
                    ExtractedChapter(
                        title=current_title if current_title != "Opening Pages" else f"Pages {current_start_page}-{index}",
                        order_index=len(chapters),
                        start_locator=f"page:{current_start_page}",
                        end_locator=f"page:{index}",
                        paragraphs=current_paragraphs,
                    )
                )
                current_title = f"Pages {index + 1}-{min(index + 10, len(pages))}"
                current_start_page = index + 1
                current_paragraphs = []

        if current_paragraphs or not chapters:
            chapters.append(
                ExtractedChapter(
                    title=current_title if current_title else "Book",
                    order_index=len(chapters),
                    start_locator=f"page:{current_start_page}",
                    end_locator=f"page:{len(pages) or current_start_page}",
                    paragraphs=current_paragraphs
                    or [
                        build_paragraph(
                            "No extractable text found on this PDF yet.",
                            f"page:{current_start_page}#p:0",
                        )
                    ],
                )
            )

        return ExtractedBook(title=Path(pdf_path).stem, chapters=chapters)
    finally:
        closer = getattr(reader, "close", None)
        if callable(closer):
            closer()
