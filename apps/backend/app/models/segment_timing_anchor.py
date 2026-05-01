import uuid

from sqlalchemy import Float, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class SegmentTimingAnchor(Base):
    __tablename__ = "segment_timing_anchors"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    book_id: Mapped[str] = mapped_column(ForeignKey("books.id", ondelete="CASCADE"), nullable=False)
    audio_asset_id: Mapped[str] = mapped_column(ForeignKey("audio_assets.id", ondelete="CASCADE"), nullable=False)
    segment_id: Mapped[str] = mapped_column(ForeignKey("text_segments.id", ondelete="CASCADE"), nullable=False)
    start_time_seconds: Mapped[float] = mapped_column(Float, nullable=False)
    end_time_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    confidence_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    source_type: Mapped[str] = mapped_column(String, nullable=False)

    book = relationship("Book", back_populates="segment_timing_anchors")
    audio_asset = relationship("AudioAsset", back_populates="segment_timing_anchors")
    segment = relationship("TextSegment", back_populates="timing_anchors")
