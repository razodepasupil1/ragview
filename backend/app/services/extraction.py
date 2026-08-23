

import pymupdf


class ExtractionError(Exception):
    pass


def extract_pages(pdf_bytes: bytes) -> list[tuple[int, str]]:
    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise ExtractionError(f"Could not open PDF: {exc}") from exc

    pages: list[tuple[int, str]] = []
    for i, page in enumerate(doc, start=1):
        text = page.get_text().strip()
        if text:
            pages.append((i, text))

    doc.close()

    if not pages:
        raise ExtractionError(
            "No extractable text found — likely a scanned PDF with no text layer (needs OCR, not yet supported)."
        )

    return pages
