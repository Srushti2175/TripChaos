"""
Trip planner service — Gemini AI tool-calling edition.

Flow
----
1. EXTRACT  – structured call to parse destination / dates / budget / prefs from
              the user's free-text message.
2. GEOCODE  – geocode the destination so we have a lat/lon anchor.
3. TOOL CALL PLAN – single `generate_with_tools` call that lets Gemini freely
              invoke geocode_place, get_weather_forecast, estimate_travel_time
              and search_places while building the itinerary.  The model decides
              which tools to call and in what order.
4. PARSE    – parse the final JSON text into LLMItinerary, geocoding any places
              that the model left without coordinates.
5. VALIDATE – deterministic validator; one structured repair call if errors remain.
6. SAVE     – persist and return PlanResponse.
"""

from __future__ import annotations

import json
import time
from datetime import date, datetime, timedelta
from typing import Optional
import uuid

from pydantic import ValidationError

from backend.app.schemas import (
    Activity,
    DayPlan,
    Issue,
    LLMExtractedPlanParams,
    LLMItinerary,
    PlanRequest,
    PlanResponse,
    Preferences,
    Trip,
)
from backend.app.services.llm import (
    LLMBadOutput,
    generate_structured,
    generate_with_tools,
    load_prompt,
)
from backend.app.services.tools.geocode import geocode, geocode_destination
from backend.app.services.tools.definitions import PLANNER_TOOLS
from backend.app.services.tools.weather import get_forecast
from backend.app.services.validator import repair_hints, validate_trip
from backend.app.store import Store, get_store


# ── helpers ───────────────────────────────────────────────────────────────────

def _next_friday(from_date: date) -> str:
    days_ahead = (4 - from_date.weekday()) % 7 or 7
    return (from_date + timedelta(days=days_ahead)).isoformat()


def _strip_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        lines = lines[1:] if lines and lines[0].startswith("```") else lines
        lines = lines[:-1] if lines and lines[-1].strip() == "```" else lines
        text = "\n".join(lines).strip()
    return text


async def _resolve_coordinates(
    llm_itin: LLMItinerary,
    destination: str,
    fallback_lat: Optional[float],
    fallback_lon: Optional[float],
    store: Store,
) -> tuple[list[DayPlan], list[Issue]]:
    """
    Walk every activity.  If the model already returned valid lat/lon keep them.
    Otherwise geocode via Nominatim, falling back to the destination centre.
    """
    days: list[DayPlan] = []
    warnings: list[Issue] = []

    for d in llm_itin.days:
        items: list[Activity] = []
        for idx, it in enumerate(d.items, start=1):
            # Accept coordinates when both values look plausible
            has_coords = (
                it.lat is not None
                and it.lon is not None
                and abs(it.lat) <= 90
                and abs(it.lon) <= 180
            )
            if has_coords:
                lat, lon = it.lat, it.lon
            else:
                geo = await geocode(it.place, context=destination, store=store)
                if geo:
                    lat, lon = geo.lat, geo.lon
                else:
                    lat, lon = fallback_lat, fallback_lon
                    act_id = it.id or f"d{d.day}-a{idx}"
                    warnings.append(
                        Issue(
                            code="COORDS",
                            severity="warning",
                            message=f"Could not geocode '{it.place}'; using {destination} centre.",
                            activity_id=act_id,
                        )
                    )

            items.append(
                Activity(
                    id=it.id or f"d{d.day}-a{idx}",
                    day=d.day,
                    start_time=it.start_time,
                    end_time=it.end_time,
                    slot=it.slot,
                    place=it.place,
                    category=it.category,
                    description=it.description,
                    cost=max(0.0, it.cost),
                    lat=lat,
                    lon=lon,
                    opens=it.opens,
                    closes=it.closes,
                    indoor=it.indoor,
                    source="user_text",
                    fixed=it.fixed,
                )
            )

        items.sort(key=lambda a: a.start_time)
        days.append(DayPlan(day=d.day, date=d.date, items=items))

    return days, warnings


# ── planner_generate prompt ───────────────────────────────────────────────────

_TOOL_PLAN_SYSTEM = """\
You are TripChaos AI, an expert travel planner with access to real-time tools.

Your job is to build a detailed, day-by-day trip itinerary.

TOOLS AVAILABLE
  • geocode_place         – get GPS coordinates for any place name
  • get_weather_forecast  – fetch real daily weather for the trip dates
  • estimate_travel_time  – calculate travel minutes between two GPS points
  • search_places         – find real alternative venues by category

STRATEGY
  1. First call get_weather_forecast so you can mark rainy days → prefer indoor activities.
  2. For each key attraction or restaurant, call geocode_place to get exact coordinates.
  3. For consecutive stops that seem far apart, call estimate_travel_time to check feasibility.
  4. Use search_places only if you need real alternatives for a category.
  5. After gathering all data, output ONLY a single JSON object matching the schema below.
     Do not include any extra prose outside the JSON.

OUTPUT SCHEMA (strict JSON, no markdown fences):
{{
  "destination": "<string>",
  "days": [
    {{
      "day": <int 1-N>,
      "date": "<YYYY-MM-DD>",
      "items": [
        {{
          "id": "<d{{day}}-a{{idx}}>",
          "day": <int>,
          "start_time": "HH:MM",
          "end_time": "HH:MM",
          "slot": "morning|afternoon|evening",
          "place": "<real place name>",
          "category": "sightseeing|food|transport|rest|activity|shopping|flight|train",
          "description": "<1-2 sentences>",
          "cost": <float, per person in {currency}>,
          "lat": <float|null>,
          "lon": <float|null>,
          "opens": "HH:MM|null",
          "closes": "HH:MM|null",
          "indoor": <bool>,
          "fixed": false
        }}
      ]
    }}
  ]
}}

RULES
  - Every day must have lunch (food, 12:00-13:30) and dinner (food, 18:30-20:30).
  - Activities must not overlap; keep 15-30 min travel gaps between stops.
  - Respect opening hours; never schedule outside 07:00-23:00.
  - Total cost across all days must not exceed {budget_total} {currency}.
  - On rainy days, replace outdoor activities with indoor alternatives.
  - Return 100% valid JSON — the system will reject anything else.
"""

_TOOL_PLAN_USER = """\
Plan a {num_days}-day trip to {destination}.
Start date: {start_date}.
Travelers: {travelers}.
Total budget: {budget_total} {currency} (≈ {daily_budget} {currency}/day).
Interests: {interests}.
Food preference: {food_pref}.
Mobility: {mobility_pref}.
Travel mode: {travel_mode}.
Pace: {pace}.
"""


# ── main entry point ──────────────────────────────────────────────────────────

async def plan_trip(
    req: PlanRequest,
    store: Optional[Store] = None,
) -> PlanResponse:
    """
    Generate a 1-10 day itinerary using Gemini with live tool calling.

    Steps:
      1. Extract plan params from free text (structured call).
      2. Geocode destination + optionally fetch weather summary.
      3. Gemini tool-calling loop — model freely calls geocode_place,
         get_weather_forecast, estimate_travel_time, search_places.
      4. Parse final JSON output into LLMItinerary, filling missing coords.
      5. Validate; one repair pass if hard errors remain.
      6. Persist and return PlanResponse.
    """
    db = store or get_store()
    timings_ms: dict[str, int] = {}
    today = date.today()
    next_fri = _next_friday(today)

    if req.num_days is not None and not (1 <= req.num_days <= 10):
        raise ValueError("num_days must be between 1 and 10.")

    # ── STEP 1: Extract plan parameters ───────────────────────────────────────
    t0 = time.perf_counter()
    extract_prompt = load_prompt(
        "planner_extract",
        today=today.isoformat(),
        next_friday=next_fri,
        message=req.message or "",
        destination=req.destination or "",
        num_days=req.num_days if req.num_days is not None else "",
        budget=req.budget if req.budget is not None else "",
        currency=req.currency or "",
        travelers=req.travelers if req.travelers is not None else "",
        start_date=req.start_date or "",
        interests=", ".join(req.interests or []),
    )
    params: LLMExtractedPlanParams = await generate_structured(
        prompt=extract_prompt,
        response_model=LLMExtractedPlanParams,
        system="Extract travel parameters accurately.",
        temperature=0.1,
    )
    timings_ms["extract"] = int((time.perf_counter() - t0) * 1000)

    destination = (req.destination or params.destination).strip()
    if not destination:
        raise ValueError("Could not determine destination from request.")

    num_days = req.num_days if req.num_days is not None else params.num_days
    if not (1 <= num_days <= 10):
        raise ValueError(f"num_days={num_days} out of allowed range (1–10).")

    budget_total = float(req.budget if req.budget is not None else params.budget_total)
    currency = (req.currency or params.currency or "USD").upper()
    travelers = req.travelers if req.travelers is not None else max(1, params.travelers)
    start_date = req.start_date or params.start_date or next_fri
    try:
        datetime.strptime(start_date, "%Y-%m-%d")
    except ValueError:
        start_date = next_fri
    interests = req.interests if req.interests else params.interests

    # ── STEP 2: Geocode destination anchor ────────────────────────────────────
    t1 = time.perf_counter()
    dest_geo = await geocode_destination(destination, store=db)
    dest_lat = dest_geo.lat if dest_geo else None
    dest_lon = dest_geo.lon if dest_geo else None
    timings_ms["geocode_dest"] = int((time.perf_counter() - t1) * 1000)

    # ── STEP 3: Gemini tool-calling planning loop ─────────────────────────────
    t2 = time.perf_counter()
    system_prompt = _TOOL_PLAN_SYSTEM.format(
        currency=currency,
        budget_total=round(budget_total, 2),
    )
    user_prompt = _TOOL_PLAN_USER.format(
        num_days=num_days,
        destination=destination,
        start_date=start_date,
        travelers=travelers,
        budget_total=round(budget_total, 2),
        currency=currency,
        daily_budget=round(budget_total / num_days, 2),
        interests=", ".join(interests) or "sightseeing, local food",
        food_pref=params.food_pref,
        mobility_pref=params.mobility_pref,
        travel_mode=params.travel_mode,
        pace=params.pace,
    )

    raw_text, trace = await generate_with_tools(
        messages=[user_prompt],
        tools=PLANNER_TOOLS,
        max_steps=10,          # up to 10 tool calls during planning
        system=system_prompt,
        temperature=0.2,
    )
    timings_ms["tool_plan"] = int((time.perf_counter() - t2) * 1000)

    # ── STEP 4: Parse final JSON into LLMItinerary ────────────────────────────
    t3 = time.perf_counter()
    llm_itin: Optional[LLMItinerary] = None
    try:
        llm_itin = LLMItinerary.model_validate(json.loads(_strip_fences(raw_text)))
    except (json.JSONDecodeError, ValidationError):
        pass

    if llm_itin is None:
        # Fallback: ask Gemini to re-serialise as strict JSON
        llm_itin = await generate_structured(
            prompt=(
                f"{user_prompt}\n\n"
                f"Tool output context:\n{raw_text}\n\n"
                "Return ONLY the strict JSON itinerary with no prose."
            ),
            response_model=LLMItinerary,
            system=system_prompt,
            temperature=0.1,
        )

    days, geo_warnings = await _resolve_coordinates(
        llm_itin, destination, dest_lat, dest_lon, db
    )
    timings_ms["parse_coords"] = int((time.perf_counter() - t3) * 1000)

    trip = Trip(
        trip_id=f"trip-{uuid.uuid4().hex[:8]}",
        destination=destination,
        start_date=start_date,
        num_days=num_days,
        budget_total=round(budget_total, 2),
        currency=currency,
        travelers=travelers,
        interests=interests,
        preferences=Preferences(
            food=params.food_pref,
            mobility=params.mobility_pref,
            travel_mode=params.travel_mode,
            pace=params.pace,
        ),
        days=days,
        version=1,
    )

    # ── STEP 5: Validate + optional repair ───────────────────────────────────
    issues = validate_trip(trip)
    errors = [i for i in issues if i.severity == "error"]

    if errors:
        t4 = time.perf_counter()
        rep_prompt = load_prompt(
            "planner_repair",
            destination=destination,
            budget_total=round(budget_total, 2),
            currency=currency,
            repair_hints=repair_hints(errors),
            itinerary_json=trip.model_dump_json(),
        )
        repaired_itin = await generate_structured(
            prompt=rep_prompt,
            response_model=LLMItinerary,
            system="Fix all validation errors while keeping real places.",
            temperature=0.1,
        )
        days, geo_warnings = await _resolve_coordinates(
            repaired_itin, destination, dest_lat, dest_lon, db
        )
        trip.days = days
        issues = validate_trip(trip)
        timings_ms["repair"] = int((time.perf_counter() - t4) * 1000)

    # De-duplicate geo warnings
    all_issues = issues + [
        w
        for w in geo_warnings
        if not any(
            i.activity_id == w.activity_id and i.code == "COORDS" for i in issues
        )
    ]

    # ── STEP 6: Persist ───────────────────────────────────────────────────────
    db.save_trip(trip)
    return PlanResponse(
        trip=trip,
        issues=all_issues,
        assumptions=params.assumptions,
        timings_ms=timings_ms,
    )
