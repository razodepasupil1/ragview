"""
PDF-only for Sprint 2, on purpose — PPTX/DOCX extraction is Sprint 3's
addition alongside the multi-document UI, not because it's technically
different (python-pptx/python-docx are similarly simple), but because
Sprint 2's job is proving the pipeline works end to end on one format
before widening it.
"""

import pymupdf


class ExtractionError(Exception):
    pass


def extract_pages(pdf_bytes: bytes) -> list[tuple[int, str]]:
    """
    Returns [(page_number, text), ...], 1-indexed, skipping blank pages
    (scanned-image pages with no text layer produce empty strings here —
    that's the OCR gap flagged back in the format discussion, still not
    handled, and this is where it would need to plug in).
    """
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
