from __future__ import annotations

from fastapi import APIRouter, HTTPException

from backend.app.schemas import PlanRequest, PlanResponse
from backend.app.services.llm import LLMBadOutput, LLMUnavailable
from backend.app.services.planner import plan_trip

router = APIRouter(prefix="/api", tags=["plan"])


@router.post("/plan", response_model=PlanResponse)
async def create_plan(req: PlanRequest) -> PlanResponse:
    try:
        return await plan_trip(req)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except LLMUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except LLMBadOutput as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
