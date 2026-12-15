from __future__ import annotations

import asyncio
from dataclasses import dataclass
import time
from typing import Optional

import httpx

from backend.app.config import get_settings
from backend.app.store import Store, get_store

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
_rate_lock = asyncio.Lock()
_last_req_ts: float = 0.0


@dataclass
class GeoResult:
    query: str
    lat: float
    lon: float
    display_name: str


async def geocode(
    query: str,
    context: str = "",
    store: Optional[Store] = None,
) -> Optional[GeoResult]:
    """
    Geocode a place query with optional city/country context via Nominatim.
    Enforces 1 req/s rate limit, 8s timeout, and SQLite+memory caching.
    """
    global _last_req_ts
    db = store or get_store()
    clean_q = query.strip()
    clean_ctx = context.strip()
    if not clean_q:
        return None

    full_q = (
        f"{clean_q}, {clean_ctx}"
        if clean_ctx and clean_ctx.lower() not in clean_q.lower()
        else clean_q
    )
    cache_key = f"nominatim:{full_q.lower()}"
    cached = db.get_cache_json(cache_key)
    if isinstance(cached, dict):
        if cached.get("miss"):
            return None
        return GeoResult(
            query=str(cached["query"]),
            lat=float(cached["lat"]),
            lon=float(cached["lon"]),
            display_name=str(cached["display_name"]),
        )

    settings = get_settings()
    headers = {"User-Agent": settings.nominatim_user_agent}
    params = {"q": full_q, "format": "json", "limit": 1}

    try:
        async with _rate_lock:
            elapsed = time.monotonic() - _last_req_ts
            if elapsed < 1.05:
                await asyncio.sleep(1.05 - elapsed)
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(NOMINATIM_URL, params=params, headers=headers)
                resp.raise_for_status()
            _last_req_ts = time.monotonic()
    except httpx.HTTPError:
        return None

    rows = resp.json()
    if not rows:
        db.set_cache_json(cache_key, "geocode", {"miss": True}, ttl_seconds=3600)
        return None

    top = rows[0]
    res = GeoResult(
        query=full_q,
        lat=float(top["lat"]),
        lon=float(top["lon"]),
        display_name=str(top.get("display_name", full_q)),
    )
    db.set_cache_json(
        cache_key,
        "geocode",
        {
            "query": res.query,
            "lat": res.lat,
            "lon": res.lon,
            "display_name": res.display_name,
        },
        ttl_seconds=86400 * 7,
    )
    return res


async def geocode_destination(
    destination: str,
    store: Optional[Store] = None,
) -> Optional[GeoResult]:
    """Geocode a destination city/region via Nominatim."""
    return await geocode(destination, context="", store=store)
