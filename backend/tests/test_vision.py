from __future__ import annotations

from pathlib import Path
import uuid
from unittest.mock import patch

from fastapi.testclient import TestClient
import pytest

from backend.app.main import app
from backend.app.schemas import (
    SuggestedActivity,
    Trip,
    UploadResponse,
    VisionResult,
)
from backend.app.services.tools.geocode import GeoResult
from backend.app.services.vision import analyze_image
from backend.app.store import Store


@pytest.mark.asyncio
async def test_analyze_image_validation() -> None:
    with pytest.raises(ValueError, match="Unsupported file type"):
        await analyze_image(b"123", "image/gif")

    with pytest.raises(ValueError, match="8 MB"):
        await analyze_image(b"x" * (8 * 1024 * 1024 + 1), "image/png")


def test_upload_landmark_and_reel_screenshot(tmp_path) -> None:
    store = Store(db_name=f"test_vision_{uuid.uuid4().hex}")
    base_trip = Trip.model_validate_json(
        Path("contract/example_trip.json").read_text(encoding="utf-8")
    )
    store.save_trip(base_trip)

    landmark_vision = VisionResult(
        kind="place_photo",
        place_name="Nijo Castle",
        city="Kyoto",
        country="Japan",
        confidence=0.95,
        vibe="Historic wooden palace and tranquil gardens",
        suggested_activity=SuggestedActivity(
            title="Visit Nijo Castle",
            description="Tour the Ninomaru Palace and nightingale floors.",
            category="sightseeing",
            duration_minutes=90,
            approx_cost=12.0,
            indoor=False,
        ),
        reasoning="Iconic Kyoto castle located near central Kyoto.",
    )

    reel_vision = VisionResult(
        kind="screenshot",
        place_name="Matcha House Uji",
        city="Kyoto",
        country="Japan",
        confidence=0.82,
        vibe="Cozy traditional tea house from Instagram reel",
        suggested_activity=SuggestedActivity(
            title="Matcha Tasting at Uji",
            description="Sample ceremonial matcha desserts.",
            category="food",
            duration_minutes=60,
            approx_cost=15.0,
            indoor=True,
        ),
        reasoning="Afternoon tea spot matching user food preferences.",
    )

    client = TestClient(app)

    with (
        patch("backend.app.services.vision.get_store", return_value=store),
        patch("backend.app.services.vision.generate_structured", return_value=landmark_vision),
        patch(
            "backend.app.services.vision.geocode",
            return_value=GeoResult("Nijo Castle, Kyoto", 35.0142, 135.7482, "Nijo Castle"),
        ),
        patch(
            "backend.app.services.vision.geocode_destination",
            return_value=GeoResult("Kyoto", 35.0116, 135.7681, "Kyoto, Japan"),
        ),
    ):
        r1 = client.post(
            "/api/upload",
            data={"trip_id": base_trip.trip_id, "note": "landmark photo"},
            files={"file": ("nijo.png", b"fake-png-bytes", "image/png")},
        )

    assert r1.status_code == 200
    res1 = UploadResponse.model_validate(r1.json())
    assert res1.vision.kind == "place_photo"
    assert res1.trip.version == 2
    assert len(res1.changes) == 1
    added1 = res1.changes[0].after
    assert added1 is not None
    assert added1.source == "image"
    assert added1.place == "Nijo Castle"
    assert not [i for i in res1.issues if i.severity == "error"]
    print("\nLANDMARK VISION RESULT:", res1.vision.model_dump_json())
    print("ADDED LANDMARK ACTIVITY:", added1.model_dump_json())

    with (
        patch("backend.app.services.vision.get_store", return_value=store),
        patch("backend.app.services.vision.generate_structured", return_value=reel_vision),
        patch(
            "backend.app.services.vision.geocode",
            return_value=GeoResult("Matcha House, Kyoto", 35.0040, 135.7660, "Matcha House"),
        ),
        patch(
            "backend.app.services.vision.geocode_destination",
            return_value=GeoResult("Kyoto", 35.0116, 135.7681, "Kyoto, Japan"),
        ),
    ):
        r2 = client.post(
            "/api/upload",
            data={"trip_id": base_trip.trip_id, "note": "reel screenshot"},
            files={"file": ("reel.webp", b"fake-webp-bytes", "image/webp")},
        )

    assert r2.status_code == 200
    res2 = UploadResponse.model_validate(r2.json())
    assert res2.vision.kind == "screenshot"
    assert res2.trip.version == 3
    added2 = res2.changes[0].after
    assert added2 is not None
    assert added2.source == "image"
    assert not [i for i in res2.issues if i.severity == "error"]
    print("REEL VISION RESULT:", res2.vision.model_dump_json())
    print("ADDED REEL ACTIVITY:", added2.model_dump_json())


def test_upload_far_from_destination_warns(tmp_path) -> None:
    store = Store(db_name=f"test_vision_far_{uuid.uuid4().hex}")
    base_trip = Trip.model_validate_json(
        Path("contract/example_trip.json").read_text(encoding="utf-8")
    )
    store.save_trip(base_trip)

    far_vision = VisionResult(
        kind="place_photo",
        place_name="Tokyo Tower",
        city="Tokyo",
        country="Japan",
        confidence=0.98,
        vibe="Iconic red lattice tower",
        suggested_activity=SuggestedActivity(
            title="Tokyo Tower Observation",
            description="View Tokyo skyline.",
            category="sightseeing",
            duration_minutes=90,
            approx_cost=15.0,
            indoor=True,
        ),
        reasoning="Tower in Tokyo (far from Kyoto).",
    )

    client = TestClient(app)
    with (
        patch("backend.app.services.vision.get_store", return_value=store),
        patch("backend.app.services.vision.generate_structured", return_value=far_vision),
        patch(
            "backend.app.services.vision.geocode",
            return_value=GeoResult("Tokyo Tower", 35.6586, 139.7454, "Tokyo Tower"),
        ),
        patch(
            "backend.app.services.vision.geocode_destination",
            return_value=GeoResult("Kyoto", 35.0116, 135.7681, "Kyoto, Japan"),
        ),
    ):
        r = client.post(
            "/api/upload",
            data={"trip_id": base_trip.trip_id},
            files={"file": ("tokyo.jpg", b"fake-jpeg", "image/jpeg")},
        )

    assert r.status_code == 200
    res = UploadResponse.model_validate(r.json())
    assert any("far from destination" in i.message for i in res.issues if i.severity == "warning")
