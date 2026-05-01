from dataclasses import dataclass


@dataclass
class ExtractedSentence:
    text: str
    start_locator: str
    end_locator: str


@dataclass
class ExtractedParagraph:
    text: str
    start_locator: str
    end_locator: str
    sentences: list[ExtractedSentence]


@dataclass
class ExtractedChapter:
    title: str
    order_index: int
    start_locator: str
    end_locator: str
    paragraphs: list[ExtractedParagraph]


@dataclass
class ExtractedBook:
    title: str
    chapters: list[ExtractedChapter]
