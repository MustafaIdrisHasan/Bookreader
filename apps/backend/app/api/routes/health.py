"""
Health check endpoint for API readiness.
"""
from fastapi import APIRouter

router = APIRouter(prefix="/health")


@router.get("")
def health_check():
    return {"status": "ok"}
