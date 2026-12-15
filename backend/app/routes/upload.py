from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from backend.app.schemas import UploadResponse
from backend.app.services.llm import LLMBadOutput, LLMUnavailable
from backend.app.services.vision import upload_and_insert

router = APIRouter(prefix="/api", tags=["upload"])


@router.post("/upload", response_model=UploadResponse)
async def upload_media(
    file: UploadFile = File(...),
    trip_id: str = Form(...),
    note: str = Form(default=""),
) -> UploadResponse:
    raw = await file.read()
    mime = file.content_type or "image/png"
    try:
        return await upload_and_insert(
            trip_id=trip_id,
            image_bytes=raw,
            mime_type=mime,
            note=note,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LLMUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except LLMBadOutput as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
