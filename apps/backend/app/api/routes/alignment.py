from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.alignment import AlignmentRunRequest, AlignmentRunResponse
from app.services.alignment.auto_alignment.alignment_pipeline import run_alignment_pipeline

router = APIRouter(prefix="/alignment", tags=["alignment"])


@router.post("/run", response_model=AlignmentRunResponse)
def run_alignment(
    payload: AlignmentRunRequest,
    db: Session = Depends(get_db),
) -> AlignmentRunResponse:
    try:
        return AlignmentRunResponse.model_validate(
            run_alignment_pipeline(
                db,
                book_id=payload.book_id,
                audio_asset_id=payload.audio_asset_id,
            )
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
