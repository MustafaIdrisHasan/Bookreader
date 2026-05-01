from app.services.epub.epub_parser import extract_epub_book


def extract_epub_structure(epub_path: str):
    return extract_epub_book(epub_path).chapters
