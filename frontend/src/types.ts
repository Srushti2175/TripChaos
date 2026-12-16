export type TimeSlot = "morning" | "afternoon" | "evening";

export type ActivityCategory =
  | "sightseeing"
  | "food"
  | "transport"
  | "rest"
  | "activity"
  | "shopping"
  | "flight"
  | "train";

export type ActivitySource = "user_text" | "image" | "voice" | "ticket" | "replan";
export type TravelMode = "walk" | "transit" | "drive";
export type PaceMode = "relaxed" | "balanced" | "packed";

export type DisruptionType =
  | "flight_delayed"
  | "train_cancelled"
  | "rain"
  | "attraction_closed"
  | "budget_exceeded"
  | "other";

export type ChangeKind = "kept" | "modified" | "removed" | "added";
export type IssueSeverity = "error" | "warning";
export type ProposalStatus = "pending" | "approved" | "rejected";

export interface Activity {
  id: string;
  day: number;
  start_time: string;
  end_time: string;
  slot: TimeSlot;
  place: string;
  category: ActivityCategory;
  description: string;
  cost: number;
  lat?: number | null;
  lon?: number | null;
  opens?: string | null;
  closes?: string | null;
  indoor: boolean;
  source: ActivitySource;
  fixed: boolean;
}

export interface DayPlan {
  day: number;
  date: string;
  items: Activity[];
}

export interface Preferences {
  food: string;
  mobility: string;
  travel_mode: TravelMode;
  pace: PaceMode;
}

export interface Trip {
  trip_id: string;
  destination: string;
  start_date: string;
  num_days: number;
  budget_total: number;
  currency: string;
  travelers: number;
  interests: string[];
  preferences: Preferences;
  days: DayPlan[];
  version: number;
}

export interface PlanRequest {
  message: string;
  destination?: string | null;
  num_days?: number | null;
  budget?: number | null;
  interests?: string[] | null;
  start_date?: string | null;
  travelers?: number | null;
  currency?: string | null;
}

export interface DisruptionEvent {
  type: DisruptionType;
  day: number;
  details: string;
  delay_hours?: number | null;
  closed_place?: string | null;
  new_budget?: number | null;
}

export interface Change {
  kind: ChangeKind;
  activity_id: string;
  before?: Activity | null;
  after?: Activity | null;
  reason: string;
}

export interface Issue {
  code: string;
  severity: IssueSeverity;
  message: string;
  activity_id?: string | null;
}

export interface ProposalStats {
  total: number;
  kept: number;
  changed: number;
  kept_ratio: number;
}

export interface ValidationSummary {
  valid: boolean;
  issues: Issue[];
}

export interface TraceEntry {
  tool: string;
  args: Record<string, string | number | boolean | null>;
  result_summary: string;
}

export interface Proposal {
  proposal_id: string;
  trip_id: string;
  event: DisruptionEvent;
  explanation: string;
  changes: Change[];
  new_trip: Trip;
  stats: ProposalStats;
  validation: ValidationSummary;
  trace: TraceEntry[];
  status: ProposalStatus;
}

export interface PlanResponse {
  trip: Trip;
  issues: Issue[];
  assumptions: string[];
  timings_ms: Record<string, number>;
}

export interface ReplanRequest {
  trip_id: string;
  event?: DisruptionEvent | null;
  message?: string | null;
}

export interface WeatherDay {
  date: string;
  weather_code: number;
  temp_max_c: number;
  temp_min_c: number;
  precipitation_sum_mm: number;
  precipitation_probability_max: number;
  is_rainy: boolean;
  summary: string;
  source: "forecast" | "archive_typical";
}

export interface WeatherResponse {
  lat: number;
  lon: number;
  timezone: string;
  days: WeatherDay[];
}

export interface SuggestedActivity {
  title: string;
  description: string;
  category: ActivityCategory;
  duration_minutes: number;
  approx_cost: number;
  indoor: boolean;
}

export interface VisionResult {
  kind: "place_photo" | "screenshot" | "ticket" | "other";
  place_name: string;
  city: string;
  country: string;
  confidence: number;
  vibe: string;
  suggested_activity: SuggestedActivity;
  reasoning: string;
  ticket_type: string;
  ticket_date: string;
  ticket_time: string;
  ticket_from: string;
  ticket_to: string;
  booking_ref: string;
}

export interface UploadResponse {
  vision: VisionResult;
  trip: Trip;
  changes: Change[];
  issues: Issue[];
}

// Auth types
export interface User {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface SignupRequest {
  email: string;
  password: string;
  name: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

// ── Journey planner types ─────────────────────────────────────────────────

export type TransportMode = "flight" | "train" | "bus" | "drive" | "any";

export interface JourneyPlanRequest {
  source: string;
  destination: string;
  start_date: string;
  end_date: string;
  travelers: number;
  transport_mode: TransportMode;
  budget_total: number;
  currency: string;
  interests: string[];
  pace: PaceMode;
  food_pref: string;
}

export interface BudgetCategory {
  label: string;
  estimated: number;
  note: string;
}

export interface BudgetBreakdown {
  currency: string;
  total_budget: number;
  total_estimated: number;
  remaining: number;
  categories: BudgetCategory[];
  is_over_budget: boolean;
  cheaper_alternatives: string[];
  disclaimer: string;
}

export interface HotelSuggestion {
  name: string;
  area: string;
  price_per_night: number;
  currency: string;
  total_price: number;
  rating: number | null;
  description: string;
  amenities: string[];
  lat: number | null;
  lon: number | null;
  booking_note: string;
  is_estimate: boolean;
}

export interface HotelSuggestionsResponse {
  destination: string;
  check_in: string;
  check_out: string;
  travelers: number;
  suggestions: HotelSuggestion[];
  disclaimer: string;
}

export interface RouteInfo {
  source: string;
  destination: string;
  source_lat: number | null;
  source_lon: number | null;
  dest_lat: number | null;
  dest_lon: number | null;
  distance_km: number | null;
  travel_time_hours: number | null;
  recommended_stops: string[];
  transport_mode: string;
}

export interface JourneyPlanResponse {
  trip: Trip;
  route: RouteInfo;
  budget: BudgetBreakdown;
  hotels: HotelSuggestionsResponse;
  issues: Issue[];
  assumptions: string[];
  timings_ms: Record<string, number>;
}
