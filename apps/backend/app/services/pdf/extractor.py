from app.services.pdf.pdf_extractor import extract_pdf_book


def extract_pdf_structure(pdf_path: str):
    return extract_pdf_book(pdf_path).chapters
