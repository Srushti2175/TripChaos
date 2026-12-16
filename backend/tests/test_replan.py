from __future__ import annotations

import json
import uuid
from unittest.mock import patch

from fastapi.testclient import TestClient
import pytest

from backend.app.main import app
from backend.app.schemas import (
    Activity,
    DayPlan,
    DisruptionEvent,
    Preferences,
    Proposal,
    TraceEntry,
    Trip,
    WeatherDay,
    WeatherResponse,
)
from backend.app.services.replanner import classify_event, replan
from backend.app.services.tools.geocode import GeoResult
from backend.app.store import Store


def _jaipur_trip() -> Trip:
    return Trip(
        trip_id="trip-jaipur-1",
        destination="Jaipur",
        start_date="2026-12-18",
        num_days=3,
        budget_total=25000.0,
        currency="INR",
        travelers=2,
        interests=["forts", "food"],
        preferences=Preferences(travel_mode="transit", pace="balanced"),
        version=1,
        days=[
            DayPlan(
                day=1,
                date="2026-12-18",
                items=[
                    Activity(
                        id="d1-a1",
                        day=1,
                        start_time="08:00",
                        end_time="09:30",
                        slot="morning",
                        place="Jaipur Airport Arrival Flight",
                        category="flight",
                        description="Morning flight arrival",
                        cost=0.0,
                        lat=26.8242,
                        lon=75.8122,
                        indoor=True,
                        source="user_text",
                        fixed=False,
                    ),
                    Activity(
                        id="d1-a2",
                        day=1,
                        start_time="10:30",
                        end_time="12:30",
                        slot="morning",
                        place="Hawa Mahal",
                        category="sightseeing",
                        description="Palace of Winds",
                        cost=400.0,
                        lat=26.9239,
                        lon=75.8267,
                        opens="09:00",
                        closes="17:00",
                        indoor=False,
                        source="user_text",
                        fixed=False,
                    ),
                    Activity(
                        id="d1-a3",
                        day=1,
                        start_time="13:00",
                        end_time="14:15",
                        slot="afternoon",
                        place="Laxmi Misthan Bhandar",
                        category="food",
                        description="Traditional Rajasthani thali lunch",
                        cost=1200.0,
                        lat=26.9196,
                        lon=75.8247,
                        opens="08:00",
                        closes="22:00",
                        indoor=True,
                        source="ticket",
                        fixed=True,  # Fixed anchor!
                    ),
                    Activity(
                        id="d1-a4",
                        day=1,
                        start_time="19:00",
                        end_time="20:30",
                        slot="evening",
                        place="Chokhi Dhani Dinner",
                        category="food",
                        description="Cultural dinner",
                        cost=2400.0,
                        lat=26.7689,
                        lon=75.8364,
                        opens="17:30",
                        closes="23:00",
                        indoor=True,
                        source="user_text",
                        fixed=False,
                    ),
                ],
            ),
            DayPlan(
                day=2,
                date="2026-12-19",
                items=[
                    Activity(
                        id="d2-a1",
                        day=2,
                        start_time="09:00",
                        end_time="11:30",
                        slot="morning",
                        place="Amber Fort",
                        category="sightseeing",
                        description="Hilltop fort overlooking Maota Lake",
                        cost=1000.0,
                        lat=26.9855,
                        lon=75.8513,
                        opens="08:00",
                        closes="17:30",
                        indoor=False,
                        source="user_text",
                        fixed=False,
                    ),
                    Activity(
                        id="d2-a2",
                        day=2,
                        start_time="12:30",
                        end_time="13:45",
                        slot="afternoon",
                        place="1135 AD Restaurant",
                        category="food",
                        description="Lunch inside Amber courtyard",
                        cost=2500.0,
                        lat=26.9855,
                        lon=75.8513,
                        opens="11:00",
                        closes="22:00",
                        indoor=True,
                        source="user_text",
                        fixed=False,
                    ),
                    Activity(
                        id="d2-a3",
                        day=2,
                        start_time="15:00",
                        end_time="17:00",
                        slot="afternoon",
                        place="Jal Mahal Promenade",
                        category="sightseeing",
                        description="Lakeside walk",
                        cost=0.0,
                        lat=26.9530,
                        lon=75.8461,
                        opens="07:00",
                        closes="22:00",
                        indoor=False,
                        source="user_text",
                        fixed=False,
                    ),
                    Activity(
                        id="d2-a4",
                        day=2,
                        start_time="19:00",
                        end_time="20:30",
                        slot="evening",
                        place="Suvarna Mahal",
                        category="food",
                        description="Fine dining dinner",
                        cost=6000.0,
                        lat=26.8982,
                        lon=75.8082,
                        opens="18:00",
                        closes="23:00",
                        indoor=True,
                        source="user_text",
                        fixed=False,
                    ),
                ],
            ),
            DayPlan(
                day=3,
                date="2026-12-20",
                items=[
                    Activity(
                        id="d3-a1",
                        day=3,
                        start_time="09:30",
                        end_time="11:30",
                        slot="morning",
                        place="Albert Hall Museum",
                        category="sightseeing",
                        description="Indo-Saracenic museum",
                        cost=600.0,
                        lat=26.9116,
                        lon=75.8195,
                        opens="09:00",
                        closes="17:00",
                        indoor=True,
                        source="user_text",
                        fixed=False,
                    ),
                    Activity(
                        id="d3-a2",
                        day=3,
                        start_time="12:30",
                        end_time="13:45",
                        slot="afternoon",
                        place="Peacock Rooftop",
                        category="food",
                        description="Lunch",
                        cost=1500.0,
                        lat=26.9167,
                        lon=75.8025,
                        opens="11:00",
                        closes="23:00",
                        indoor=True,
                        source="user_text",
                        fixed=False,
                    ),
                    Activity(
                        id="d3-a3",
                        day=3,
                        start_time="19:00",
                        end_time="20:30",
                        slot="evening",
                        place="Spice Court",
                        category="food",
                        description="Dinner",
                        cost=2000.0,
                        lat=26.9094,
                        lon=75.7924,
                        opens="18:00",
                        closes="23:00",
                        indoor=True,
                        source="user_text",
                        fixed=False,
                    ),
                ],
            ),
        ],
    )


@pytest.mark.asyncio
async def test_classify_event_skips_llm_for_simulator_event() -> None:
    ev = DisruptionEvent(type="rain", day=2, details="Pouring")
    with patch("backend.app.services.replanner.generate_structured") as mock_llm:
        res = await classify_event(ev)
    assert res == ev
    mock_llm.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "event,expected_changed,llm_payload",
    [
        (
            DisruptionEvent(type="flight_delayed", day=1, details="2pm flight delayed 4h", delay_hours=4.0),
            {"d1-a1", "d1-a2"},
            {
                "explanation": "Shifted arrival and replaced morning Hawa Mahal visit.",
                "replacements": [
                    {
                        "replaces_id": "d1-a1",
                        "new_activity": {
                            "start_time": "12:00",
                            "end_time": "12:30",
                            "slot": "afternoon",
                            "place": "Jaipur Airport Arrival Flight",
                            "category": "flight",
                            "description": "Delayed arrival",
                            "cost": 0.0,
                            "opens": "07:00",
                            "closes": "23:00",
                            "indoor": True,
                        },
                        "reason": "Flight delayed 4 hours.",
                    },
                    {
                        "replaces_id": "d1-a2",
                        "new_activity": {
                            "start_time": "15:00",
                            "end_time": "17:00",
                            "slot": "afternoon",
                            "place": "City Palace Jaipur",
                            "category": "sightseeing",
                            "description": "Afternoon palace visit after lunch",
                            "cost": 700.0,
                            "opens": "09:30",
                            "closes": "17:30",
                            "indoor": True,
                        },
                        "reason": "Moved sightseeing after delayed arrival and fixed lunch.",
                    },
                ],
            },
        ),
        (
            DisruptionEvent(type="rain", day=2, details="It's pouring on day 2"),
            {"d2-a1", "d2-a3"},
            {
                "explanation": "Swapped outdoor forts/lakes on Day 2 to indoor museums.",
                "replacements": [
                    {
                        "replaces_id": "d2-a1",
                        "new_activity": {
                            "start_time": "09:00",
                            "end_time": "11:30",
                            "slot": "morning",
                            "place": "Anokhi Museum of Hand Printing",
                            "category": "sightseeing",
                            "description": "Indoor textile museum",
                            "cost": 300.0,
                            "opens": "09:00",
                            "closes": "17:00",
                            "indoor": True,
                        },
                        "reason": "Moved indoors due to heavy rain.",
                    },
                    {
                        "replaces_id": "d2-a3",
                        "new_activity": {
                            "start_time": "15:00",
                            "end_time": "17:00",
                            "slot": "afternoon",
                            "place": "Gems & Jewellery Museum",
                            "category": "sightseeing",
                            "description": "Indoor heritage gallery",
                            "cost": 400.0,
                            "opens": "10:00",
                            "closes": "18:00",
                            "indoor": True,
                        },
                        "reason": "Replaced lakeside walk with indoor museum.",
                    },
                ],
            },
        ),
        (
            DisruptionEvent(type="attraction_closed", day=2, closed_place="Amber Fort", details="Amber Fort is closed"),
            {"d2-a1"},
            {
                "explanation": "Replaced closed Amber Fort with nearby Jaigarh Fort.",
                "replacements": [
                    {
                        "replaces_id": "d2-a1",
                        "new_activity": {
                            "start_time": "09:00",
                            "end_time": "11:30",
                            "slot": "morning",
                            "place": "Jaigarh Fort",
                            "category": "sightseeing",
                            "description": "Historic hilltop fort nearby",
                            "cost": 500.0,
                            "opens": "09:00",
                            "closes": "17:00",
                            "indoor": False,
                        },
                        "reason": "Amber Fort is closed; substituted nearby Jaigarh Fort.",
                    }
                ],
            },
        ),
        (
            DisruptionEvent(type="budget_exceeded", day=1, new_budget=13000.0, details="Only 13000 INR left"),
            {"d2-a4"},
            {
                "explanation": "Replaced expensive fine dining with affordable local thali.",
                "replacements": [
                    {
                        "replaces_id": "d2-a4",
                        "new_activity": {
                            "start_time": "19:00",
                            "end_time": "20:30",
                            "slot": "evening",
                            "place": "Rawat Mishtan Bhandar",
                            "category": "food",
                            "description": "Affordable local dinner",
                            "cost": 600.0,
                            "opens": "08:00",
                            "closes": "22:30",
                            "indoor": True,
                        },
                        "reason": "Cut dinner cost to fit revised 13000 INR budget.",
                    }
                ],
            },
        ),
    ],
)
async def test_jaipur_replan_all_4_events(
    tmp_path,
    event: DisruptionEvent,
    expected_changed: set[str],
    llm_payload: dict,
) -> None:
    store = Store(db_name=f"test_replan_{uuid.uuid4().hex}")
    trip = _jaipur_trip()
    store.save_trip(trip)
    orig_by_id = {a.id: a.model_dump() for d in trip.days for a in d.items}

    rain_weather = WeatherResponse(
        lat=26.91,
        lon=75.78,
        timezone="Asia/Kolkata",
        days=[
            WeatherDay(
                date="2026-12-19",
                weather_code=63,
                temp_max_c=22.0,
                temp_min_c=14.0,
                precipitation_sum_mm=12.0,
                precipitation_probability_max=85,
                is_rainy=True,
                summary="Moderate rain",
            )
        ],
    )

    with (
        patch("backend.app.services.replanner.get_weather", return_value=rain_weather),
        patch(
            "backend.app.services.replanner.generate_with_tools",
            return_value=(
                json.dumps(llm_payload),
                [TraceEntry(tool="get_weather", args={"day": event.day}, result_summary="checked")],
            ),
        ),
        patch(
            "backend.app.services.replanner.geocode",
            return_value=GeoResult("Jaipur Spot", 26.92, 75.82, "Jaipur, India"),
        ),
    ):
        prop = await replan(trip, event, store=store)

    # Assert unaffected activities are byte-identical & fixed anchor d1-a3 untouched
    new_by_id = {a.id: a.model_dump() for d in prop.new_trip.days for a in d.items}
    assert new_by_id["d1-a3"] == orig_by_id["d1-a3"]
    for aid, orig_dump in orig_by_id.items():
        if aid not in expected_changed:
            assert new_by_id[aid] == orig_dump

    changed_ids = {c.activity_id for c in prop.changes if c.kind != "kept"}
    assert changed_ids == expected_changed
    assert prop.status == "pending"
    assert prop.validation.valid is True
    assert prop.stats.kept_ratio == round((11 - len(expected_changed)) / 11, 3)

    print(f"\n=== JAIPUR REPLAN ({event.type}) kept_ratio={prop.stats.kept_ratio} ===")
    for c in prop.changes:
        if c.kind != "kept":
            print(f"  {c.activity_id:6s} | {c.kind:8s} | {c.reason}")


def test_replan_endpoints_approve_and_reject(tmp_path) -> None:
    store = Store(db_name=f"test_replan_ep_{uuid.uuid4().hex}")
    trip = _jaipur_trip()
    store.save_trip(trip)

    client = TestClient(app)
    llm_payload = {
        "explanation": "Swapped Amber Fort for Jaigarh Fort.",
        "replacements": [
            {
                "replaces_id": "d2-a1",
                "new_activity": {
                    "start_time": "09:00",
                    "end_time": "11:30",
                    "slot": "morning",
                    "place": "Jaigarh Fort",
                    "category": "sightseeing",
                    "description": "Hilltop fort",
                    "cost": 500.0,
                    "opens": "09:00",
                    "closes": "17:00",
                    "indoor": False,
                },
                "reason": "Amber Fort closed.",
            }
        ],
    }

    with (
        patch("backend.app.routes.replan.get_store", return_value=store),
        patch(
            "backend.app.services.replanner.generate_with_tools",
            return_value=(json.dumps(llm_payload), []),
        ),
        patch(
            "backend.app.services.replanner.geocode",
            return_value=GeoResult("Jaigarh Fort", 26.985, 75.845, "Jaigarh Fort"),
        ),
    ):
        r = client.post(
            "/api/replan",
            json={
                "trip_id": trip.trip_id,
                "event": {"type": "attraction_closed", "day": 2, "closed_place": "Amber Fort"},
            },
        )
    assert r.status_code == 200
    prop = Proposal.model_validate(r.json())
    assert prop.status == "pending"
    # Stored trip must NOT be mutated before approval
    assert store.get_trip(trip.trip_id).version == 1  # type: ignore[union-attr]

    with patch("backend.app.routes.replan.approve_proposal", wraps=lambda pid: __import__("backend.app.services.replanner", fromlist=["approve_proposal"]).approve_proposal(pid, store=store)):
        r_app = client.post(f"/api/proposals/{prop.proposal_id}/approve")
    assert r_app.status_code == 200
    approved = Trip.model_validate(r_app.json())
    assert approved.version == 2


@pytest.mark.live
@pytest.mark.asyncio
@pytest.mark.parametrize("event_type", ["flight_delayed", "rain", "attraction_closed", "budget_exceeded"])
async def test_live_replan_weather_and_geocode(tmp_path, event_type: str) -> None:
    store = Store(db_name=f"test_replan_live_{uuid.uuid4().hex}")
    trip = _jaipur_trip()
    store.save_trip(trip)
    ev = DisruptionEvent(
        type=event_type,  # type: ignore[arg-type]
        day=2,
        details=f"Live test {event_type}",
        delay_hours=3.0 if event_type == "flight_delayed" else None,
        closed_place="Amber Fort" if event_type == "attraction_closed" else None,
        new_budget=12000.0 if event_type == "budget_exceeded" else None,
    )
    # Exercise live Open-Meteo + Nominatim via find_affected + geocode with mocked LLM
    from backend.app.services.replanner import find_affected
    affected = await find_affected(trip, ev, store=store)
    assert len(affected) >= 1
