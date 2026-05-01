from datetime import datetime
import uuid

from sqlalchemy import DateTime, Float, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ReadingProgress(Base):
    __tablename__ = "reading_progress"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    book_id: Mapped[str] = mapped_column(ForeignKey("books.id", ondelete="CASCADE"), nullable=False, unique=True)
    current_locator: Mapped[str | None] = mapped_column(String, nullable=True)
    completion_percent: Mapped[float] = mapped_column(Float, default=0, nullable=False)
    last_opened_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    book = relationship("Book", back_populates="reading_progress")
