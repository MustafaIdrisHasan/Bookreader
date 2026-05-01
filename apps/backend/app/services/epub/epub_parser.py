from pathlib import Path

from bs4 import BeautifulSoup
from ebooklib import ITEM_DOCUMENT
from ebooklib.epub import EpubBook, read_epub

from app.services.reading.types import ExtractedBook, ExtractedChapter, ExtractedParagraph
from app.services.reading.segmentation import build_paragraph


def _document_items_in_spine(book: EpubBook):
    manifest_by_id = {item.get_id(): item for item in book.get_items()}
    for item_id, _ in book.spine:
        item = manifest_by_id.get(item_id)
        if item and item.get_type() == ITEM_DOCUMENT:
            yield item


def _extract_paragraphs(html_content: bytes, chapter_href: str) -> tuple[str | None, list[ExtractedParagraph]]:
    soup = BeautifulSoup(html_content, "html.parser")
    heading = None

    for heading_tag in ("h1", "h2", "title"):
        node = soup.find(heading_tag)
        if node and node.get_text(strip=True):
            heading = node.get_text(strip=True)
            break

    paragraph_nodes = [
        element.get_text(" ", strip=True)
        for element in soup.find_all(["p", "li", "blockquote"])
        if element.get_text(" ", strip=True)
    ]

    if not paragraph_nodes:
        text = soup.get_text("\n", strip=True)
        paragraph_nodes = [line.strip() for line in text.split("\n") if line.strip()]

    return heading, [build_paragraph(text, f"{chapter_href}#p:{index}") for index, text in enumerate(paragraph_nodes)]


def extract_epub_book(epub_path: str) -> ExtractedBook:
    book = read_epub(epub_path)
    chapters: list[ExtractedChapter] = []

    for index, item in enumerate(_document_items_in_spine(book)):
        chapter_href = item.get_name()
        heading, paragraphs = _extract_paragraphs(item.get_content(), chapter_href)
        chapters.append(
            ExtractedChapter(
                title=heading or f"Chapter {index + 1}",
                order_index=index,
                start_locator=chapter_href,
                end_locator=chapter_href,
                paragraphs=paragraphs or [build_paragraph("No readable text found in this chapter yet.", f"{chapter_href}#p:0")],
            )
        )

    if not chapters:
        chapters.append(
            ExtractedChapter(
                title="Book",
                order_index=0,
                start_locator="book-start",
                end_locator="book-start",
                paragraphs=[build_paragraph("No readable text found in this EPUB yet.", "book-start#p:0")],
            )
        )

    title_meta = book.get_metadata("DC", "title")
    resolved_title = (
        title_meta[0][0]
        if title_meta and len(title_meta) > 0 and len(title_meta[0]) > 0
        else Path(epub_path).stem
    )
    return ExtractedBook(title=resolved_title, chapters=chapters)
