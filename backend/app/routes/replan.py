from __future__ import annotations

from fastapi import APIRouter, HTTPException

from backend.app.schemas import Proposal, ReplanRequest, Trip
from backend.app.services.llm import LLMBadOutput, LLMUnavailable
from backend.app.services.replanner import (
    approve_proposal,
    classify_event,
    reject_proposal,
    replan,
)
from backend.app.store import get_store

router = APIRouter(prefix="/api", tags=["replan"])


@router.post("/replan", response_model=Proposal)
async def create_replan_proposal(req: ReplanRequest) -> Proposal:
    store = get_store()
    trip = store.get_trip(req.trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail=f"Trip '{req.trip_id}' not found.")
    if req.event is None and not (req.message and req.message.strip()):
        raise HTTPException(
            status_code=422, detail="Provide either 'event' or 'message'."
        )
    try:
        event = await classify_event(
            req.event if req.event is not None else (req.message or ""),
            trip=trip,
        )
        return await replan(trip, event, store=store)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except LLMUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except LLMBadOutput as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/proposals/{proposal_id}/approve", response_model=Trip)
def approve_replan(proposal_id: str) -> Trip:
    try:
        return approve_proposal(proposal_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/proposals/{proposal_id}/reject", response_model=Proposal)
def reject_replan(proposal_id: str) -> Proposal:
    try:
        return reject_proposal(proposal_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
