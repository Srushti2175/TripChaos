from __future__ import annotations

from datetime import date, datetime, timedelta
import time
from typing import Optional
import uuid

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
from backend.app.services.llm import generate_structured, load_prompt
from backend.app.services.tools.geocode import geocode, geocode_destination
from backend.app.services.tools.weather import get_forecast
from backend.app.services.validator import repair_hints, validate_trip
from backend.app.store import Store, get_store


def _next_friday(from_date: date) -> str:
    days_ahead = (4 - from_date.weekday()) % 7
    if days_ahead == 0:
        days_ahead = 7
    return (from_date + timedelta(days=days_ahead)).isoformat()


async def _geocode_itinerary(
    llm_itin: LLMItinerary,
    destination: str,
    fallback_lat: Optional[float],
    fallback_lon: Optional[float],
    store: Store,
) -> tuple[list[DayPlan], list[Issue]]:
    days: list[DayPlan] = []
    geo_warnings: list[Issue] = []

    for d in llm_itin.days:
        items: list[Activity] = []
        for idx, it in enumerate(d.items, start=1):
            geo = await geocode(it.place, context=destination, store=store)
            lat = geo.lat if geo else fallback_lat
            lon = geo.lon if geo else fallback_lon
            if geo is None:
                geo_warnings.append(
                    Issue(
                        code="COORDS",
                        severity="warning",
                        message=f"Could not geocode '{it.place}'; fell back to {destination} center.",
                        activity_id=it.id or f"d{d.day}-a{idx}",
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

    return days, geo_warnings


async def plan_trip(
    req: PlanRequest,
    store: Optional[Store] = None,
) -> PlanResponse:
    """
    Generate a 1-10 day itinerary for any destination:
    1. Extract missing parameters with assumptions
    2. Geocode destination + fetch real Open-Meteo weather
    3. Generate structured itinerary via Gemini
    4. Geocode every place (fallback to destination center + warning)
    5. Validate deterministically; run ONE repair call if errors exist
    """
    db = store or get_store()
    timings_ms: dict[str, int] = {}
    today = date.today()
    next_fri = _next_friday(today)

    # Check explicit num_days range early
    if req.num_days is not None and not (1 <= req.num_days <= 10):
        raise ValueError("num_days must be between 1 and 10.")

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
    params = await generate_structured(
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
        raise ValueError(f"num_days={num_days} is out of allowed range (1-10 days).")

    budget_total = float(req.budget if req.budget is not None else params.budget_total)
    currency = (req.currency or params.currency or "USD").upper()
    travelers = req.travelers if req.travelers is not None else max(1, params.travelers)
    start_date = req.start_date or params.start_date or next_fri
    try:
        datetime.strptime(start_date, "%Y-%m-%d")
    except ValueError:
        start_date = next_fri
    interests = req.interests if req.interests else params.interests

    # Geocode destination + Weather
    t1 = time.perf_counter()
    dest_geo = await geocode_destination(destination, store=db)
    dest_lat = dest_geo.lat if dest_geo else None
    dest_lon = dest_geo.lon if dest_geo else None
    weather_summary = "Weather unavailable."
    if dest_lat is not None and dest_lon is not None:
        w = await get_forecast(dest_lat, dest_lon, start_date, num_days, store=db)
        weather_summary = "\n".join(
            f"- Day {idx} ({wd.date}): {wd.summary}"
            + (" [RAINY: prefer indoor]" if wd.is_rainy else "")
            for idx, wd in enumerate(w.days, start=1)
        )
    timings_ms["context"] = int((time.perf_counter() - t1) * 1000)

    # Generate initial itinerary
    t2 = time.perf_counter()
    gen_prompt = load_prompt(
        "planner_generate",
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
        weather_summary=weather_summary,
    )
    llm_itin = await generate_structured(
        prompt=gen_prompt,
        response_model=LLMItinerary,
        system="You are TripChaos AI, an expert travel planner.",
        temperature=0.2,
    )
    timings_ms["generate"] = int((time.perf_counter() - t2) * 1000)

    t3 = time.perf_counter()
    days, geo_warnings = await _geocode_itinerary(
        llm_itin, destination, dest_lat, dest_lon, db
    )
    timings_ms["geocode"] = int((time.perf_counter() - t3) * 1000)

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

    issues = validate_trip(trip)
    errors = [i for i in issues if i.severity == "error"]

    # ONE repair call if errors exist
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
        days, geo_warnings = await _geocode_itinerary(
            repaired_itin, destination, dest_lat, dest_lon, db
        )
        trip.days = days
        issues = validate_trip(trip)
        timings_ms["repair"] = int((time.perf_counter() - t4) * 1000)

    all_issues = issues + [
        w for w in geo_warnings if not any(i.activity_id == w.activity_id and i.code == "COORDS" for i in issues)
    ]
    db.save_trip(trip)
    return PlanResponse(
        trip=trip,
        issues=all_issues,
        assumptions=params.assumptions,
        timings_ms=timings_ms,
    )
