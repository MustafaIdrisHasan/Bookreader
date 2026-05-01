from pathlib import Path

from app.services.pdf.pdf_extractor import extract_pdf_book


def _write_simple_pdf(target_path: Path) -> None:
    content = "\n".join(
        [
            "BT",
            "/F1 18 Tf",
            "72 720 Td",
            "(Chapter 1) Tj",
            "0 -24 Td",
            "(First paragraph.) Tj",
            "0 -24 Td",
            "(Second paragraph.) Tj",
            "ET",
        ]
    ).encode("latin-1")

    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(content)).encode("ascii") + b" >>\nstream\n" + content + b"\nendstream",
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for index, body in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf.extend(f"{index} 0 obj\n".encode("ascii"))
        pdf.extend(body)
        pdf.extend(b"\nendobj\n")

    xref_offset = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010d} 00000 n \n".encode("ascii"))

    pdf.extend(
        "\n".join(
            [
                "trailer",
                f"<< /Size {len(objects) + 1} /Root 1 0 R >>",
                "startxref",
                str(xref_offset),
                "%%EOF",
            ]
        ).encode("ascii")
    )

    target_path.write_bytes(pdf)


def test_extract_pdf_book_returns_chapters_and_paragraphs(tmp_path: Path) -> None:
    pdf_path = tmp_path / "sample_book.pdf"
    _write_simple_pdf(pdf_path)

    extracted_book = extract_pdf_book(str(pdf_path))

    assert extracted_book.title == "sample_book"
    assert extracted_book.chapters
    assert extracted_book.chapters[0].title == "Chapter 1"
    joined_text = " ".join(paragraph.text for paragraph in extracted_book.chapters[0].paragraphs)
    assert "First paragraph." in joined_text
    assert extracted_book.chapters[0].paragraphs[0].start_locator == "page:1#p:0"
    assert extracted_book.chapters[0].paragraphs[0].sentences[0].start_locator == "page:1#p:0#s:0"
