from __future__ import annotations

"""
SIMULATED TRANSPORT STATUS MODULE.
Only flight/train status is simulated in TripChaos AI; weather and geocoding
always use real external APIs (Open-Meteo and Nominatim).
"""

from datetime import datetime, timezone
import hashlib
from typing import Any

from backend.app.schemas import DisruptionEvent


def get_flight_status(flight_number: str, date: str) -> dict[str, Any]:
    """SIMULATED flight status lookup."""
    digest = int(hashlib.sha256(f"{flight_number}:{date}".encode()).hexdigest()[:8], 16)
    delayed = (digest % 5) >= 3
    delay_hours = 2.0 if delayed else 0.0
    return {
        "simulated": True,
        "flight_number": flight_number,
        "date": date,
        "status": "delayed" if delayed else "on_time",
        "delay_hours": delay_hours,
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }


def get_train_status(train_id: str, date: str) -> dict[str, Any]:
    """SIMULATED train status lookup."""
    digest = int(hashlib.sha256(f"{train_id}:{date}".encode()).hexdigest()[:8], 16)
    cancelled = (digest % 4) == 0
    return {
        "simulated": True,
        "train_id": train_id,
        "date": date,
        "status": "cancelled" if cancelled else "on_time",
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }


def simulate_event(event_type: str, **params: Any) -> DisruptionEvent:
    """SIMULATED disruption event generator for testing and demos."""
    day = int(params.get("day", 1))
    delay_hours = float(params.get("delay_hours", 2.5)) if "delay" in event_type else None
    closed_place = params.get("closed_place")
    new_budget = params.get("new_budget")
    details = str(params.get("details") or f"Simulated {event_type} on day {day}")
    return DisruptionEvent(
        type=event_type,  # type: ignore[arg-type]
        day=day,
        details=details,
        delay_hours=delay_hours,
        closed_place=closed_place,
        new_budget=new_budget,
    )
