from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from pydantic import BaseModel
import pytest

from backend.app.main import app
from backend.app.schemas import (
    Activity,
    DayPlan,
    Preferences,
    Trip,
)
from backend.app.services.llm import (
    LLMBadOutput,
    generate_structured,
    generate_with_tools,
)
from backend.app.services.tools.geocode import geocode_destination
from backend.app.services.tools.travel import estimate_travel_minutes, haversine_km
from backend.app.services.tools.weather import get_forecast, is_rainy_day
from backend.app.services.validator import (
    repair_hints,
    validate_partial,
    validate_trip,
)


def _act(
    aid: str,
    day: int,
    start: str,
    end: str,
    *,
    place: str = "Place",
    cat: str = "sightseeing",
    cost: float = 10.0,
    lat: float | None = 35.0,
    lon: float | None = 135.7,
    opens: str | None = "07:00",
    closes: str | None = "23:00",
    indoor: bool = True,
    fixed: bool = False,
) -> Activity:
    return Activity(
        id=aid,
        day=day,
        start_time=start,
        end_time=end,
        slot="morning",
        place=place,
        category=cat,  # type: ignore[arg-type]
        description="desc",
        cost=cost,
        lat=lat,
        lon=lon,
        opens=opens,
        closes=closes,
        indoor=indoor,
        source="user_text",
        fixed=fixed,
    )


def _base_trip(items: list[Activity] | None = None, budget: float = 200.0) -> Trip:
    default_items = [
        _act("d1-a1", 1, "09:00", "11:00", place="Museum", cat="sightseeing", cost=20.0),
        _act("d1-a2", 1, "12:00", "13:00", place="Lunch Cafe", cat="food", cost=25.0),
        _act("d1-a3", 1, "14:00", "16:00", place="Gallery", cat="activity", cost=15.0),
        _act("d1-a4", 1, "18:30", "20:00", place="Dinner Bistro", cat="food", cost=40.0),
    ]
    return Trip(
        trip_id="t-1",
        destination="Kyoto",
        start_date="2026-12-18",
        num_days=1,
        budget_total=budget,
        currency="USD",
        travelers=1,
        interests=["art"],
        preferences=Preferences(),
        days=[DayPlan(day=1, date="2026-12-18", items=items if items is not None else default_items)],
        version=1,
    )


def test_example_trip_contract_validates() -> None:
    raw = Path("contract/example_trip.json").read_text(encoding="utf-8")
    trip = Trip.model_validate_json(raw)
    assert trip.num_days == 3
    issues = validate_trip(trip)
    assert not [i for i in issues if i.severity == "error"]


# --- Validator pass + fail fixtures per rule ---

def test_validator_pass_fixture() -> None:
    trip = _base_trip()
    issues = validate_trip(trip)
    assert issues == []


def test_validator_schema_fail() -> None:
    trip = _base_trip()
    trip.days[0].items[0].day = 2
    assert any(i.code == "SCHEMA" for i in validate_trip(trip))


def test_validator_time_order_fail() -> None:
    trip = _base_trip([
        _act("d1-a1", 1, "10:00", "12:00"),
        _act("d1-a2", 1, "11:30", "13:00", cat="food"),
        _act("d1-a3", 1, "18:00", "19:30", cat="food"),
    ])
    assert any(i.code == "TIME_ORDER" for i in validate_trip(trip))


def test_validator_day_window_fail() -> None:
    trip = _base_trip([
        _act("d1-a1", 1, "06:30", "08:00"),
        _act("d1-a2", 1, "12:00", "13:00", cat="food"),
        _act("d1-a3", 1, "18:00", "19:30", cat="food"),
    ])
    assert any(i.code == "DAY_WINDOW" for i in validate_trip(trip))


def test_validator_daily_limit_fail() -> None:
    trip = _base_trip([
        _act("d1-a1", 1, "07:00", "14:00"),
        _act("d1-a2", 1, "14:30", "20:00", cat="food"),
        _act("d1-a3", 1, "20:30", "22:00", cat="food"),
    ])
    assert any(i.code == "DAILY_LIMIT" for i in validate_trip(trip))


def test_validator_travel_feasibility_fail() -> None:
    trip = _base_trip([
        _act("d1-a1", 1, "09:00", "11:00", lat=35.0, lon=135.7),
        _act("d1-a2", 1, "11:05", "12:30", lat=35.2, lon=135.9, cat="food"),
        _act("d1-a3", 1, "18:00", "19:30", lat=35.2, lon=135.9, cat="food"),
    ])
    assert any(i.code == "TRAVEL_FEASIBILITY" for i in validate_trip(trip))


def test_validator_opening_hours_fail() -> None:
    trip = _base_trip([
        _act("d1-a1", 1, "08:00", "10:00", opens="10:00", closes="18:00"),
        _act("d1-a2", 1, "12:00", "13:00", cat="food"),
        _act("d1-a3", 1, "18:00", "19:30", cat="food"),
    ])
    assert any(i.code == "OPENING_HOURS" for i in validate_trip(trip))


def test_validator_budget_error_and_warn() -> None:
    over = _base_trip(budget=50.0)
    assert any(i.code == "BUDGET" and i.severity == "error" for i in validate_trip(over))

    near = _base_trip(budget=105.0)  # total=100 > 90% of 105
    assert any(i.code == "BUDGET" and i.severity == "warning" for i in validate_trip(near))


def test_validator_coords_and_meals_warn() -> None:
    trip = _base_trip([
        _act("d1-a1", 1, "09:00", "10:30", lat=None, lon=None),
        _act("d1-a2", 1, "11:00", "12:30"),
        _act("d1-a3", 1, "14:00", "16:00"),
    ])
    codes = {i.code for i in validate_trip(trip)}
    assert "COORDS" in codes
    assert "MEALS" in codes
    assert "COORDS" in repair_hints(validate_trip(trip))


def test_validate_partial_detects_modified_unaffected() -> None:
    old = _base_trip()
    new = old.model_copy(deep=True)
    new.days[0].items[1].place = "Tampered Cafe"
    issues = validate_partial(old, new, affected_ids={"d1-a1"})
    assert any("unexpectedly modified" in i.message for i in issues)


# --- Travel & Rain maths ---

def test_travel_maths() -> None:
    km = haversine_km(35.0, 135.7, 35.0, 135.7)
    assert km == 0.0
    m_walk = estimate_travel_minutes(35.0, 135.7, 35.045, 135.7, mode="walk")
    m_drive = estimate_travel_minutes(35.0, 135.7, 35.045, 135.7, mode="drive")
    assert m_walk > m_drive >= 10


def test_rain_detection() -> None:
    assert is_rainy_day(0, 60, 0.0) is True
    assert is_rainy_day(0, 10, 5.0) is True
    assert is_rainy_day(63, 10, 0.0) is True
    assert is_rainy_day(1, 20, 0.5) is False


# --- Mocked LLM retry, disk cache, and tool loop ---

class _DummyOut(BaseModel):
    msg: str


@pytest.mark.asyncio
async def test_llm_retry_and_cache(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(
        "backend.app.services.llm.get_settings",
        lambda: SimpleNamespace(
            gemini_api_key="test-key",
            llm_model="gemini-2.5-flash",
            llm_cache_dir=str(tmp_path),
        ),
    )

    calls = {"n": 0}

    def fake_gen(**kwargs):
        calls["n"] += 1
        if calls["n"] < 3:
            return SimpleNamespace(text="{bad json", usage_metadata=None)
        return SimpleNamespace(text='{"msg": "ok"}', usage_metadata=None)

    fake_client = MagicMock()
    fake_client.models.generate_content.side_effect = fake_gen

    with patch("backend.app.services.llm.genai.Client", return_value=fake_client):
        res1 = await generate_structured("hello-cache", _DummyOut, temperature=0.1)
        # Second call with same prompt & temp<=0.2 hits on-disk cache
        res2 = await generate_structured("hello-cache", _DummyOut, temperature=0.1)

    assert res1.msg == "ok"
    assert res2.msg == "ok"
    assert calls["n"] == 3  # 1 initial + 2 retries; 2nd call cached!

    # 3 bad outputs raise LLMBadOutput
    fake_client.models.generate_content.side_effect = lambda **kw: SimpleNamespace(
        text="not-json", usage_metadata=None
    )
    with patch("backend.app.services.llm.genai.Client", return_value=fake_client):
        with pytest.raises(LLMBadOutput):
            await generate_structured("hello-fail", _DummyOut, temperature=0.5)


@pytest.mark.asyncio
async def test_llm_tool_calling_loop(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(
        "backend.app.services.llm.get_settings",
        lambda: SimpleNamespace(
            gemini_api_key="test-key",
            llm_model="gemini-2.5-flash",
            llm_cache_dir=str(tmp_path),
        ),
    )

    def add_numbers(a: int, b: int) -> dict[str, int]:
        """Add two integers."""
        return {"sum": a + b}

    step = {"i": 0}

    def fake_gen(**kwargs):
        step["i"] += 1
        if step["i"] == 1:
            fc = SimpleNamespace(name="add_numbers", args={"a": 2, "b": 3})
            return SimpleNamespace(
                function_calls=[fc],
                candidates=[SimpleNamespace(content=None)],
                text="",
                usage_metadata=None,
            )
        return SimpleNamespace(function_calls=[], text="The sum is 5.", usage_metadata=None)

    fake_client = MagicMock()
    fake_client.models.generate_content.side_effect = fake_gen

    with patch("backend.app.services.llm.genai.Client", return_value=fake_client):
        text, trace = await generate_with_tools(["Add 2 and 3"], tools=[add_numbers])

    assert text == "The sum is 5."
    assert len(trace) == 1
    assert trace[0].tool == "add_numbers"
    assert "5" in trace[0].result_summary


def test_api_health_and_plan_422() -> None:
    client = TestClient(app)
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    bad = client.post("/api/plan", json={"message": "20 days in Paris", "num_days": 15})
    assert bad.status_code == 422


# --- Live external API tests ---

@pytest.mark.live
@pytest.mark.asyncio
async def test_live_open_meteo_and_nominatim() -> None:
    geo = await geocode_destination("Paris")
    assert geo is not None
    assert 48.0 < geo.lat < 49.5
    weather = await get_forecast(geo.lat, geo.lon, "2026-12-12", days=2)
    assert len(weather.days) == 2
