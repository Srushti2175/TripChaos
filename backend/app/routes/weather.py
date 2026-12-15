from __future__ import annotations

from datetime import date
from fastapi import APIRouter, Query

from backend.app.schemas import WeatherResponse
from backend.app.services.tools.weather import get_forecast

router = APIRouter(prefix="/api", tags=["weather"])


@router.get("/weather", response_model=WeatherResponse)
async def fetch_weather(
    lat: float = Query(...),
    lon: float = Query(...),
    start: str = Query(default_factory=lambda: date.today().isoformat()),
    days: int = Query(default=3, ge=1, le=10),
) -> WeatherResponse:
    return await get_forecast(lat=lat, lon=lon, start_date=start, days=days)
