from __future__ import annotations

import re
from typing import Optional

from backend.app.schemas import Activity, DayPlan, Issue, Trip
from backend.app.services.tools.travel import estimate_travel_minutes

HHMM_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")
DAY_START_MIN = 7 * 60   # 07:00
DAY_END_MIN = 23 * 60    # 23:00
MAX_DAILY_MIN = 12 * 60  # 12h


def parse_hhmm(value: Optional[str]) -> Optional[int]:
    if not value:
        return None
    m = HHMM_RE.match(value.strip())
    if not m:
        return None
    return int(m.group(1)) * 60 + int(m.group(2))


def _validate_day(day: DayPlan, trip: Trip, issues: list[Issue]) -> float:
    day_cost = 0.0
    active_min = 0
    food_count = 0
    prev: Optional[Activity] = None
    prev_end: Optional[int] = None

    for item in day.items:
        if item.day != day.day:
            issues.append(
                Issue(
                    code="SCHEMA",
                    severity="error",
                    message=f"Activity {item.id} has day={item.day} inside DayPlan day={day.day}.",
                    activity_id=item.id,
                )
            )
        if item.cost < 0:
            issues.append(
                Issue(
                    code="SCHEMA",
                    severity="error",
                    message=f"Activity {item.id} has negative cost {item.cost}.",
                    activity_id=item.id,
                )
            )
        day_cost += max(0.0, item.cost)

        if item.lat is None or item.lon is None:
            issues.append(
                Issue(
                    code="COORDS",
                    severity="warning",
                    message=f"'{item.place}' is missing coordinates (lat/lon).",
                    activity_id=item.id,
                )
            )

        start_m = parse_hhmm(item.start_time)
        end_m = parse_hhmm(item.end_time)
        if start_m is None or end_m is None:
            issues.append(
                Issue(
                    code="SCHEMA",
                    severity="error",
                    message=f"'{item.place}' has invalid HH:MM time ({item.start_time}-{item.end_time}).",
                    activity_id=item.id,
                )
            )
            continue

        if end_m <= start_m:
            issues.append(
                Issue(
                    code="TIME_ORDER",
                    severity="error",
                    message=f"'{item.place}' ends at {item.end_time} before/at start {item.start_time}.",
                    activity_id=item.id,
                )
            )
            continue

        if start_m < DAY_START_MIN or end_m > DAY_END_MIN:
            issues.append(
                Issue(
                    code="DAY_WINDOW",
                    severity="error",
                    message=f"'{item.place}' ({item.start_time}-{item.end_time}) is outside 07:00-23:00.",
                    activity_id=item.id,
                )
            )

        open_m = parse_hhmm(item.opens)
        close_m = parse_hhmm(item.closes)
        if open_m is not None and close_m is not None and close_m > open_m:
            if start_m < open_m or end_m > close_m:
                issues.append(
                    Issue(
                        code="OPENING_HOURS",
                        severity="error",
                        message=(
                            f"'{item.place}' ({item.start_time}-{item.end_time}) is outside "
                            f"opening hours ({item.opens}-{item.closes})."
                        ),
                        activity_id=item.id,
                    )
                )

        if prev is not None and prev_end is not None:
            if start_m < prev_end:
                issues.append(
                    Issue(
                        code="TIME_ORDER",
                        severity="error",
                        message=(
                            f"'{item.place}' ({item.start_time}) overlaps with "
                            f"'{prev.place}' (ends {prev.end_time})."
                        ),
                        activity_id=item.id,
                    )
                )
            elif item.category != "transport" and prev.category != "transport":
                needed = estimate_travel_minutes(
                    prev.lat,
                    prev.lon,
                    item.lat,
                    item.lon,
                    mode=trip.preferences.travel_mode,
                )
                gap = start_m - prev_end
                if gap < needed:
                    issues.append(
                        Issue(
                            code="TRAVEL_FEASIBILITY",
                            severity="error",
                            message=(
                                f"Only {gap}m between '{prev.place}' and '{item.place}', "
                                f"but {trip.preferences.travel_mode} needs {needed}m."
                            ),
                            activity_id=item.id,
                        )
                    )

        active_min += end_m - start_m
        if item.category == "food":
            food_count += 1
        prev = item
        prev_end = end_m

    if active_min > MAX_DAILY_MIN:
        issues.append(
            Issue(
                code="DAILY_LIMIT",
                severity="error",
                message=f"Day {day.day} active time is {active_min}m (max {MAX_DAILY_MIN}m / 12h).",
            )
        )

    if len(day.items) >= 3 and food_count < 2:
        issues.append(
            Issue(
                code="MEALS",
                severity="warning",
                message=f"Day {day.day} has {food_count} meal(s); recommend lunch and dinner.",
            )
        )

    return day_cost


def validate_trip(trip: Trip) -> list[Issue]:
    """
    Deterministic validator returning issues with stable codes:
    SCHEMA, TIME_ORDER, DAY_WINDOW, DAILY_LIMIT, TRAVEL_FEASIBILITY,
    OPENING_HOURS, BUDGET, COORDS, MEALS.
    """
    issues: list[Issue] = []
    if not trip.days or len(trip.days) != trip.num_days:
        issues.append(
            Issue(
                code="SCHEMA",
                severity="error",
                message=f"Trip num_days={trip.num_days} but has {len(trip.days)} day(s).",
            )
        )

    total_cost = 0.0
    for day in trip.days:
        total_cost += _validate_day(day, trip, issues)

    if total_cost > trip.budget_total:
        issues.append(
            Issue(
                code="BUDGET",
                severity="error",
                message=(
                    f"Total cost {total_cost:.2f} {trip.currency} exceeds budget "
                    f"{trip.budget_total:.2f} {trip.currency}."
                ),
            )
        )
    elif total_cost > 0.9 * trip.budget_total:
        issues.append(
            Issue(
                code="BUDGET",
                severity="warning",
                message=(
                    f"Total cost {total_cost:.2f} {trip.currency} is above 90% of budget "
                    f"{trip.budget_total:.2f} {trip.currency}."
                ),
            )
        )

    return issues


def repair_hints(issues: list[Issue]) -> str:
    """Format validation issues into concise LLM repair feedback."""
    if not issues:
        return "No issues."
    return "\n".join(
        f"- [{iss.code}] ({iss.severity}) {iss.message}"
        + (f" [activity={iss.activity_id}]" if iss.activity_id else "")
        for iss in issues
    )


def validate_partial(
    old: Trip,
    new: Trip,
    affected_ids: Optional[set[str]] = None,
) -> list[Issue]:
    """
    Validate `new` trip AND assert that no unaffected activity changed.
    """
    issues = validate_trip(new)
    old_map = {a.id: a for d in old.days for a in d.items}
    new_map = {a.id: a for d in new.days for a in d.items}

    for aid, old_act in old_map.items():
        if affected_ids is not None and aid in affected_ids:
            continue
        if affected_ids is None and not old_act.fixed:
            continue
        new_act = new_map.get(aid)
        if new_act is None or new_act.model_dump() != old_act.model_dump():
            issues.append(
                Issue(
                    code="SCHEMA",
                    severity="error",
                    message=f"Unaffected activity '{aid}' ({old_act.place}) was unexpectedly modified.",
                    activity_id=aid,
                )
            )
    return issues
