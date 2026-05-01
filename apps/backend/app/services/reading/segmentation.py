import re

from app.services.reading.types import ExtractedParagraph, ExtractedSentence


# Split on sentence-ending punctuation followed by whitespace and an uppercase start.
# Unicode ranges À-ž cover accented Latin letters (French, German, Spanish, etc.)
# Curly quotes ‘’“” are also valid sentence-starters.
_SENTENCE_SPLIT_RE = re.compile(
    r"(?<=[.!?])\s+(?=[A-ZÀ-ž‘’“”\"'])"
)

# Titles and abbreviations whose trailing period must NOT trigger a split.
_ABBREV_RE = re.compile(
    r"\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|Rev|Gen|Sgt|Cpl|Pvt|Lt|Col|Maj|Adm|Capt"
    r"|Ave|Blvd|St|Rd|Dept|Corp|Inc|Ltd|Co|vs|etc|al"
    r"|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec"
    r"|Fig|No|Vol|pp|cf|e\.g|i\.e)\.$",
    re.IGNORECASE,
)


def split_sentences(text: str, paragraph_locator: str) -> list[ExtractedSentence]:
    raw = _SENTENCE_SPLIT_RE.split(text)

    # Re-join any fragment whose predecessor ends with a known abbreviation
    merged: list[str] = []
    for part in raw:
        if merged and _ABBREV_RE.search(merged[-1].rstrip()):
            merged[-1] += " " + part
        else:
            merged.append(part)

    chunks = [c.strip() for c in merged if c.strip()]
    if not chunks:
        chunks = [text.strip()] if text.strip() else []

    return [
        ExtractedSentence(
            text=chunk,
            start_locator=f"{paragraph_locator}#s:{index}",
            end_locator=f"{paragraph_locator}#s:{index}",
        )
        for index, chunk in enumerate(chunks)
    ]


def build_paragraph(text: str, paragraph_locator: str) -> ExtractedParagraph:
    normalized_text = text.strip()
    return ExtractedParagraph(
        text=normalized_text,
        start_locator=paragraph_locator,
        end_locator=paragraph_locator,
        sentences=split_sentences(normalized_text, paragraph_locator),
    )
