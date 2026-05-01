from pydantic import BaseModel, Field, model_validator

from app.schemas.reader import TextSegmentRead


class SegmentTimingAnchorRead(BaseModel):
    id: str
    book_id: str
    audio_asset_id: str
    segment_id: str
    start_time_seconds: float
    end_time_seconds: float | None
    confidence_score: float | None
    source_type: str

    model_config = {"from_attributes": True}


class SegmentTimingAnchorWithSegmentRead(SegmentTimingAnchorRead):
    segment: TextSegmentRead


class SegmentTimingAnchorCreate(BaseModel):
    segment_id: str
    audio_asset_id: str
    start_time_seconds: float = Field(ge=0)
    end_time_seconds: float | None = Field(default=None, ge=0)
    confidence_score: float | None = Field(default=None, ge=0, le=1)
    source_type: str

    @model_validator(mode="after")
    def validate_time_range(self):
        if self.end_time_seconds is not None and self.end_time_seconds < self.start_time_seconds:
            raise ValueError("end_time_seconds must be greater than or equal to start_time_seconds")
        if self.source_type not in {"auto", "manual"}:
            raise ValueError("source_type must be 'auto' or 'manual'")
        return self


class SegmentTimingAnchorUpdate(BaseModel):
    start_time_seconds: float | None = Field(default=None, ge=0)
    end_time_seconds: float | None = Field(default=None, ge=0)
    confidence_score: float | None = Field(default=None, ge=0, le=1)
    source_type: str | None = None

    @model_validator(mode="after")
    def validate_source_type(self):
        if self.source_type is not None and self.source_type not in {"auto", "manual"}:
            raise ValueError("source_type must be 'auto' or 'manual'")
        if (
            self.start_time_seconds is not None
            and self.end_time_seconds is not None
            and self.end_time_seconds < self.start_time_seconds
        ):
            raise ValueError("end_time_seconds must be greater than or equal to start_time_seconds")
        return self


class SegmentTimingAnchorIngestRequest(BaseModel):
    anchors: list[SegmentTimingAnchorCreate] | None = None
    segment_id: str | None = None
    audio_asset_id: str | None = None
    start_time_seconds: float | None = Field(default=None, ge=0)
    end_time_seconds: float | None = Field(default=None, ge=0)
    confidence_score: float | None = Field(default=None, ge=0, le=1)
    source_type: str | None = None

    @model_validator(mode="after")
    def validate_payload(self):
        if self.anchors:
            return self

        required_fields = [
            self.segment_id,
            self.audio_asset_id,
            self.start_time_seconds,
            self.source_type,
        ]
        if any(value is None for value in required_fields):
            raise ValueError("Single anchor payload requires segment_id, audio_asset_id, start_time_seconds, and source_type")

        if self.source_type not in {"auto", "manual"}:
            raise ValueError("source_type must be 'auto' or 'manual'")

        if self.end_time_seconds is not None and self.end_time_seconds < self.start_time_seconds:
            raise ValueError("end_time_seconds must be greater than or equal to start_time_seconds")

        return self

    def to_anchor_creates(self) -> list[SegmentTimingAnchorCreate]:
        if self.anchors:
            return self.anchors
        return [
            SegmentTimingAnchorCreate(
                segment_id=self.segment_id,
                audio_asset_id=self.audio_asset_id,
                start_time_seconds=self.start_time_seconds,
                end_time_seconds=self.end_time_seconds,
                confidence_score=self.confidence_score,
                source_type=self.source_type,
            )
        ]


class SegmentTimingAnchorIngestResponse(BaseModel):
    anchors: list[SegmentTimingAnchorRead]


class AlignmentRunRequest(BaseModel):
    book_id: str
    audio_asset_id: str


class AlignmentRunResponse(BaseModel):
    book_id: str
    audio_asset_id: str
    anchors_created: int
    anchors_updated: int
    segments_considered: int
    segments_matched: int
    segments_unmatched: int
    segments_skipped_existing: int
    low_confidence_skipped: int
    transcript_chunks: int
    duration_seconds: float
    unmatched_segment_ids: list[str] = Field(default_factory=list)
