"""
Gemini-compatible tool function definitions for TripChaos AI.

Each function here is passed directly to `generate_with_tools` as a Python
callable. The google-genai SDK inspects the function signature + docstring to
auto-build the FunctionDeclaration, so:
  - Every parameter must be typed with a plain Python type (str, float, int, bool).
  - The docstring must clearly describe what the function does.
  - Return dicts with simple scalar values so the SDK can serialise them.

All heavy logic stays in the existing tool modules; this module is thin wrappers
that add stable, descriptive signatures.
"""

from __future__ import annotations

from typing import Any

from backend.app.services.tools.geocode import geocode as _geocode
from backend.app.services.tools.weather import get_forecast as _get_forecast
from backend.app.services.tools.travel import (
    estimate_travel_minutes as _estimate_travel,
    haversine_km as _haversine,
)
from backend.app.services.tools.flights import (
    get_flight_status as _flight_status,
    get_train_status as _train_status,
)
from backend.app.store import get_store


# ── 1. Geocoding ─────────────────────────────────────────────────────────────

async def geocode_place(place_name: str, city_context: str = "") -> dict[str, Any]:
    """
    Geocode a place name and return its latitude, longitude and display name.

    Use this whenever you need the GPS coordinates of an attraction, restaurant,
    hotel, transit hub or any location inside the trip destination.

    Args:
        place_name: Full or partial name of the place to geocode, e.g. "Fushimi Inari Taisha".
        city_context: City or country to disambiguate, e.g. "Kyoto, Japan". Leave empty for
                      already unambiguous queries.

    Returns a dict with keys: place, lat, lon, display_name, found (bool).
    """
    result = await _geocode(place_name, context=city_context, store=get_store())
    if result is None:
        return {"found": False, "place": place_name, "lat": None, "lon": None, "display_name": ""}
    return {
        "found": True,
        "place": result.query,
        "lat": round(result.lat, 6),
        "lon": round(result.lon, 6),
        "display_name": result.display_name,
    }


# ── 2. Weather ────────────────────────────────────────────────────────────────

async def get_weather_forecast(
    lat: float,
    lon: float,
    start_date: str,
    num_days: int,
) -> dict[str, Any]:
    """
    Fetch a daily weather forecast from Open-Meteo for a given location and date range.

    Use this to check whether specific days will be rainy and adjust outdoor / indoor
    activity recommendations accordingly.

    Args:
        lat: Latitude of the destination (WGS84).
        lon: Longitude of the destination (WGS84).
        start_date: ISO 8601 date string for the first day, e.g. "2026-12-18".
        num_days: Number of days to forecast (1–10).

    Returns a dict with keys: timezone, days (list of per-day weather objects each
    having date, summary, temp_max_c, temp_min_c, precipitation_sum_mm, is_rainy).
    """
    num_days = max(1, min(10, num_days))
    response = await _get_forecast(lat, lon, start_date, num_days, store=get_store())
    return {
        "timezone": response.timezone,
        "days": [
            {
                "date": d.date,
                "summary": d.summary,
                "temp_max_c": d.temp_max_c,
                "temp_min_c": d.temp_min_c,
                "precipitation_sum_mm": d.precipitation_sum_mm,
                "precipitation_probability_max": d.precipitation_probability_max,
                "is_rainy": d.is_rainy,
                "weather_code": d.weather_code,
                "source": d.source,
            }
            for d in response.days
        ],
    }


# ── 3. Travel time ────────────────────────────────────────────────────────────

def estimate_travel_time(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
    mode: str = "transit",
) -> dict[str, Any]:
    """
    Estimate travel time in minutes between two GPS coordinates.

    Use this to verify that the gap between consecutive activities is enough to
    travel between them, or to decide whether to insert a transport activity.

    Args:
        origin_lat: Latitude of the starting point.
        origin_lon: Longitude of the starting point.
        dest_lat: Latitude of the destination.
        dest_lon: Longitude of the destination.
        mode: One of "walk", "transit", or "drive". Defaults to "transit".

    Returns a dict with keys: distance_km, travel_minutes, mode.
    """
    valid_modes = {"walk", "transit", "drive"}
    safe_mode = mode if mode in valid_modes else "transit"  # type: ignore[assignment]
    minutes = _estimate_travel(origin_lat, origin_lon, dest_lat, dest_lon, mode=safe_mode)  # type: ignore[arg-type]
    dist = _haversine(origin_lat, origin_lon, dest_lat, dest_lon)
    return {
        "distance_km": round(dist, 3),
        "travel_minutes": minutes,
        "mode": safe_mode,
    }


# ── 4. Places search ──────────────────────────────────────────────────────────

async def search_places(
    destination: str,
    category: str,
    near_lat: float,
    near_lon: float,
    indoor_preferred: bool = False,
    exclude_names: str = "",
) -> dict[str, Any]:
    """
    Search for real alternative places of a given category near a location.

    Use this when you need to find attractions, restaurants, or other venues to
    fill or replace an activity slot — especially when an attraction is closed or
    the user wants indoor options on a rainy day.

    Args:
        destination: City/region context for the search, e.g. "Kyoto, Japan".
        category: Activity category — one of: sightseeing, food, activity, shopping, rest.
        near_lat: Latitude of the reference point to search near.
        near_lon: Longitude of the reference point to search near.
        indoor_preferred: If True, prefer indoor venues (museums, cafes, etc.).
        exclude_names: Comma-separated list of place names to exclude from results.

    Returns a dict with key "places": a list of up to 3 venue objects each with
    place, description, estimated_cost, opens, closes, indoor, lat, lon, distance_km.
    """
    from backend.app.services.tools.places import search_alternatives

    exclude_list = [n.strip() for n in exclude_names.split(",") if n.strip()]
    alts = await search_alternatives(
        destination=destination,
        category=category,
        near_lat=near_lat,
        near_lon=near_lon,
        indoor=indoor_preferred,
        exclude=exclude_list or None,
    )
    return {
        "places": [
            {
                "place": a.place,
                "description": a.description,
                "estimated_cost": a.estimated_cost,
                "opens": a.opens,
                "closes": a.closes,
                "indoor": a.indoor,
                "lat": a.lat,
                "lon": a.lon,
                "distance_km": a.distance_km,
            }
            for a in alts
        ]
    }


# ── 5. Flight status ──────────────────────────────────────────────────────────

def check_flight_status(flight_number: str, date: str) -> dict[str, Any]:
    """
    Check the status of a flight and return whether it is delayed.

    Use this when planning around flights to verify on-time status or quantify
    any delay, so the itinerary buffer can be adjusted.

    Args:
        flight_number: IATA flight number, e.g. "AI302" or "6E101".
        date: ISO 8601 date of the flight, e.g. "2026-12-18".

    Returns a dict with keys: flight_number, date, status ("on_time" | "delayed"),
    delay_hours, simulated (always True — no real API connected yet).
    """
    return _flight_status(flight_number, date)


# ── 6. Train status ───────────────────────────────────────────────────────────

def check_train_status(train_id: str, date: str) -> dict[str, Any]:
    """
    Check the status of a train and return whether it is cancelled.

    Use this when planning around train journeys to detect cancellations so the
    replanner can substitute an alternative transport segment.

    Args:
        train_id: Train number or service identifier, e.g. "12627" or "Shinkansen-Nozomi300".
        date: ISO 8601 date of the journey, e.g. "2026-12-18".

    Returns a dict with keys: train_id, date, status ("on_time" | "cancelled"),
    simulated (always True — no real API connected yet).
    """
    return _train_status(train_id, date)


# ── Convenience export ────────────────────────────────────────────────────────

#: All tools available for the planner agent.
PLANNER_TOOLS = [
    geocode_place,
    get_weather_forecast,
    estimate_travel_time,
    search_places,
]

#: All tools available for the replanner agent (superset).
REPLANNER_TOOLS = [
    geocode_place,
    get_weather_forecast,
    estimate_travel_time,
    search_places,
    check_flight_status,
    check_train_status,
]
