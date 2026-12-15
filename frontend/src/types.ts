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
