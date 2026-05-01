from pathlib import Path

from ebooklib import epub

from app.services.epub.epub_parser import extract_epub_book


def _write_simple_epub(target_path: Path) -> None:
    book = epub.EpubBook()
    book.set_identifier("booksync-test")
    book.set_title("EPUB Sample")
    book.set_language("en")

    chapter_1 = epub.EpubHtml(title="Chapter One", file_name="chapter-1.xhtml", lang="en")
    chapter_1.content = "<h1>Chapter One</h1><p>First EPUB paragraph.</p>"

    chapter_2 = epub.EpubHtml(title="Chapter Two", file_name="chapter-2.xhtml", lang="en")
    chapter_2.content = "<h1>Chapter Two</h1><p>Second EPUB paragraph.</p>"

    book.add_item(chapter_1)
    book.add_item(chapter_2)
    book.toc = (chapter_1, chapter_2)
    book.spine = ["nav", chapter_1, chapter_2]
    book.add_item(epub.EpubNcx())
    book.add_item(epub.EpubNav())

    epub.write_epub(str(target_path), book)


def test_extract_epub_book_returns_structured_chapters(tmp_path: Path) -> None:
    epub_path = tmp_path / "sample.epub"
    _write_simple_epub(epub_path)

    extracted_book = extract_epub_book(str(epub_path))

    assert extracted_book.title == "EPUB Sample"
    assert len(extracted_book.chapters) == 2
    assert extracted_book.chapters[0].title == "Chapter One"
    assert extracted_book.chapters[0].paragraphs[0].text == "First EPUB paragraph."
    assert extracted_book.chapters[0].paragraphs[0].start_locator == "chapter-1.xhtml#p:0"
    assert extracted_book.chapters[0].paragraphs[0].sentences[0].start_locator == "chapter-1.xhtml#p:0#s:0"
