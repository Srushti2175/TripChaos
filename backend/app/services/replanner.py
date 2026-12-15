from __future__ import annotations

import json
from typing import Optional
import uuid

from pydantic import ValidationError

from backend.app.schemas import (
    Activity,
    Change,
    DisruptionEvent,
    LLMAffectedIds,
    LLMReplanProposal,
    Proposal,
    ProposalStats,
    TraceEntry,
    Trip,
    ValidationSummary,
)
from backend.app.services.llm import (
    LLMBadOutput,
    generate_structured,
    generate_with_tools,
    load_prompt,
)
from backend.app.services.tools.flights import get_flight_status
from backend.app.services.tools.geocode import geocode
from backend.app.services.tools.places import search_alternatives
from backend.app.services.tools.travel import estimate_travel_minutes
from backend.app.services.tools.weather import get_forecast as get_weather
from backend.app.services.validator import (
    DAY_END_MIN,
    parse_hhmm,
    repair_hints,
    validate_partial,
)
from backend.app.store import Store, get_store

CATEGORY_VALUE_SCORE: dict[str, float] = {
    "food": 1.4,
    "sightseeing": 1.3,
    "activity": 1.1,
    "shopping": 0.7,
    "rest": 0.9,
    "transport": 1.2,
    "flight": 1.5,
    "train": 1.5,
}


def _strip_json_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


async def classify_event(
    message_or_event: str | DisruptionEvent,
    trip: Optional[Trip] = None,
) -> DisruptionEvent:
    """
    Classify free text into a DisruptionEvent (temperature=0),
    or pass through simulator-button DisruptionEvent without calling LLM.
    """
    if isinstance(message_or_event, DisruptionEvent):
        return message_or_event

    prompt = load_prompt(
        "classifier",
        message=message_or_event,
        destination=trip.destination if trip else "Unknown",
        num_days=trip.num_days if trip else 3,
    )
    return await generate_structured(
        prompt=prompt,
        response_model=DisruptionEvent,
        system="Classify travel disruption messages accurately.",
        temperature=0.0,
    )


async def find_affected(
    trip: Trip,
    event: DisruptionEvent,
    store: Optional[Store] = None,
) -> set[str]:
    """
    Deterministically identify ONLY the affected activity IDs for an event.
    Activities with fixed=True are anchors and are NEVER moved or removed.
    For `other`, LLM names affected IDs and we verify they exist and are non-fixed.
    """
    day_plan = next((d for d in trip.days if d.day == event.day), None)
    if day_plan is None:
        return set()

    items = day_plan.items
    affected: set[str] = set()

    if event.type in ("flight_delayed", "train_cancelled"):
        delay_min = int((event.delay_hours or 2.5) * 60)
        transport_cats = ("flight", "train", "transport")
        # Find transport item on that day (if non-fixed) and later colliding items
        trigger_end: Optional[int] = None
        for a in items:
            if a.category in transport_cats:
                if not a.fixed:
                    affected.add(a.id)
                em = parse_hhmm(a.end_time) or 0
                trigger_end = em + delay_min
                break

        if trigger_end is None:
            trigger_end = 7 * 60 + delay_min

        for a in items:
            if a.fixed:
                continue
            sm = parse_hhmm(a.start_time) or 0
            em = parse_hhmm(a.end_time) or 0
            if sm < trigger_end or (em + delay_min) > DAY_END_MIN:
                affected.add(a.id)

        if not affected:
            first_non_fixed = next((a for a in items if not a.fixed), None)
            if first_non_fixed:
                affected.add(first_non_fixed.id)

    elif event.type == "rain":
        # Confirm with live Open-Meteo when coordinates exist
        first_geo = next(
            (a for a in items if a.lat is not None and a.lon is not None), None
        )
        rain_confirmed = True
        if first_geo and first_geo.lat is not None and first_geo.lon is not None:
            w = await get_weather(
                first_geo.lat, first_geo.lon, day_plan.date, days=1, store=store
            )
            if w.days:
                # Confirm if Open-Meteo reports rain OR user explicitly reported pouring/rain
                rain_confirmed = w.days[0].is_rainy or any(
                    tok in event.details.lower()
                    for tok in ("rain", "pour", "storm", "wet", "shower")
                )
        if rain_confirmed:
            for a in items:
                if not a.indoor and not a.fixed and a.category not in ("transport", "rest"):
                    affected.add(a.id)

    elif event.type == "attraction_closed":
        q = (event.closed_place or event.details or "").lower().strip()
        closed_slot: Optional[str] = None
        for a in items:
            if a.fixed:
                continue
            if q and (q == a.id.lower() or q in a.place.lower()):
                affected.add(a.id)
                closed_slot = a.slot
        if closed_slot:
            for a in items:
                if not a.fixed and a.slot == closed_slot and a.category == "transport":
                    affected.add(a.id)
        if not affected:
            cand = next((a for a in items if not a.fixed and a.category != "food"), None)
            if cand:
                affected.add(cand.id)

    elif event.type == "budget_exceeded":
        target_budget = event.new_budget if event.new_budget is not None else trip.budget_total
        future_items = [
            a for d in trip.days if d.day >= event.day for a in d.items
        ]
        total_cost = sum(a.cost for d in trip.days for a in d.items)
        # Paid non-fixed future activities sorted by lowest value-per-cost first
        paid_candidates = sorted(
            [a for a in future_items if not a.fixed and a.cost > 0],
            key=lambda a: CATEGORY_VALUE_SCORE.get(a.category, 1.0) / max(a.cost, 1.0),
        )
        for a in paid_candidates:
            if total_cost <= target_budget:
                break
            affected.add(a.id)
            total_cost -= a.cost

    else:  # other
        valid_ids = {a.id: a for d in trip.days for a in d.items if not a.fixed}
        items_desc = "\n".join(
            f"- {a.id}: day={a.day}, {a.start_time}-{a.end_time}, {a.place} ({a.category})"
            for a in valid_ids.values()
        )
        ext = await generate_structured(
            prompt=(
                f"Disruption: {event.details}\n"
                f"Select ONLY the affected activity IDs from:\n{items_desc}"
            ),
            response_model=LLMAffectedIds,
            system="Return only existing non-fixed activity IDs.",
            temperature=0.0,
        )
        for aid in ext.affected_ids:
            if aid in valid_ids:
                affected.add(aid)

    # Enforce fixed=True invariant
    fixed_ids = {a.id for d in trip.days for a in d.items if a.fixed}
    return affected - fixed_ids


def _apply_replacements(
    trip: Trip,
    affected_ids: set[str],
    proposal_out: LLMReplanProposal,
    coords_by_place: dict[str, tuple[float, float]],
) -> tuple[Trip, list[Change]]:
    new_trip = trip.model_copy(deep=True)
    rep_map = {r.replaces_id: r for r in proposal_out.replacements}
    changes: list[Change] = []

    for day in new_trip.days:
        updated_items: list[Activity] = []
        for orig in day.items:
            if orig.id not in affected_ids or orig.fixed:
                updated_items.append(orig.model_copy(deep=True))
                changes.append(
                    Change(
                        kind="kept",
                        activity_id=orig.id,
                        before=orig,
                        after=orig,
                        reason="Unaffected by disruption.",
                    )
                )
                continue

            rep = rep_map.get(orig.id)
            if rep is None:
                updated_items.append(orig.model_copy(deep=True))
                changes.append(
                    Change(
                        kind="kept",
                        activity_id=orig.id,
                        before=orig,
                        after=orig,
                        reason="No replacement needed.",
                    )
                )
                continue

            if rep.new_activity is None:
                changes.append(
                    Change(
                        kind="removed",
                        activity_id=orig.id,
                        before=orig,
                        after=None,
                        reason=rep.reason,
                    )
                )
                continue

            spec = rep.new_activity
            lat, lon = coords_by_place.get(spec.place, (orig.lat, orig.lon))
            new_act = Activity(
                id=orig.id,
                day=orig.day,
                start_time=spec.start_time,
                end_time=spec.end_time,
                slot=spec.slot,
                place=spec.place,
                category=spec.category,
                description=spec.description,
                cost=max(0.0, spec.cost),
                lat=lat,
                lon=lon,
                opens=spec.opens,
                closes=spec.closes,
                indoor=spec.indoor,
                source="replan",
                fixed=False,
            )
            updated_items.append(new_act)
            changes.append(
                Change(
                    kind="modified",
                    activity_id=orig.id,
                    before=orig,
                    after=new_act,
                    reason=rep.reason,
                )
            )
        updated_items.sort(key=lambda a: a.start_time)
        day.items = updated_items

    return new_trip, changes


async def replan(
    trip: Trip,
    event: DisruptionEvent,
    store: Optional[Store] = None,
) -> Proposal:
    """
    Minimal-diff replanning agent:
    1. Deterministic find_affected(trip, event)
    2. Plain Python tool loop (generate_with_tools, max 6 steps)
    3. Apply replacements ONLY to affected IDs on a copy
    4. validate_partial + 1 repair round if errors
    5. Return pending Proposal with diff, stats, trace, and validation
    """
    db = store or get_store()
    affected_ids = await find_affected(trip, event, store=db)

    if not affected_ids:
        all_acts = [a for d in trip.days for a in d.items]
        kept_changes = [
            Change(
                kind="kept",
                activity_id=a.id,
                before=a,
                after=a,
                reason="Unaffected by disruption.",
            )
            for a in all_acts
        ]
        prop = Proposal(
            proposal_id=f"prop-{uuid.uuid4().hex[:8]}",
            trip_id=trip.trip_id,
            event=event,
            explanation="No non-fixed activities were affected by this disruption.",
            changes=kept_changes,
            new_trip=trip.model_copy(deep=True),
            stats=ProposalStats(
                total=len(all_acts),
                kept=len(all_acts),
                changed=0,
                kept_ratio=1.0,
            ),
            validation=ValidationSummary(valid=True, issues=[]),
            trace=[],
            status="pending",
        )
        db.save_proposal(prop)
        return prop

    target_day = next((d for d in trip.days if d.day == event.day), trip.days[0])
    all_items = [a for d in trip.days for a in d.items]
    affected_acts = [a for a in all_items if a.id in affected_ids]
    unaffected_acts = [a for a in all_items if a.id not in affected_ids]

    budget_cap = event.new_budget if event.new_budget is not None else trip.budget_total
    unaffected_cost = sum(a.cost for a in unaffected_acts)
    remaining_budget = max(0.0, round(budget_cap - unaffected_cost, 2))

    affected_text = "\n".join(
        f"- id={a.id} | day={a.day} | {a.start_time}-{a.end_time} | {a.place} | "
        f"cat={a.category} | cost={a.cost} | indoor={a.indoor} | lat={a.lat}, lon={a.lon}"
        for a in affected_acts
    )
    unaffected_text = "\n".join(
        f"- FIXED id={a.id} | day={a.day} | {a.start_time}-{a.end_time} | {a.place} (lat={a.lat}, lon={a.lon})"
        for a in unaffected_acts
    ) or "(none)"

    sys_prompt = load_prompt(
        "replan_system",
        destination=trip.destination,
        day=event.day,
        date=target_day.date,
        currency=trip.currency,
        event_type=event.type,
        details=event.details or event.type,
        remaining_budget=remaining_budget,
        affected_text=affected_text,
        unaffected_text=unaffected_text,
    )

    tools = [
        get_weather,
        search_alternatives,
        estimate_travel_minutes,
        get_flight_status,
        geocode,
    ]
    raw_text, trace = await generate_with_tools(
        messages=[sys_prompt],
        tools=tools,
        max_steps=6,
        system="You are a minimal-diff travel replanning agent. Return valid JSON.",
        temperature=0.2,
    )

    try:
        llm_proposal = LLMReplanProposal.model_validate(
            json.loads(_strip_json_fences(raw_text))
        )
    except (json.JSONDecodeError, ValidationError):
        # Fallback to structured parser if tool-loop final text wasn't strict JSON
        llm_proposal = await generate_structured(
            prompt=f"{sys_prompt}\n\nTool output context:\n{raw_text}\nReturn strict JSON.",
            response_model=LLMReplanProposal,
            temperature=0.1,
        )

    # Filter out any unlisted IDs so LLM cannot touch unaffected activities
    llm_proposal.replacements = [
        r for r in llm_proposal.replacements if r.replaces_id in affected_ids
    ]

    # Geocode new replacement places
    coords_by_place: dict[str, tuple[float, float]] = {}
    for rep in llm_proposal.replacements:
        if rep.new_activity is not None:
            geo = await geocode(rep.new_activity.place, context=trip.destination, store=db)
            if geo is not None:
                coords_by_place[rep.new_activity.place] = (geo.lat, geo.lon)

    candidate_trip = trip.model_copy(deep=True)
    if event.new_budget is not None:
        candidate_trip.budget_total = event.new_budget

    new_trip, changes = _apply_replacements(
        candidate_trip, affected_ids, llm_proposal, coords_by_place
    )
    issues = validate_partial(trip, new_trip, affected_ids=affected_ids)
    errors = [i for i in issues if i.severity == "error"]

    # One repair round if errors exist
    if errors:
        repaired_prop = await generate_structured(
            prompt=(
                f"{sys_prompt}\n\n"
                f"Your previous replacements failed validation with:\n{repair_hints(errors)}\n"
                "Fix the replacements so all validation checks pass."
            ),
            response_model=LLMReplanProposal,
            system="Fix validation errors in replacements only.",
            temperature=0.1,
        )
        repaired_prop.replacements = [
            r for r in repaired_prop.replacements if r.replaces_id in affected_ids
        ]
        for rep in repaired_prop.replacements:
            if rep.new_activity is not None and rep.new_activity.place not in coords_by_place:
                geo = await geocode(rep.new_activity.place, context=trip.destination, store=db)
                if geo is not None:
                    coords_by_place[rep.new_activity.place] = (geo.lat, geo.lon)
        new_trip, changes = _apply_replacements(
            candidate_trip, affected_ids, repaired_prop, coords_by_place
        )
        llm_proposal = repaired_prop
        issues = validate_partial(trip, new_trip, affected_ids=affected_ids)

    total_acts = sum(len(d.items) for d in trip.days)
    changed_count = sum(1 for c in changes if c.kind != "kept")
    kept_count = max(0, total_acts - changed_count)
    kept_ratio = round(kept_count / total_acts, 3) if total_acts else 1.0
    is_valid = not any(i.severity == "error" for i in issues)

    proposal = Proposal(
        proposal_id=f"prop-{uuid.uuid4().hex[:8]}",
        trip_id=trip.trip_id,
        event=event,
        explanation=llm_proposal.explanation,
        changes=changes,
        new_trip=new_trip,
        stats=ProposalStats(
            total=total_acts,
            kept=kept_count,
            changed=changed_count,
            kept_ratio=kept_ratio,
        ),
        validation=ValidationSummary(valid=is_valid, issues=issues),
        trace=trace,
        status="pending",
    )
    db.save_proposal(proposal)
    return proposal


def approve_proposal(proposal_id: str, store: Optional[Store] = None) -> Trip:
    db = store or get_store()
    prop = db.get_proposal(proposal_id)
    if prop is None:
        raise ValueError(f"Proposal '{proposal_id}' not found.")
    current = db.get_trip(prop.trip_id)
    base_version = current.version if current else prop.new_trip.version
    prop.new_trip.version = base_version + 1
    prop.status = "approved"
    db.save_trip(prop.new_trip)
    db.save_proposal(prop)
    return prop.new_trip


def reject_proposal(proposal_id: str, store: Optional[Store] = None) -> Proposal:
    db = store or get_store()
    prop = db.get_proposal(proposal_id)
    if prop is None:
        raise ValueError(f"Proposal '{proposal_id}' not found.")
    prop.status = "rejected"
    db.save_proposal(prop)
    return prop
