"""
Journey planner service – end-to-end trip planning from source → destination.

Wraps the existing planner with:
  • Route geocoding (source + destination via Nominatim)
  • Route distance + travel time estimation
  • AI budget breakdown (Gemini structured call)
  • AI hotel suggestions (Gemini structured call)
"""

from __future__ import annotations

import time
from datetime import date, datetime

from backend.app.schemas import (
    BudgetBreakdown,
    BudgetCategory,
    HotelSuggestion,
    HotelSuggestionsResponse,
    JourneyPlanRequest,
    JourneyPlanResponse,
    LLMBudgetBreakdown,
    LLMHotelSuggestions,
    LLMRouteInfo,
    RouteInfo,
)
from backend.app.services.llm import generate_structured
from backend.app.services.planner import plan_trip
from backend.app.schemas import PlanRequest
from backend.app.services.tools.geocode import geocode_destination
from backend.app.services.tools.travel import haversine_km, estimate_travel_minutes
from backend.app.store import get_store


# ─────────────────────────────────────────────────────────────────────────────
# helpers
# ─────────────────────────────────────────────────────────────────────────────

def _count_days(start: str, end: str) -> int:
    try:
        s = datetime.strptime(start, "%Y-%m-%d").date()
        e = datetime.strptime(end, "%Y-%m-%d").date()
        return max(1, (e - s).days)
    except ValueError:
        return 1


# ─────────────────────────────────────────────────────────────────────────────
# budget breakdown via Gemini
# ─────────────────────────────────────────────────────────────────────────────

_BUDGET_PROMPT = """
You are a travel budget estimator.

Trip details:
- Source: {source}
- Destination: {destination}
- Number of days: {num_days}
- Travelers: {travelers}
- Transport mode: {transport_mode}
- Total budget: {budget_total} {currency}
- Approximate route distance: {distance_km} km

Estimate realistic costs in {currency} for the total trip (all travelers combined):
  transport_cost:   intercity travel (flights/train/bus/fuel)
  hotel_cost:       accommodation for all nights
  food_cost:        all meals and snacks
  activities_cost:  entry fees, tours, experiences
  misc_cost:        tips, local transport, shopping

Also suggest 3 ways to reduce costs if the total exceeds the budget.

Return JSON matching the schema exactly. All numbers must be floats >= 0.
"""


async def _get_budget(req: JourneyPlanRequest, num_days: int, distance_km: float) -> LLMBudgetBreakdown:
    prompt = _BUDGET_PROMPT.format(
        source=req.source,
        destination=req.destination,
        num_days=num_days,
        travelers=req.travelers,
        transport_mode=req.transport_mode,
        budget_total=req.budget_total,
        currency=req.currency,
        distance_km=round(distance_km, 1),
    )
    return await generate_structured(
        prompt=prompt,
        response_model=LLMBudgetBreakdown,
        system="You are a precise travel budget analyst. Return only valid JSON.",
        temperature=0.1,
    )


# ─────────────────────────────────────────────────────────────────────────────
# hotel suggestions via Gemini
# ─────────────────────────────────────────────────────────────────────────────

_HOTEL_PROMPT = """
You are a hotel recommendation assistant.

Trip details:
- Destination: {destination}
- Check-in: {check_in}
- Check-out: {check_out}
- Travelers: {travelers}
- Budget per night (all travelers): {budget_per_night} {currency}

Suggest 4 real hotels or guesthouses in {destination} that fit the budget.
For each, provide:
  - name: exact hotel name
  - area: neighbourhood or area
  - price_per_night: estimated price in {currency} (float)
  - rating: out of 5.0 (float, null if unknown)
  - description: 1-2 sentence description
  - amenities: list of up to 5 key amenities
  - lat, lon: approximate GPS coordinates of the hotel (float or null)

Include a mix: budget, mid-range, and comfortable options.
Return JSON matching the schema. All prices must be positive floats.
"""


async def _get_hotels(req: JourneyPlanRequest, num_days: int) -> LLMHotelSuggestions:
    # rough budget for hotels = 35% of total budget
    hotel_budget_total = req.budget_total * 0.35
    budget_per_night = hotel_budget_total / max(1, num_days)
    prompt = _HOTEL_PROMPT.format(
        destination=req.destination,
        check_in=req.start_date,
        check_out=req.end_date,
        travelers=req.travelers,
        budget_per_night=round(budget_per_night, 2),
        currency=req.currency,
    )
    return await generate_structured(
        prompt=prompt,
        response_model=LLMHotelSuggestions,
        system="You are a knowledgeable travel accommodation advisor. Return only valid JSON.",
        temperature=0.15,
    )


# ─────────────────────────────────────────────────────────────────────────────
# route info via Gemini (recommended stops)
# ─────────────────────────────────────────────────────────────────────────────

_ROUTE_PROMPT = """
Provide route information for a journey from {source} to {destination} by {transport_mode}.

Return:
  - distance_km: approximate road/rail/air distance in km (float)
  - travel_time_hours: estimated journey time in hours (float)
  - recommended_stops: list of 2-3 notable intermediate stops or stopovers worth considering

Return JSON matching the schema. All numbers must be positive floats.
"""


async def _get_route_info(req: JourneyPlanRequest) -> LLMRouteInfo:
    prompt = _ROUTE_PROMPT.format(
        source=req.source,
        destination=req.destination,
        transport_mode=req.transport_mode,
    )
    return await generate_structured(
        prompt=prompt,
        response_model=LLMRouteInfo,
        system="You are a knowledgeable travel route advisor. Return only valid JSON.",
        temperature=0.1,
    )


# ─────────────────────────────────────────────────────────────────────────────
# main entry point
# ─────────────────────────────────────────────────────────────────────────────

async def plan_journey(req: JourneyPlanRequest) -> JourneyPlanResponse:
    """
    Full journey plan:
      1. Geocode source & destination
      2. Get route info (distance, stops)
      3. Generate day-wise itinerary via existing planner
      4. Generate budget breakdown
      5. Generate hotel suggestions
    """
    db = get_store()
    timings_ms: dict[str, int] = {}
    num_days = _count_days(req.start_date, req.end_date)

    # 1. Geocode both endpoints
    t0 = time.perf_counter()
    src_geo  = await geocode_destination(req.source,      store=db)
    dest_geo = await geocode_destination(req.destination, store=db)
    timings_ms["geocode"] = int((time.perf_counter() - t0) * 1000)

    # 2. Route info (Gemini + fallback haversine)
    t1 = time.perf_counter()
    llm_route = await _get_route_info(req)
    distance_km = llm_route.distance_km
    # Cross-check with haversine if both geocoded
    if src_geo and dest_geo:
        hav_dist = haversine_km(src_geo.lat, src_geo.lon, dest_geo.lat, dest_geo.lon)
        if distance_km <= 0:
            distance_km = hav_dist
    timings_ms["route"] = int((time.perf_counter() - t1) * 1000)

    # 3. Build itinerary via existing planner
    t2 = time.perf_counter()
    plan_msg = (
        f"Plan a {num_days}-day trip to {req.destination} starting {req.start_date}. "
        f"Travelers: {req.travelers}. Budget: {req.budget_total} {req.currency}. "
        f"Transport: {req.transport_mode}. Pace: {req.pace}. Food: {req.food_pref}. "
        f"Interests: {', '.join(req.interests) if req.interests else 'general sightseeing, local food'}."
    )
    plan_response = await plan_trip(
        PlanRequest(
            message=plan_msg,
            destination=req.destination,
            num_days=num_days,
            budget=req.budget_total,
            start_date=req.start_date,
            travelers=req.travelers,
            currency=req.currency,
            interests=req.interests or [],
        ),
        store=db,
    )
    trip = plan_response.trip
    # Attach source/dest coords to trip
    trip.source_location = req.source
    if src_geo:
        trip.source_lat = src_geo.lat
        trip.source_lon = src_geo.lon
    if dest_geo:
        trip.dest_lat = dest_geo.lat
        trip.dest_lon = dest_geo.lon
    db.save_trip(trip)
    timings_ms["itinerary"] = int((time.perf_counter() - t2) * 1000)

    # 4. Budget breakdown
    t3 = time.perf_counter()
    llm_budget = await _get_budget(req, num_days, distance_km)
    total_est = llm_budget.total_estimated
    budget_obj = BudgetBreakdown(
        currency=req.currency,
        total_budget=req.budget_total,
        total_estimated=total_est,
        remaining=round(req.budget_total - total_est, 2),
        is_over_budget=total_est > req.budget_total,
        categories=[
            BudgetCategory(label="Transport",    estimated=llm_budget.transport_cost,   note="Flights/train/bus/fuel"),
            BudgetCategory(label="Hotels",       estimated=llm_budget.hotel_cost,        note=f"{num_days} nights"),
            BudgetCategory(label="Food",         estimated=llm_budget.food_cost,         note="All meals"),
            BudgetCategory(label="Activities",   estimated=llm_budget.activities_cost,   note="Entry fees & tours"),
            BudgetCategory(label="Miscellaneous",estimated=llm_budget.misc_cost,         note="Tips, local transport"),
        ],
        cheaper_alternatives=llm_budget.cheaper_alternatives,
    )
    timings_ms["budget"] = int((time.perf_counter() - t3) * 1000)

    # 5. Hotel suggestions
    t4 = time.perf_counter()
    llm_hotels = await _get_hotels(req, num_days)
    hotels_obj = HotelSuggestionsResponse(
        destination=req.destination,
        check_in=req.start_date,
        check_out=req.end_date,
        travelers=req.travelers,
        suggestions=[
            HotelSuggestion(
                name=h.name,
                area=h.area,
                price_per_night=h.price_per_night,
                currency=req.currency,
                total_price=round(h.price_per_night * num_days, 2),
                rating=h.rating,
                description=h.description,
                amenities=h.amenities,
                lat=h.lat,
                lon=h.lon,
            )
            for h in llm_hotels.suggestions
        ],
    )
    timings_ms["hotels"] = int((time.perf_counter() - t4) * 1000)

    route_obj = RouteInfo(
        source=req.source,
        destination=req.destination,
        source_lat=src_geo.lat if src_geo else None,
        source_lon=src_geo.lon if src_geo else None,
        dest_lat=dest_geo.lat if dest_geo else None,
        dest_lon=dest_geo.lon if dest_geo else None,
        distance_km=round(distance_km, 1),
        travel_time_hours=round(llm_route.travel_time_hours, 2),
        recommended_stops=llm_route.recommended_stops,
        transport_mode=req.transport_mode,
    )

    return JourneyPlanResponse(
        trip=trip,
        route=route_obj,
        budget=budget_obj,
        hotels=hotels_obj,
        issues=plan_response.issues,
        assumptions=plan_response.assumptions,
        timings_ms=timings_ms,
    )
