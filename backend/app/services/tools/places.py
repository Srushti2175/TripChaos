from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from backend.app.services.llm import generate_structured, load_prompt
from backend.app.services.tools.geocode import geocode
from backend.app.services.tools.travel import haversine_km
from backend.app.schemas import LLMPlacesResponse


@dataclass
class AlternativePlace:
    place: str
    description: str
    estimated_cost: float
    opens: Optional[str]
    closes: Optional[str]
    indoor: bool
    lat: float
    lon: float
    distance_km: float


async def search_alternatives(
    destination: str,
    category: str,
    near_lat: float,
    near_lon: float,
    indoor: bool = False,
    exclude: Optional[list[str]] = None,
) -> list[AlternativePlace]:
    """
    Ask Gemini for 3 real alternative places, geocode each via Nominatim,
    and keep only those within 8 km of (near_lat, near_lon).
    """
    exclude_str = ", ".join(exclude or []) or "none"
    prompt = load_prompt(
        "places_suggest",
        destination=destination,
        category=category,
        indoor=str(indoor).lower(),
        near_lat=round(near_lat, 4),
        near_lon=round(near_lon, 4),
        exclude=exclude_str,
    )
    resp = await generate_structured(
        prompt=prompt,
        response_model=LLMPlacesResponse,
        system="You suggest real, verifiable venues on OpenStreetMap.",
        temperature=0.2,
    )

    kept: list[AlternativePlace] = []
    for item in resp.suggestions[:3]:
        geo = await geocode(item.place, context=destination)
        if geo is None:
            continue
        dist = haversine_km(near_lat, near_lon, geo.lat, geo.lon)
        if dist <= 8.0:
            kept.append(
                AlternativePlace(
                    place=item.place,
                    description=item.description,
                    estimated_cost=max(0.0, item.estimated_cost),
                    opens=item.opens,
                    closes=item.closes,
                    indoor=item.indoor,
                    lat=geo.lat,
                    lon=geo.lon,
                    distance_km=round(dist, 2),
                )
            )
    return kept
