from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

TimeSlot = Literal["morning", "afternoon", "evening"]

ActivityCategory = Literal[
    "sightseeing",
    "food",
    "transport",
    "rest",
    "activity",
    "shopping",
    "flight",
    "train",
]

ActivitySource = Literal["user_text", "image", "voice", "ticket", "replan"]

TravelMode = Literal["walk", "transit", "drive"]
PaceMode = Literal["relaxed", "balanced", "packed"]

DisruptionType = Literal[
    "flight_delayed",
    "train_cancelled",
    "rain",
    "attraction_closed",
    "budget_exceeded",
    "other",
]

ChangeKind = Literal["kept", "modified", "removed", "added"]
IssueSeverity = Literal["error", "warning"]
ProposalStatus = Literal["pending", "approved", "rejected"]


class Activity(BaseModel):
    id: str
    day: int = Field(..., ge=1)
    start_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    slot: TimeSlot
    place: str
    category: ActivityCategory
    description: str = ""
    cost: float = Field(default=0.0, ge=0.0)
    lat: Optional[float] = None
    lon: Optional[float] = None
    opens: Optional[str] = None
    closes: Optional[str] = None
    indoor: bool = False
    source: ActivitySource = "user_text"
    fixed: bool = False


class DayPlan(BaseModel):
    day: int = Field(..., ge=1)
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    items: list[Activity] = Field(default_factory=list)


class Preferences(BaseModel):
    food: str = "local cuisine"
    mobility: str = "standard"
    travel_mode: TravelMode = "transit"
    pace: PaceMode = "balanced"


class Trip(BaseModel):
    trip_id: str
    destination: str
    start_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    num_days: int = Field(..., ge=1, le=10)
    budget_total: float = Field(..., gt=0)
    currency: str = "USD"
    travelers: int = Field(default=1, ge=1, le=20)
    interests: list[str] = Field(default_factory=list)
    preferences: Preferences = Field(default_factory=Preferences)
    days: list[DayPlan] = Field(default_factory=list)
    version: int = Field(default=1, ge=1)
    # Optional journey (source → destination) fields
    source_location: Optional[str] = None
    source_lat: Optional[float] = None
    source_lon: Optional[float] = None
    dest_lat: Optional[float] = None
    dest_lon: Optional[float] = None


class PlanRequest(BaseModel):
    message: str = ""
    destination: Optional[str] = None
    num_days: Optional[int] = None
    budget: Optional[float] = None
    interests: Optional[list[str]] = None
    start_date: Optional[str] = None
    travelers: Optional[int] = None
    currency: Optional[str] = None


class JourneyPlanRequest(BaseModel):
    source: str = Field(..., min_length=1)
    destination: str = Field(..., min_length=1)
    start_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    end_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    travelers: int = Field(default=1, ge=1, le=20)
    transport_mode: Literal["flight", "train", "bus", "drive", "any"] = "any"
    budget_total: float = Field(..., gt=0)
    currency: str = "USD"
    interests: list[str] = Field(default_factory=list)
    pace: PaceMode = "balanced"
    food_pref: str = "local cuisine"


class BudgetCategory(BaseModel):
    label: str
    estimated: float
    note: str = ""


class BudgetBreakdown(BaseModel):
    currency: str
    total_budget: float
    total_estimated: float
    remaining: float
    categories: list[BudgetCategory]
    is_over_budget: bool
    cheaper_alternatives: list[str] = Field(default_factory=list)
    disclaimer: str = "All figures are AI estimates. Verify with current sources before booking."


class HotelSuggestion(BaseModel):
    name: str
    area: str
    price_per_night: float
    currency: str
    total_price: float
    rating: Optional[float] = None
    description: str = ""
    amenities: list[str] = Field(default_factory=list)
    lat: Optional[float] = None
    lon: Optional[float] = None
    booking_note: str = "Verify availability and pricing on booking platforms."
    is_estimate: bool = True


class HotelSuggestionsResponse(BaseModel):
    destination: str
    check_in: str
    check_out: str
    travelers: int
    suggestions: list[HotelSuggestion]
    disclaimer: str = "Hotel suggestions are AI-generated estimates. Always verify on official booking platforms."


class RouteInfo(BaseModel):
    source: str
    destination: str
    source_lat: Optional[float] = None
    source_lon: Optional[float] = None
    dest_lat: Optional[float] = None
    dest_lon: Optional[float] = None
    distance_km: Optional[float] = None
    travel_time_hours: Optional[float] = None
    recommended_stops: list[str] = Field(default_factory=list)
    transport_mode: str = "any"


class JourneyPlanResponse(BaseModel):
    trip: Trip
    route: RouteInfo
    budget: BudgetBreakdown
    hotels: HotelSuggestionsResponse
    issues: list["Issue"] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    timings_ms: dict[str, int] = Field(default_factory=dict)


class DisruptionEvent(BaseModel):
    type: DisruptionType
    day: int = Field(default=1, ge=1)
    details: str = ""
    delay_hours: Optional[float] = Field(default=None, ge=0.0)
    closed_place: Optional[str] = None
    new_budget: Optional[float] = Field(default=None, gt=0.0)


class Change(BaseModel):
    kind: ChangeKind
    activity_id: str
    before: Optional[Activity] = None
    after: Optional[Activity] = None
    reason: str


class Issue(BaseModel):
    code: str
    severity: IssueSeverity
    message: str
    activity_id: Optional[str] = None


class ProposalStats(BaseModel):
    total: int
    kept: int
    changed: int
    kept_ratio: float


class ValidationSummary(BaseModel):
    valid: bool
    issues: list[Issue] = Field(default_factory=list)


class TraceEntry(BaseModel):
    tool: str
    args: dict[str, str | int | float | bool | None] = Field(default_factory=dict)
    result_summary: str


class Proposal(BaseModel):
    proposal_id: str
    trip_id: str
    event: DisruptionEvent
    explanation: str
    changes: list[Change] = Field(default_factory=list)
    new_trip: Trip
    stats: ProposalStats
    validation: ValidationSummary
    trace: list[TraceEntry] = Field(default_factory=list)
    status: ProposalStatus = "pending"


class PlanResponse(BaseModel):
    trip: Trip
    issues: list[Issue] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    timings_ms: dict[str, int] = Field(default_factory=dict)


class ReplanRequest(BaseModel):
    trip_id: str
    event: Optional[DisruptionEvent] = None
    message: Optional[str] = None


class WeatherDay(BaseModel):
    date: str
    weather_code: int
    temp_max_c: float
    temp_min_c: float
    precipitation_sum_mm: float
    precipitation_probability_max: int
    is_rainy: bool
    summary: str
    source: Literal["forecast", "archive_typical"] = "forecast"


class WeatherResponse(BaseModel):
    lat: float
    lon: float
    timezone: str
    days: list[WeatherDay] = Field(default_factory=list)


class SuggestedActivity(BaseModel):
    title: str
    description: str
    category: ActivityCategory
    duration_minutes: int = Field(default=90, ge=15, le=480)
    approx_cost: float = Field(default=0.0, ge=0.0)
    indoor: bool = False


class VisionResult(BaseModel):
    kind: Literal["place_photo", "screenshot", "ticket", "other"]
    place_name: str = ""
    city: str = ""
    country: str = ""
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    vibe: str = ""
    suggested_activity: SuggestedActivity
    reasoning: str = ""
    ticket_type: str = ""
    ticket_date: str = ""
    ticket_time: str = ""
    ticket_from: str = ""
    ticket_to: str = ""
    booking_ref: str = ""


class UploadResponse(BaseModel):
    vision: VisionResult
    trip: Trip
    changes: list[Change] = Field(default_factory=list)
    issues: list[Issue] = Field(default_factory=list)


# --- Flat LLM-facing schemas (no dict / Any) ---


class LLMExtractedPlanParams(BaseModel):
    destination: str
    num_days: int
    budget_total: float
    currency: str
    travelers: int
    start_date: str
    interests: list[str]
    food_pref: str
    mobility_pref: str
    travel_mode: TravelMode
    pace: PaceMode
    assumptions: list[str]


class LLMActivity(BaseModel):
    id: str
    day: int
    start_time: str
    end_time: str
    slot: TimeSlot
    place: str
    category: ActivityCategory
    description: str
    cost: float
    opens: Optional[str] = None
    closes: Optional[str] = None
    indoor: bool
    fixed: bool


class LLMDayPlan(BaseModel):
    day: int
    date: str
    items: list[LLMActivity]


class LLMItinerary(BaseModel):
    destination: str
    days: list[LLMDayPlan]


class LLMPlaceSuggestion(BaseModel):
    place: str
    description: str
    estimated_cost: float
    opens: Optional[str] = None
    closes: Optional[str] = None
    indoor: bool


class LLMPlacesResponse(BaseModel):
    suggestions: list[LLMPlaceSuggestion]


class LLMNewActivitySpec(BaseModel):
    start_time: str
    end_time: str
    slot: TimeSlot
    place: str
    category: ActivityCategory
    description: str
    cost: float
    opens: Optional[str] = None
    closes: Optional[str] = None
    indoor: bool


class LLMReplacementItem(BaseModel):
    replaces_id: str
    new_activity: Optional[LLMNewActivitySpec] = None
    reason: str


class LLMReplanProposal(BaseModel):
    explanation: str
    replacements: list[LLMReplacementItem]


class LLMAffectedIds(BaseModel):
    affected_ids: list[str]


class LLMVisionExtract(BaseModel):
    summary: str
    destination: str
    start_date: str
    end_date: str
    place: str
    start_time: str
    end_time: str
    category: ActivityCategory
    cost: float
    is_ticket_anchor: bool
    detected_disruption: str


# ── LLM schemas for journey planner ─────────────────────────────────────────

class LLMBudgetBreakdown(BaseModel):
    transport_cost: float
    hotel_cost: float
    food_cost: float
    activities_cost: float
    misc_cost: float
    total_estimated: float
    cheaper_alternatives: list[str]


class LLMHotelSuggestion(BaseModel):
    name: str
    area: str
    price_per_night: float
    rating: Optional[float] = None
    description: str
    amenities: list[str]
    lat: Optional[float] = None
    lon: Optional[float] = None


class LLMHotelSuggestions(BaseModel):
    suggestions: list[LLMHotelSuggestion]


class LLMRouteInfo(BaseModel):
    distance_km: float
    travel_time_hours: float
    recommended_stops: list[str]
