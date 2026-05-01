from datetime import datetime
import uuid

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Book(Base):
    __tablename__ = "books"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    title: Mapped[str] = mapped_column(String, nullable=False)
    author: Mapped[str | None] = mapped_column(String, nullable=True)
    cover_image_path: Mapped[str | None] = mapped_column(String, nullable=True)
    pdf_path: Mapped[str | None] = mapped_column(String, nullable=True)
    epub_path: Mapped[str | None] = mapped_column(String, nullable=True)
    preferred_text_source: Mapped[str | None] = mapped_column(String, nullable=True)
    preferred_display_mode: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )

    audio_assets = relationship(
        "AudioAsset",
        back_populates="book",
        cascade="all, delete-orphan",
        order_by="AudioAsset.part_number",
    )
    chapters = relationship(
        "Chapter",
        back_populates="book",
        cascade="all, delete-orphan",
        order_by="Chapter.order_index",
    )
    reading_progress = relationship(
        "ReadingProgress",
        back_populates="book",
        cascade="all, delete-orphan",
        uselist=False,
    )
    text_segments = relationship(
        "TextSegment",
        back_populates="book",
        cascade="all, delete-orphan",
        order_by="TextSegment.order_index",
    )
    segment_timing_anchors = relationship(
        "SegmentTimingAnchor",
        back_populates="book",
        cascade="all, delete-orphan",
        order_by="SegmentTimingAnchor.start_time_seconds",
    )
