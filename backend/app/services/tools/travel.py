from __future__ import annotations

import math
from typing import Literal, Optional

TravelMode = Literal["walk", "transit", "drive"]

SPEED_KMH: dict[str, float] = {
    "walk": 5.0,
    "transit": 20.0,
    "drive": 30.0,
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in kilometers between two WGS84 coordinates."""
    earth_radius_km = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2) ** 2
    )
    return 2.0 * earth_radius_km * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def estimate_travel_minutes(
    lat1: Optional[float],
    lon1: Optional[float],
    lat2: Optional[float],
    lon2: Optional[float],
    mode: TravelMode = "transit",
) -> int:
    """
    Estimate travel time in minutes between two coordinates:
    walk 5 km/h, transit 20 km/h, drive 30 km/h, plus 10 min overhead.
    """
    if lat1 is None or lon1 is None or lat2 is None or lon2 is None:
        return 15
    km = haversine_km(lat1, lon1, lat2, lon2)
    speed = SPEED_KMH.get(mode, 20.0)
    return max(10, int(math.ceil((km / speed) * 60.0 + 10.0)))
