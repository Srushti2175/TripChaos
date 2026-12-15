from __future__ import annotations

from fastapi import APIRouter, HTTPException

from backend.app.schemas import Trip
from backend.app.store import get_store

router = APIRouter(prefix="/api/trips", tags=["trips"])


@router.get("", response_model=list[Trip])
def list_trips() -> list[Trip]:
    return get_store().list_trips()


@router.get("/{trip_id}", response_model=Trip)
def get_trip(trip_id: str) -> Trip:
    trip = get_store().get_trip(trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail=f"Trip '{trip_id}' not found.")
    return trip


@router.delete("/{trip_id}")
def delete_trip(trip_id: str) -> dict[str, bool]:
    if not get_store().delete_trip(trip_id):
        raise HTTPException(status_code=404, detail=f"Trip '{trip_id}' not found.")
    return {"deleted": True}
