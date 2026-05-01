from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.audio_asset import AudioAsset
from app.models.book import Book
from app.models.chapter import Chapter
from app.models.text_segment import TextSegment
from app.schemas.alignment import (
    SegmentTimingAnchorCreate,
    SegmentTimingAnchorIngestRequest,
    SegmentTimingAnchorIngestResponse,
    SegmentTimingAnchorRead,
    SegmentTimingAnchorUpdate,
    SegmentTimingAnchorWithSegmentRead,
)
from app.services.alignment.anchor_service import (
    attach_anchor,
    bulk_ingest_anchors,
    delete_anchor,
    list_book_anchors,
    list_chapter_anchors,
    to_anchor_read,
    update_anchor,
)

router = APIRouter(tags=["anchors"])


def _ensure_book_exists(db: Session, book_id: str) -> None:
    if not db.get(Book, book_id):
        raise HTTPException(status_code=404, detail="Book not found.")


def _ensure_chapter_exists(db: Session, book_id: str, chapter_id: str) -> None:
    chapter = db.get(Chapter, chapter_id)
    if not chapter or chapter.book_id != book_id:
        raise HTTPException(status_code=404, detail="Chapter not found.")


def _resolve_book_id_for_anchor_create(db: Session, payload: SegmentTimingAnchorCreate) -> str:
    segment = db.get(TextSegment, payload.segment_id)
    audio_asset = db.get(AudioAsset, payload.audio_asset_id)

    if not segment:
        raise HTTPException(status_code=404, detail="Segment not found.")
    if not audio_asset:
        raise HTTPException(status_code=404, detail="Audio asset not found.")
    if segment.book_id != audio_asset.book_id:
        raise HTTPException(status_code=400, detail="segment_id and audio_asset_id must belong to the same book.")

    return segment.book_id


@router.get("/books/{book_id}/anchors", response_model=list[SegmentTimingAnchorWithSegmentRead])
def get_book_anchors(book_id: str, db: Session = Depends(get_db)) -> list[SegmentTimingAnchorWithSegmentRead]:
    _ensure_book_exists(db, book_id)
    return list_book_anchors(db, book_id)


@router.get("/books/{book_id}/anchors/{chapter_id}", response_model=list[SegmentTimingAnchorWithSegmentRead])
def get_book_chapter_anchors(
    book_id: str,
    chapter_id: str,
    db: Session = Depends(get_db),
) -> list[SegmentTimingAnchorWithSegmentRead]:
    _ensure_book_exists(db, book_id)
    _ensure_chapter_exists(db, book_id, chapter_id)
    return list_chapter_anchors(db, book_id, chapter_id)


@router.post("/books/{book_id}/anchors", response_model=SegmentTimingAnchorIngestResponse)
def post_book_anchors(
    book_id: str,
    payload: SegmentTimingAnchorIngestRequest,
    db: Session = Depends(get_db),
) -> SegmentTimingAnchorIngestResponse:
    _ensure_book_exists(db, book_id)

    try:
        anchor_payloads = payload.to_anchor_creates()
        anchors = (
            bulk_ingest_anchors(db, book_id, anchor_payloads)
            if len(anchor_payloads) > 1
            else [attach_anchor(db, book_id, anchor_payloads[0])]
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return SegmentTimingAnchorIngestResponse(anchors=[to_anchor_read(anchor) for anchor in anchors])


@router.post("/anchors", response_model=SegmentTimingAnchorRead)
def post_anchor(
    payload: SegmentTimingAnchorCreate,
    db: Session = Depends(get_db),
) -> SegmentTimingAnchorRead:
    book_id = _resolve_book_id_for_anchor_create(db, payload)

    try:
        anchor = attach_anchor(db, book_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return to_anchor_read(anchor)


@router.patch("/anchors/{anchor_id}", response_model=SegmentTimingAnchorRead)
def patch_anchor(
    anchor_id: str,
    payload: SegmentTimingAnchorUpdate,
    db: Session = Depends(get_db),
) -> SegmentTimingAnchorRead:
    try:
        anchor = update_anchor(db, anchor_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not anchor:
        raise HTTPException(status_code=404, detail="Anchor not found.")

    return to_anchor_read(anchor)


@router.delete("/anchors/{anchor_id}")
def remove_anchor(anchor_id: str, db: Session = Depends(get_db)) -> dict[str, str]:
    deleted = delete_anchor(db, anchor_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Anchor not found.")
    return {"status": "deleted", "anchor_id": anchor_id}
