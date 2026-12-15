from __future__ import annotations

from io import BytesIO
from typing import Optional
import uuid

from pypdf import PdfReader

from backend.app.schemas import (
    Activity,
    Change,
    Issue,
    TimeSlot,
    Trip,
    UploadResponse,
    VisionResult,
)
from backend.app.services.llm import generate_structured, load_prompt
from backend.app.services.tools.geocode import geocode, geocode_destination
from backend.app.services.tools.travel import haversine_km
from backend.app.services.validator import (
    DAY_END_MIN,
    DAY_START_MIN,
    MAX_DAILY_MIN,
    parse_hhmm,
    validate_trip,
)
from backend.app.store import Store, get_store

ALLOWED_MIMES = {"image/png", "image/jpeg", "image/webp", "application/pdf"}
MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB


def _fmt_hhmm(minutes: int) -> str:
    m = max(0, min(23 * 60 + 59, minutes))
    return f"{m // 60:02d}:{m % 60:02d}"


def _slot_for_minutes(start_m: int) -> TimeSlot:
    if start_m < 12 * 60:
        return "morning"
    if start_m < 17 * 60:
        return "afternoon"
    return "evening"


async def analyze_image(
    image_bytes: bytes,
    mime_type: str,
    note: str = "",
) -> VisionResult:
    """
    Analyze an uploaded image (png/jpeg/webp) or PDF ticket (max 8 MB)
    using pypdf text extraction (with first-page image fallback) + Gemini.
    """
    norm_mime = "image/jpeg" if mime_type.lower() == "image/jpg" else mime_type.lower()
    if norm_mime not in ALLOWED_MIMES:
        raise ValueError(
            f"Unsupported file type '{mime_type}'. Allowed: png, jpeg, webp, pdf."
        )
    if not image_bytes:
        raise ValueError("Uploaded file is empty.")
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("File exceeds maximum allowed size of 8 MB.")

    prompt = load_prompt("vision_system", note=note)
    if norm_mime == "application/pdf":
        reader = PdfReader(BytesIO(image_bytes))
        pdf_text = "\n".join(
            (page.extract_text() or "").strip() for page in reader.pages[:3]
        ).strip()
        if pdf_text:
            return await generate_structured(
                prompt=f"{prompt}\n\nExtracted PDF ticket text:\n{pdf_text[:4000]}",
                response_model=VisionResult,
                system="You are a multimodal travel ticket & vision analyst.",
                temperature=0.1,
            )
        # Fallback to first-page embedded image if scanned PDF
        if reader.pages and reader.pages[0].images:
            first_img = reader.pages[0].images[0]
            return await generate_structured(
                prompt=prompt,
                response_model=VisionResult,
                system="You are a multimodal travel ticket & vision analyst.",
                images=[(first_img.data, "image/png")],
                temperature=0.1,
            )
        raise ValueError("Could not extract text or image from the uploaded PDF.")

    return await generate_structured(
        prompt=prompt,
        response_model=VisionResult,
        system="You are a multimodal travel vision analyst.",
        images=[(image_bytes, norm_mime)],
        temperature=0.1,
    )


def _find_best_gap(
    trip: Trip,
    lat: Optional[float],
    lon: Optional[float],
    duration_min: int,
) -> tuple[int, int, int]:
    """
    Find (day_number, start_min, end_min) in the day nearest to (lat, lon)
    without moving existing activities.
    """
    buffer_min = 25
    best_candidate: Optional[tuple[float, int, int, int, int]] = None

    for day in trip.days:
        sorted_items = sorted(day.items, key=lambda a: a.start_time)
        active_min = sum(
            max(0, (parse_hhmm(a.end_time) or 0) - (parse_hhmm(a.start_time) or 0))
            for a in sorted_items
        )
        if active_min + duration_min > MAX_DAILY_MIN:
            continue

        # Compute min distance to existing geocoded stops on this day
        dists = [
            haversine_km(lat, lon, a.lat, a.lon)
            for a in sorted_items
            if lat is not None and lon is not None and a.lat is not None and a.lon is not None
        ]
        min_dist = min(dists) if dists else 0.0

        # Build occupied intervals
        occupied: list[tuple[int, int]] = []
        for a in sorted_items:
            sm = parse_hhmm(a.start_time)
            em = parse_hhmm(a.end_time)
            if sm is not None and em is not None:
                occupied.append((sm, em))

        # Search free gaps in [07:00, 23:00]
        candidate_starts: list[int] = []
        if not occupied:
            candidate_starts.append(9 * 60)
        else:
            if occupied[0][0] - DAY_START_MIN >= duration_min + buffer_min:
                candidate_starts.append(max(DAY_START_MIN, occupied[0][0] - buffer_min - duration_min))
            for idx in range(len(occupied) - 1):
                gap_start = occupied[idx][1] + buffer_min
                gap_end = occupied[idx + 1][0] - buffer_min
                if gap_end - gap_start >= duration_min:
                    candidate_starts.append(gap_start)
            tail_start = occupied[-1][1] + buffer_min
            if DAY_END_MIN - tail_start >= duration_min:
                candidate_starts.append(tail_start)

        if candidate_starts:
            start_m = candidate_starts[0]
            score = (min_dist, len(sorted_items), day.day, start_m, start_m + duration_min)
            if best_candidate is None or score < best_candidate:
                best_candidate = score

    if best_candidate is not None:
        return best_candidate[2], best_candidate[3], best_candidate[4]

    # Fallback: last day afternoon slot
    last_day = trip.days[-1].day if trip.days else 1
    return last_day, 16 * 60, min(DAY_END_MIN, 16 * 60 + duration_min)


async def upload_and_insert(
    trip_id: str,
    image_bytes: bytes,
    mime_type: str,
    note: str = "",
    store: Optional[Store] = None,
) -> UploadResponse:
    """
    Analyze uploaded image, geocode place, insert suggested activity into the best
    free gap nearest existing stops, validate, bump version, and save.
    """
    db = store or get_store()
    trip = db.get_trip(trip_id)
    if trip is None:
        raise LookupError(f"Trip '{trip_id}' not found.")

    vision = await analyze_image(image_bytes, mime_type, note=note)

    place_query = vision.place_name.strip() or vision.suggested_activity.title
    geo_ctx = vision.city.strip() or trip.destination
    geo = await geocode(place_query, context=geo_ctx, store=db)

    lat = geo.lat if geo else None
    lon = geo.lon if geo else None
    extra_warnings: list[Issue] = []

    if geo is not None:
        dest_geo = await geocode_destination(trip.destination, store=db)
        if dest_geo is not None:
            dist_km = haversine_km(dest_geo.lat, dest_geo.lon, geo.lat, geo.lon)
            if dist_km > 50.0:
                extra_warnings.append(
                    Issue(
                        code="COORDS",
                        severity="warning",
                        message=(
                            f"'{place_query}' is {dist_km:.1f} km from {trip.destination} "
                            "(far from destination)."
                        ),
                    )
                )

    duration_min = max(30, min(240, vision.suggested_activity.duration_minutes))
    target_day_num, start_m, end_m = _find_best_gap(trip, lat, lon, duration_min)

    new_trip = trip.model_copy(deep=True)
    target_day = next((d for d in new_trip.days if d.day == target_day_num), new_trip.days[0])
    new_id = f"d{target_day.day}-img-{uuid.uuid4().hex[:4]}"

    is_ticket = vision.kind == "ticket"
    new_act = Activity(
        id=new_id,
        day=target_day.day,
        start_time=_fmt_hhmm(start_m),
        end_time=_fmt_hhmm(end_m),
        slot=_slot_for_minutes(start_m),
        place=place_query,
        category=vision.suggested_activity.category,
        description=vision.suggested_activity.description,
        cost=max(0.0, vision.suggested_activity.approx_cost),
        lat=lat,
        lon=lon,
        indoor=vision.suggested_activity.indoor,
        source="ticket" if is_ticket else "image",
        fixed=is_ticket,
    )
    target_day.items.append(new_act)
    target_day.items.sort(key=lambda a: a.start_time)

    for w in extra_warnings:
        w.activity_id = new_id

    issues = validate_trip(new_trip) + extra_warnings
    new_trip.version = trip.version + 1
    db.save_trip(new_trip)

    changes = [
        Change(
            kind="added",
            activity_id=new_id,
            before=None,
            after=new_act,
            reason=vision.reasoning or f"Added from uploaded {vision.kind}.",
        )
    ]

    return UploadResponse(
        vision=vision,
        trip=new_trip,
        changes=changes,
        issues=issues,
    )
