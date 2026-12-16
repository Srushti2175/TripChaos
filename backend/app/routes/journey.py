from __future__ import annotations

from fastapi import APIRouter, HTTPException

from backend.app.schemas import JourneyPlanRequest, JourneyPlanResponse
from backend.app.services.llm import LLMBadOutput, LLMUnavailable
from backend.app.services.journey import plan_journey

router = APIRouter(prefix="/api/journey", tags=["journey"])


@router.post("", response_model=JourneyPlanResponse)
async def create_journey_plan(req: JourneyPlanRequest) -> JourneyPlanResponse:
    """
    Full journey planner: source → destination with itinerary, budget and hotels.
    """
    try:
        return await plan_journey(req)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except LLMUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except LLMBadOutput as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
