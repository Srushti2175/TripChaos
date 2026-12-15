from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Optional

import httpx

from backend.app.schemas import WeatherDay, WeatherResponse
from backend.app.store import Store, get_store

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"

WMO_SUMMARY: dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    80: "Rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with hail",
    99: "Severe thunderstorm",
}

RAIN_OR_THUNDER_CODES = {51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99}


def is_rainy_day(code: int, prob_max: int, precip_sum: float) -> bool:
    """Return True if prob >= 60% or sum >= 5mm or WMO code is rain/thunder."""
    return prob_max >= 60 or precip_sum >= 5.0 or code in RAIN_OR_THUNDER_CODES


def _parse_daily_payload(
    daily: dict[str, list[object]],
    target_dates: list[str],
    source: str,
) -> list[WeatherDay]:
    dates = [str(x) for x in daily.get("time", [])]
    codes = daily.get("weather_code", [])
    tmaxs = daily.get("temperature_2m_max", [])
    tmins = daily.get("temperature_2m_min", [])
    psums = daily.get("precipitation_sum", [])
    pprobs = daily.get("precipitation_probability_max", [])

    results: list[WeatherDay] = []
    for idx, d_str in enumerate(target_dates):
        code = int(codes[idx]) if idx < len(codes) and codes[idx] is not None else 0
        tmax = float(tmaxs[idx]) if idx < len(tmaxs) and tmaxs[idx] is not None else 22.0
        tmin = float(tmins[idx]) if idx < len(tmins) and tmins[idx] is not None else 14.0
        psum = float(psums[idx]) if idx < len(psums) and psums[idx] is not None else 0.0
        pprob = int(pprobs[idx]) if idx < len(pprobs) and pprobs[idx] is not None else (
            70 if code in RAIN_OR_THUNDER_CODES else 15
        )
        rainy = is_rainy_day(code, pprob, psum)
        base_desc = WMO_SUMMARY.get(code, "Mixed conditions")
        prefix = "Typical weather: " if source == "archive_typical" else ""
        summary = (
            f"{prefix}{base_desc}, {tmin:.0f}–{tmax:.0f}°C, "
            f"rain prob {pprob}%, precip {psum:.1f}mm"
        )
        results.append(
            WeatherDay(
                date=d_str,
                weather_code=code,
                temp_max_c=tmax,
                temp_min_c=tmin,
                precipitation_sum_mm=psum,
                precipitation_probability_max=pprob,
                is_rainy=rainy,
                summary=summary,
                source="archive_typical" if source == "archive_typical" else "forecast",
            )
        )
    return results


async def get_forecast(
    lat: float,
    lon: float,
    start_date: str,
    days: int = 3,
    store: Optional[Store] = None,
) -> WeatherResponse:
    """
    Fetch daily weather from Open-Meteo (8s timeout, cached).
    Uses forecast API within 16-day window, and last year's archive labelled
    'typical weather' beyond 16 days.
    """
    db = store or get_store()
    num_days = max(1, min(10, days))
    req_start = datetime.strptime(start_date, "%Y-%m-%d").date()
    target_dates = [(req_start + timedelta(days=i)).isoformat() for i in range(num_days)]

    cache_key = f"openmeteo:{round(lat, 3)}:{round(lon, 3)}:{start_date}:{num_days}"
    cached = db.get_cache(cache_key)
    if cached is not None:
        return WeatherResponse.model_validate_json(cached)

    today = date.today()
    beyond_window = (req_start + timedelta(days=num_days - 1)) > (today + timedelta(days=15))

    if beyond_window:
        arch_start = req_start.replace(year=req_start.year - 1)
        arch_end = arch_start + timedelta(days=num_days - 1)
        url = ARCHIVE_URL
        params = {
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
            "timezone": "auto",
            "start_date": arch_start.isoformat(),
            "end_date": arch_end.isoformat(),
        }
        source = "archive_typical"
    else:
        url = FORECAST_URL
        params = {
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "daily": (
                "weather_code,temperature_2m_max,temperature_2m_min,"
                "precipitation_sum,precipitation_probability_max"
            ),
            "timezone": "auto",
            "start_date": target_dates[0],
            "end_date": target_dates[-1],
        }
        source = "forecast"

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
        payload = resp.json()
        parsed_days = _parse_daily_payload(payload.get("daily", {}), target_dates, source)
        tz = str(payload.get("timezone", "UTC"))
    except httpx.HTTPError:
        parsed_days = [
            WeatherDay(
                date=d,
                weather_code=0,
                temp_max_c=22.0,
                temp_min_c=14.0,
                precipitation_sum_mm=0.0,
                precipitation_probability_max=10,
                is_rainy=False,
                summary="Weather unavailable (default clear)",
                source="forecast",
            )
            for d in target_dates
        ]
        tz = "UTC"

    result = WeatherResponse(lat=lat, lon=lon, timezone=tz, days=parsed_days)
    db.set_cache(cache_key, "weather", result.model_dump_json(), ttl_seconds=1800)
    return result
