import uuid

from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class TextSegment(Base):
    __tablename__ = "text_segments"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    book_id: Mapped[str] = mapped_column(ForeignKey("books.id", ondelete="CASCADE"), nullable=False)
    chapter_id: Mapped[str] = mapped_column(ForeignKey("chapters.id", ondelete="CASCADE"), nullable=False)
    segment_type: Mapped[str] = mapped_column(String, nullable=False)
    content: Mapped[str] = mapped_column(String, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False)
    start_locator: Mapped[str] = mapped_column(String, nullable=False)
    end_locator: Mapped[str] = mapped_column(String, nullable=False)

    book = relationship("Book", back_populates="text_segments")
    chapter = relationship("Chapter", back_populates="text_segments")
    timing_anchors = relationship(
        "SegmentTimingAnchor",
        back_populates="segment",
        cascade="all, delete-orphan",
        order_by="SegmentTimingAnchor.start_time_seconds",
    )
