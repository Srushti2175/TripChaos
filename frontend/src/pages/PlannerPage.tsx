/**
 * PlannerPage – Full AI-powered journey planner
 *
 * Tabs:
 *   1. Setup    – journey details form (source, dest, dates, budget, etc.)
 *   2. Itinerary – day-wise AI itinerary + disruption panel + chat modify
 *   3. Map       – interactive Leaflet map with route + stops
 *   4. Budget    – breakdown chart + cheaper alternatives
 *   5. Hotels    – AI hotel suggestions with ratings
 *   6. Discover  – photo upload → Gemini Vision → place suggestions
 */

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  MapPin, Calendar, Users, Wallet, Utensils, Zap,
  Hotel, Camera, RefreshCw, CheckCircle2,
  AlertTriangle, Sparkles, ChevronRight, Star
} from "lucide-react";
import {
  approveProposal, createReplanProposal,
  getWeather, planJourney, rejectProposal, uploadMedia,
} from "../api";
import { DisruptionPanel, type ChangeHistoryItem } from "../components/DisruptionPanel";
import { TimelinePanel } from "../components/TimelinePanel";
import { TripMap } from "../components/TripMap";
import { CategoryIcon, LocationPin, Backpacker } from "../components/Doodles";
import type {
  BudgetBreakdown, DisruptionEvent, HotelSuggestionsResponse,
  Issue, JourneyPlanRequest, JourneyPlanResponse,
  Proposal, RouteInfo, TransportMode, Trip,
  UploadResponse, WeatherDay,
} from "../types";

// ── colour tokens (inline, palette-safe) ─────────────────────────────────
const F = "#1F3123"; const A = "#BE6C11"; const T = "#CFAC7F"; const P = "#F0DFC1";

type PlannerTab = "setup" | "itinerary" | "map" | "budget" | "hotels" | "discover";

const TABS: { id: PlannerTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id:"setup",     label:"Journey",   icon: MapPin       },
  { id:"itinerary", label:"Itinerary", icon: Calendar     },
  { id:"map",       label:"Map",       icon: MapPin       },
  { id:"budget",    label:"Budget",    icon: Wallet       },
  { id:"hotels",    label:"Hotels",    icon: Hotel        },
  { id:"discover",  label:"Discover",  icon: Camera       },
];

const TRANSPORT_OPTS: { value: TransportMode; label: string; emoji: string }[] = [
  { value:"any",    label:"Any",    emoji:"🚀" },
  { value:"flight", label:"Flight", emoji:"✈️" },
  { value:"train",  label:"Train",  emoji:"🚆" },
  { value:"bus",    label:"Bus",    emoji:"🚌" },
  { value:"drive",  label:"Drive",  emoji:"🚗" },
];

const PACE_OPTS = [
  { value:"relaxed",  label:"Relaxed",  emoji:"😌" },
  { value:"balanced", label:"Balanced", emoji:"⚖️" },
  { value:"packed",   label:"Packed",   emoji:"🏃" },
];

// ── card styles ───────────────────────────────────────────────────────────
const cardSty: React.CSSProperties = {
  background: P, border:`1.5px solid rgba(207,172,127,0.55)`, borderRadius:"1.5rem",
};
const tileSty = (dark: boolean): React.CSSProperties => ({
  background: dark ? F : A,
  border: dark ? "1.5px solid rgba(207,172,127,0.18)" : "1.5px solid rgba(240,223,193,0.25)",
  borderRadius:"1.5rem", color: P,
});

// ── helpers ───────────────────────────────────────────────────────────────
function today() {
  return new Date().toISOString().split("T")[0];
}
function addDays(d: string, n: number) {
  const dt = new Date(d);
  dt.setDate(dt.getDate() + n);
  return dt.toISOString().split("T")[0];
}

// ═══════════════════════════════════════════════════════════════════════════
// Sub-components
// ═══════════════════════════════════════════════════════════════════════════

/** Tab bar */
function TabBar({ active, onChange, hasResult }: {
  active: PlannerTab; onChange: (t: PlannerTab) => void; hasResult: boolean;
}) {
  return (
    <div className="flex gap-1 overflow-x-auto pb-1" style={{ scrollbarWidth:"none" }}>
      {TABS.map(({ id, label, icon: Icon }) => {
        const locked = id !== "setup" && !hasResult;
        return (
          <button key={id} disabled={locked}
            onClick={() => onChange(id)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition shrink-0"
            style={active === id
              ? { background: A, color: P, border:"1.5px solid rgba(190,108,17,0.5)" }
              : locked
              ? { background:"rgba(207,172,127,0.12)", color:"rgba(31,49,35,0.35)", border:"1.5px solid rgba(207,172,127,0.20)", cursor:"not-allowed" }
              : { background:"rgba(207,172,127,0.18)", color: F, border:"1.5px solid rgba(207,172,127,0.40)" }}>
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** Field wrapper component - defined outside to avoid re-creation */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

/** Journey Setup form */
function SetupForm({ onSubmit, loading }: {
  onSubmit: (req: JourneyPlanRequest) => void; loading: boolean;
}) {
  const [form, setForm] = useState<JourneyPlanRequest>({
    source: "", destination: "",
    start_date: today(), end_date: addDays(today(), 3),
    travelers: 2, transport_mode: "any",
    budget_total: 1000, currency: "USD",
    interests: [], pace: "balanced", food_pref: "local cuisine",
  });
  const [interestInput, setInterestInput] = useState("");

  const addInterest = () => {
    const t = interestInput.trim();
    if (t && !form.interests.includes(t)) {
      setForm(f => ({ ...f, interests: [...f.interests, t] }));
    }
    setInterestInput("");
  };

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto space-y-5">
      {/* Hero */}
      <div className="rounded-3xl p-5 flex items-center gap-4 relative overflow-hidden"
        style={tileSty(true)}>
        <Backpacker className="hidden sm:block w-16 shrink-0 doodle-b" />
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest block mb-1" style={{ color: T }}>AI Journey Planner</span>
          <h1 className="font-display font-bold text-xl" style={{ color: P }}>Where would you like to go?</h1>
          <p className="text-xs mt-1" style={{ color:"rgba(207,172,127,0.75)" }}>Fill in your journey details and Gemini AI will plan everything for you.</p>
        </div>
      </div>

      <div className="rounded-3xl p-5 space-y-5" style={cardSty}>

        {/* Source & Destination */}
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="From (source)">
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: T }} />
              <input value={form.source} onChange={e => setForm(f => ({ ...f, source: e.target.value }))}
                placeholder="e.g. Mumbai, Delhi" className="input pl-9" />
            </div>
          </Field>
          <Field label="To (destination)">
            <div className="relative">
              <LocationPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" color={A} />
              <input value={form.destination} onChange={e => setForm(f => ({ ...f, destination: e.target.value }))}
                placeholder="e.g. Goa, Paris, Tokyo" className="input pl-9" />
            </div>
          </Field>
        </div>

        {/* Dates */}
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Start date">
            <input type="date" value={form.start_date}
              onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} className="input" />
          </Field>
          <Field label="End date">
            <input type="date" value={form.end_date}
              onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))} className="input" />
          </Field>
        </div>

        {/* Travelers & Currency */}
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Travelers">
            <div className="relative">
              <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: T }} />
              <input type="number" min={1} max={20} value={form.travelers}
                onChange={e => setForm(f => ({ ...f, travelers: Number(e.target.value) }))} className="input pl-9" />
            </div>
          </Field>
          <Field label="Currency">
            <select value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))} className="input">
              {["USD","EUR","GBP","INR","JPY","AUD","CAD","SGD","AED","THB"].map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>

        {/* Budget */}
        <Field label={`Total Budget (${form.currency})`}>
          <div className="relative">
            <Wallet className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: T }} />
            <input type="number" min={1} value={form.budget_total}
              onChange={e => setForm(f => ({ ...f, budget_total: Number(e.target.value) }))} className="input pl-9" />
          </div>
        </Field>

        {/* Transport preference */}
        <Field label="Transport preference">
          <div className="flex flex-wrap gap-2">
            {TRANSPORT_OPTS.map(o => (
              <button key={o.value} type="button" onClick={() => setForm(f => ({ ...f, transport_mode: o.value }))}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border-2 transition"
                style={form.transport_mode === o.value
                  ? { background: F, color: P, borderColor: F }
                  : { background:"rgba(207,172,127,0.18)", color: F, borderColor:"rgba(207,172,127,0.45)" }}>
                {o.emoji} {o.label}
              </button>
            ))}
          </div>
        </Field>

        {/* Pace */}
        <Field label="Travel pace">
          <div className="flex flex-wrap gap-2">
            {PACE_OPTS.map(o => (
              <button key={o.value} type="button" onClick={() => setForm(f => ({ ...f, pace: o.value as "relaxed"|"balanced"|"packed" }))}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border-2 transition"
                style={form.pace === o.value
                  ? { background: A, color: P, borderColor: A }
                  : { background:"rgba(207,172,127,0.18)", color: F, borderColor:"rgba(207,172,127,0.45)" }}>
                {o.emoji} {o.label}
              </button>
            ))}
          </div>
        </Field>

        {/* Food preference */}
        <Field label="Food preference">
          <div className="relative">
            <Utensils className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: T }} />
            <input value={form.food_pref} onChange={e => setForm(f => ({ ...f, food_pref: e.target.value }))}
              placeholder="e.g. local cuisine, vegetarian, street food" className="input pl-9" />
          </div>
        </Field>

        {/* Interests */}
        <Field label="Interests (optional)">
          <div className="flex gap-2">
            <input value={interestInput} onChange={e => setInterestInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addInterest(); }}}
              placeholder="temples, food, beaches… press Enter to add"
              className="input flex-1" />
            <button type="button" onClick={addInterest} className="btn-secondary text-xs px-3 py-2">Add</button>
          </div>
          {form.interests.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {form.interests.map(i => (
                <span key={i} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold"
                  style={{ background:`rgba(190,108,17,0.12)`, border:`1px solid rgba(190,108,17,0.35)`, color: A }}>
                  {i}
                  <button type="button" onClick={() => setForm(f => ({ ...f, interests: f.interests.filter(x => x !== i) }))}
                    className="text-xs font-bold ml-0.5 opacity-60 hover:opacity-100">×</button>
                </span>
              ))}
            </div>
          )}
        </Field>

        {/* Submit */}
        <button
          type="button"
          disabled={loading || !form.source.trim() || !form.destination.trim()}
          onClick={() => onSubmit(form)}
          className="btn-primary w-full py-3 text-sm"
          style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:"0.5rem" }}>
          {loading
            ? <><RefreshCw className="w-4 h-4 animate-spin" /> Planning your journey…</>
            : <><Sparkles className="w-4 h-4" /> Generate Complete Journey Plan</>}
        </button>

        <p className="text-center text-[11px]" style={{ color:"rgba(31,49,35,0.45)" }}>
          Gemini AI will generate your itinerary, budget breakdown and hotel suggestions.
        </p>
      </div>
    </div>
  );
}

/** Route info banner */
function RouteBanner({ route }: { route: RouteInfo }) {
  return (
    <div className="rounded-3xl p-4 flex flex-wrap items-center gap-4" style={tileSty(true)}>
      <div className="flex items-center gap-2 text-sm font-bold" style={{ color: P }}>
        <MapPin className="w-4 h-4" style={{ color: T }} />
        {route.source}
        <ChevronRight className="w-4 h-4" style={{ color: T }} />
        <LocationPin className="w-4 h-4" color={A} />
        {route.destination}
      </div>
      <div className="flex flex-wrap gap-3 text-xs" style={{ color: T }}>
        {route.distance_km && <span>📏 {route.distance_km} km</span>}
        {route.travel_time_hours && <span>⏱️ {route.travel_time_hours}h journey</span>}
        <span>🚀 {route.transport_mode}</span>
      </div>
      {route.recommended_stops.length > 0 && (
        <div className="w-full text-xs" style={{ color:"rgba(207,172,127,0.75)" }}>
          🛑 Recommended stops: {route.recommended_stops.join(" · ")}
        </div>
      )}
    </div>
  );
}

/** Budget tab */
function BudgetTab({ budget }: { budget: BudgetBreakdown }) {
  const max = Math.max(...budget.categories.map(c => c.estimated), 1);
  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto space-y-5">
      {/* Summary tile */}
      <div className="rounded-3xl p-5" style={tileSty(budget.is_over_budget)}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-bold text-lg" style={{ color: P }}>Budget Overview</h2>
          {budget.is_over_budget
            ? <span className="flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full" style={{ background:"rgba(240,223,193,0.15)", color: P }}><AlertTriangle className="w-3.5 h-3.5" /> Over budget</span>
            : <span className="flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full" style={{ background:"rgba(240,223,193,0.15)", color: P }}><CheckCircle2 className="w-3.5 h-3.5" /> Within budget</span>}
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          {[
            { label:"Total Budget",   val: budget.total_budget,   col: T },
            { label:"Estimated Cost", val: budget.total_estimated, col: budget.is_over_budget ? "#F97316" : "#86EFAC" },
            { label:"Remaining",      val: Math.abs(budget.remaining), col: budget.remaining >= 0 ? "#86EFAC" : "#F97316" },
          ].map(({ label, val, col }) => (
            <div key={label}>
              <div className="font-display font-bold text-xl" style={{ color: col }}>
                {budget.currency} {val.toFixed(0)}
              </div>
              <div className="text-[11px]" style={{ color:"rgba(207,172,127,0.75)" }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Category bars */}
      <div className="rounded-3xl p-5 space-y-4" style={cardSty}>
        <h3 className="font-display font-bold text-sm" style={{ color: F }}>Category Breakdown</h3>
        {budget.categories.map((cat, i) => (
          <div key={cat.label} className="space-y-1">
            <div className="flex justify-between text-xs font-semibold" style={{ color: F }}>
              <span>{cat.label}</span>
              <span>{budget.currency} {cat.estimated.toFixed(0)}
                <span className="font-normal ml-1" style={{ color: T }}>{cat.note}</span>
              </span>
            </div>
            <div className="h-3 rounded-full overflow-hidden" style={{ background:"rgba(207,172,127,0.25)" }}>
              <div className="h-full rounded-full transition-all duration-700"
                style={{
                  width:`${Math.min(100, (cat.estimated / max) * 100)}%`,
                  background: i % 2 === 0 ? F : A,
                  transitionDelay:`${i * 80}ms`,
                }} />
            </div>
          </div>
        ))}
        <p className="text-[11px] italic pt-2" style={{ color: T }}>{budget.disclaimer}</p>
      </div>

      {/* Cheaper alternatives */}
      {budget.cheaper_alternatives.length > 0 && (
        <div className="rounded-3xl p-5 space-y-3" style={tileSty(false)}>
          <h3 className="font-display font-bold text-sm flex items-center gap-2" style={{ color: P }}>
            <Sparkles className="w-4 h-4" /> Ways to save money
          </h3>
          <ul className="space-y-2">
            {budget.cheaper_alternatives.map((alt, i) => (
              <li key={i} className="flex items-start gap-2 text-xs" style={{ color:"rgba(240,223,193,0.85)" }}>
                <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: P }} />
                {alt}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Hotels tab */
function HotelsTab({ hotels }: { hotels: HotelSuggestionsResponse }) {
  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto space-y-5">
      <div>
        <h2 className="font-display font-bold text-xl" style={{ color: F }}>Hotel Suggestions</h2>
        <p className="text-xs mt-1" style={{ color: T }}>
          {hotels.check_in} → {hotels.check_out} · {hotels.travelers} traveler{hotels.travelers > 1 ? "s" : ""}
        </p>
      </div>

      <div className="space-y-4">
        {hotels.suggestions.map((hotel, i) => (
          <div key={hotel.name} className="rounded-3xl p-5 space-y-3 hover:-translate-y-0.5 transition-transform duration-150"
            style={i % 2 === 0 ? cardSty : tileSty(true)}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-base" style={{ color: i % 2 === 0 ? F : P }}>{hotel.name}</h3>
                <p className="text-xs flex items-center gap-1 mt-0.5" style={{ color: i % 2 === 0 ? T : "rgba(207,172,127,0.75)" }}>
                  <MapPin className="w-3 h-3" /> {hotel.area}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="font-bold text-base" style={{ color: i % 2 === 0 ? A : P }}>
                  {hotel.currency} {hotel.price_per_night.toFixed(0)}<span className="text-xs font-normal">/night</span>
                </div>
                <div className="text-xs" style={{ color: i % 2 === 0 ? T : "rgba(207,172,127,0.65)" }}>
                  Total: {hotel.currency} {hotel.total_price.toFixed(0)}
                </div>
                {hotel.rating && (
                  <div className="flex items-center gap-0.5 justify-end mt-1">
                    <Star className="w-3 h-3" style={{ color: A }} />
                    <span className="text-xs font-bold" style={{ color: i % 2 === 0 ? A : P }}>{hotel.rating.toFixed(1)}</span>
                  </div>
                )}
              </div>
            </div>
            <p className="text-xs" style={{ color: i % 2 === 0 ? "rgba(31,49,35,0.70)" : "rgba(207,172,127,0.80)" }}>
              {hotel.description}
            </p>
            {hotel.amenities.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {hotel.amenities.map(a => (
                  <span key={a} className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                    style={{
                      background: i % 2 === 0 ? "rgba(207,172,127,0.20)" : "rgba(240,223,193,0.12)",
                      border:`1px solid ${i % 2 === 0 ? "rgba(207,172,127,0.40)" : "rgba(240,223,193,0.20)"}`,
                      color: i % 2 === 0 ? F : T,
                    }}>
                    {a}
                  </span>
                ))}
              </div>
            )}
            <p className="text-[10px] italic" style={{ color: i % 2 === 0 ? "rgba(31,49,35,0.45)" : "rgba(207,172,127,0.55)" }}>
              ⚠ {hotel.booking_note}
            </p>
          </div>
        ))}
      </div>
      <p className="text-[11px] italic text-center" style={{ color: T }}>{hotels.disclaimer}</p>
    </div>
  );
}

/** Discover / photo upload tab */
function DiscoverTab({ activeTrip, onUpload, loading, lastUpload }: {
  activeTrip: Trip | null;
  onUpload: (file: File, note: string) => Promise<void>;
  loading: boolean;
  lastUpload: UploadResponse | null;
}) {
  const [note, setNote] = useState("");

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await onUpload(file, note);
    e.target.value = "";
  };

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto space-y-5">
      <div>
        <h2 className="font-display font-bold text-xl" style={{ color: F }}>Photo-Based Discovery</h2>
        <p className="text-sm mt-1" style={{ color: T }}>
          Upload a photo of a destination or attraction. Gemini Vision will identify it and suggest matching places you can add to your itinerary.
        </p>
      </div>

      <div className="rounded-3xl p-5 space-y-4" style={cardSty}>
        {!activeTrip && (
          <div className="text-center py-4 text-sm" style={{ color: T }}>
            Generate a journey plan first to enable photo discovery.
          </div>
        )}
        {activeTrip && (
          <>
            <div className="space-y-1.5">
              <label className="label">Context note (optional)</label>
              <input type="text" value={note} onChange={e => setNote(e.target.value)}
                placeholder="e.g. 'saw this on Instagram' or 'want to visit this temple'"
                className="input" />
            </div>

            <label className="flex flex-col items-center justify-center gap-3 py-8 rounded-2xl border-2 border-dashed cursor-pointer transition"
              style={{
                borderColor:"rgba(190,108,17,0.45)",
                background:"rgba(190,108,17,0.05)",
              }}>
              <Camera className="w-8 h-8" style={{ color: A }} />
              <div className="text-center">
                <div className="text-sm font-bold" style={{ color: F }}>
                  {loading ? "Analysing with Gemini Vision…" : "Upload destination photo"}
                </div>
                <div className="text-xs mt-1" style={{ color: T }}>
                  PNG, JPEG, WebP or PDF (max 8 MB)
                </div>
              </div>
              <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf"
                disabled={loading} onChange={onFile} className="hidden" />
            </label>

            {loading && (
              <div className="flex items-center justify-center gap-2 text-sm" style={{ color: A }}>
                <RefreshCw className="w-4 h-4 animate-spin" /> Analysing your photo…
              </div>
            )}
          </>
        )}
      </div>

      {/* Vision result */}
      {lastUpload && (
        <div className="rounded-3xl p-5 space-y-4" style={tileSty(true)}>
          <div className="flex items-start gap-3">
            <CategoryIcon cat={lastUpload.vision.suggested_activity.category} />
            <div>
              <h3 className="font-display font-bold text-base" style={{ color: P }}>
                {lastUpload.vision.place_name || lastUpload.vision.suggested_activity.title}
              </h3>
              <p className="text-xs mt-0.5" style={{ color: T }}>
                {lastUpload.vision.city}{lastUpload.vision.country ? `, ${lastUpload.vision.country}` : ""}
                {" · "}Confidence: {Math.round(lastUpload.vision.confidence * 100)}%
              </p>
            </div>
          </div>

          {lastUpload.vision.vibe && (
            <p className="text-xs italic" style={{ color:"rgba(207,172,127,0.80)" }}>"{lastUpload.vision.vibe}"</p>
          )}

          <div className="rounded-2xl p-3 space-y-1" style={{ background:"rgba(240,223,193,0.08)", border:"1px solid rgba(207,172,127,0.20)" }}>
            <div className="text-xs font-bold" style={{ color: T }}>Suggested Activity</div>
            <div className="text-sm font-bold" style={{ color: P }}>{lastUpload.vision.suggested_activity.title}</div>
            <p className="text-xs" style={{ color:"rgba(207,172,127,0.75)" }}>{lastUpload.vision.suggested_activity.description}</p>
            <div className="flex gap-3 text-xs mt-2" style={{ color: T }}>
              <span>⏱️ {lastUpload.vision.suggested_activity.duration_minutes}min</span>
              <span>💰 ~{lastUpload.vision.suggested_activity.approx_cost} {activeTrip?.currency}</span>
              <span>{lastUpload.vision.suggested_activity.indoor ? "🏠 Indoor" : "🌿 Outdoor"}</span>
            </div>
          </div>

          <p className="text-xs" style={{ color:"rgba(207,172,127,0.65)" }}>
            {lastUpload.vision.reasoning}
          </p>

          <div className="flex items-center gap-2 text-xs font-bold" style={{ color:"rgba(190,108,17,0.80)" }}>
            <CheckCircle2 className="w-4 h-4" style={{ color: A }} />
            Added to your itinerary automatically
          </div>

          {lastUpload.changes.map(c => (
            <div key={c.activity_id} className="rounded-xl px-3 py-2 text-xs"
              style={{ background:"rgba(240,223,193,0.08)", color: T }}>
              <span className="font-bold" style={{ color: A }}>Added:</span> {c.after?.place} on Day {c.after?.day}
            </div>
          ))}
        </div>
      )}

      {/* How it works */}
      <div className="rounded-3xl p-5 space-y-3" style={cardSty}>
        <h3 className="font-display font-bold text-sm" style={{ color: F }}>How Photo Discovery works</h3>
        {[
          { emoji:"📸", text:"Upload any travel photo, screenshot or PDF" },
          { emoji:"🔍", text:"Gemini Vision identifies the place, vibe and details" },
          { emoji:"🗺️", text:"Coordinates are looked up via OpenStreetMap" },
          { emoji:"✅", text:"The activity is added to the best available time slot" },
        ].map(({ emoji, text }) => (
          <div key={text} className="flex items-center gap-3 text-xs" style={{ color:"rgba(31,49,35,0.70)" }}>
            <span className="text-lg">{emoji}</span> {text}
          </div>
        ))}
      </div>
    </div>
  );
}

/** AI chat modify panel */
function AIChatModify({ onModify, loading }: {
  onModify: (msg: string) => Promise<void>; loading: boolean;
}) {
  const [msg, setMsg] = useState("");
  const examples = [
    "Replace Day 2 lunch with a vegetarian restaurant",
    "Add a morning yoga session on Day 1",
    "Move the museum visit to morning",
    "Suggest a cheaper alternative for the hotel",
  ];
  return (
    <div className="rounded-3xl p-4 space-y-3" style={cardSty}>
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4" style={{ color: A }} />
        <span className="font-display font-bold text-sm" style={{ color: F }}>Modify Itinerary with AI</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {examples.map(e => (
          <button key={e} type="button" onClick={() => setMsg(e)}
            className="text-[11px] px-2.5 py-1 rounded-full font-semibold transition"
            style={{ background:"rgba(190,108,17,0.10)", border:"1px solid rgba(190,108,17,0.30)", color: A }}>
            {e}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input value={msg} onChange={e => setMsg(e.target.value)}
          placeholder='e.g. "Add a beach walk on Day 2 morning"'
          className="input text-xs flex-1 py-2" />
        <button type="button" disabled={loading || !msg.trim()}
          onClick={() => { if (msg.trim()) { void onModify(msg.trim()); setMsg(""); } }}
          className="btn-primary text-xs px-4 py-2 whitespace-nowrap"
          style={{ display:"flex", alignItems:"center", gap:"0.375rem" }}>
          {loading ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
          Replan
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Main PlannerPage
// ═══════════════════════════════════════════════════════════════════════════

export function PlannerPage() {
  const [searchParams] = useSearchParams();
  const autoMsg = useRef(searchParams.get("dest") ? `Plan a trip to ${searchParams.get("dest")}` : "");

  const [activeTab, setActiveTab]   = useState<PlannerTab>("setup");
  const [result, setResult]         = useState<JourneyPlanResponse | null>(null);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | "all">("all");

  const [loadingPlan,    setLoadingPlan]    = useState(false);
  const [loadingReplan,  setLoadingReplan]  = useState(false);
  const [loadingUpload,  setLoadingUpload]  = useState(false);
  const [errorMsg,       setErrorMsg]       = useState<string | null>(null);
  const [retryFn,        setRetryFn]        = useState<(() => void) | null>(null);

  const [weatherDays,    setWeatherDays]    = useState<WeatherDay[]>([]);
  const [issues,         setIssues]         = useState<Issue[]>([]);
  const [lastUpload,     setLastUpload]     = useState<UploadResponse | null>(null);
  const [proposal,       setProposal]       = useState<Proposal | null>(null);
  const [history,        setHistory]        = useState<ChangeHistoryItem[]>([]);
  const [focusedId,      setFocusedId]      = useState<string | null>(null);
  const [justApproved,   setJustApproved]   = useState(false);

  // Pre-fill destination from search params
  useEffect(() => {
    if (autoMsg.current) setActiveTab("setup");
  }, []);

  // Fetch weather when active trip changes
  useEffect(() => {
    if (!activeTrip) { setWeatherDays([]); return; }
    const geo = activeTrip.days.flatMap(d => d.items).find(a => a.lat != null && a.lon != null);
    if (geo?.lat != null && geo?.lon != null) {
      getWeather(geo.lat, geo.lon, activeTrip.start_date, activeTrip.num_days)
        .then(w => setWeatherDays(w.days)).catch(() => setWeatherDays([]));
    }
  }, [activeTrip]);

  // ── Journey generation ─────────────────────────────────────────────────
  const handleJourneyPlan = async (req: JourneyPlanRequest) => {
    setLoadingPlan(true); setErrorMsg(null); setRetryFn(null); setProposal(null); setLastUpload(null);
    try {
      const res = await planJourney(req);
      setResult(res);
      setActiveTrip(res.trip);
      setIssues(res.issues);
      setSelectedDay("all");
      setActiveTab("itinerary");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate journey.");
      setRetryFn(() => () => void handleJourneyPlan(req));
    } finally { setLoadingPlan(false); }
  };

  // ── Upload / photo discovery ───────────────────────────────────────────
  const handleUpload = async (file: File, note: string) => {
    if (!activeTrip) return;
    setLoadingUpload(true); setErrorMsg(null);
    try {
      const res = await uploadMedia(file, activeTrip.trip_id, note);
      setLastUpload(res); setActiveTrip(res.trip);
      setIssues(res.issues);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally { setLoadingUpload(false); }
  };

  // ── AI modifications (replan with free text) ───────────────────────────
  const handleModify = async (message: string) => {
    if (!activeTrip) return;
    setLoadingReplan(true); setErrorMsg(null);
    try {
      const prop = await createReplanProposal({
        trip_id: activeTrip.trip_id, event: null, message,
      });
      setProposal(prop);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Modification failed.");
    } finally { setLoadingReplan(false); }
  };

  // ── Disruption replan ──────────────────────────────────────────────────
  const handleReplan = async (event?: DisruptionEvent, message?: string) => {
    if (!activeTrip) return;
    setLoadingReplan(true); setErrorMsg(null);
    try {
      const prop = await createReplanProposal({
        trip_id: activeTrip.trip_id,
        event: event ?? null,
        message: message ?? null,
      });
      setProposal(prop);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Replanning failed.");
      setRetryFn(() => () => void handleReplan(event, message));
    } finally { setLoadingReplan(false); }
  };

  const handleApprove = async () => {
    if (!proposal) return;
    try {
      const updated = await approveProposal(proposal.proposal_id);
      setActiveTrip(updated);
      if (result) setResult({ ...result, trip: updated });
      setIssues(proposal.validation.issues);
      setHistory(prev => [{ version: updated.version, eventType: proposal.event.type, summary: proposal.explanation, status: "approved" }, ...prev]);
      setProposal(null); setJustApproved(true); setTimeout(() => setJustApproved(false), 1200);
    } catch (err) { setErrorMsg(err instanceof Error ? err.message : "Approval failed."); }
  };

  const handleReject = async () => {
    if (!proposal) return;
    try {
      await rejectProposal(proposal.proposal_id);
      setHistory(prev => [{ version: activeTrip?.version ?? 1, eventType: proposal.event.type, summary: proposal.explanation, status: "rejected" }, ...prev]);
      setProposal(null);
    } catch (err) { setErrorMsg(err instanceof Error ? err.message : "Rejection failed."); }
  };

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="p-3 sm:p-4" style={{ color: F, minHeight:"100%" }}>

      {/* Error banner */}
      {errorMsg && (
        <div className="mb-3 flex items-center justify-between gap-3 text-xs rounded-2xl px-4 py-3"
          style={{ background:"rgba(190,108,17,0.12)", border:`2px solid rgba(190,108,17,0.35)`, color: A }}>
          <span>⚠ {errorMsg}</span>
          <div className="flex items-center gap-2 shrink-0">
            {retryFn && (
              <button onClick={retryFn} className="btn-primary text-xs py-1 px-3"
                style={{ display:"flex", alignItems:"center", gap:"0.375rem" }}>
                <RefreshCw className="w-3 h-3" /> Retry
              </button>
            )}
            <button onClick={() => setErrorMsg(null)} className="underline text-xs" style={{ color: A }}>Dismiss</button>
          </div>
        </div>
      )}

      {/* Loading overlay */}
      {loadingPlan && (
        <div className="mb-3 rounded-2xl px-4 py-3 text-xs flex items-center gap-3"
          style={{ background: F, color: T, border:"1.5px solid rgba(207,172,127,0.20)" }}>
          <RefreshCw className="w-4 h-4 animate-spin shrink-0" style={{ color: A }} />
          <span>Gemini is building your complete journey plan — itinerary, budget and hotel suggestions…</span>
        </div>
      )}

      {/* Tab bar */}
      <div className="mb-4">
        <TabBar active={activeTab} onChange={setActiveTab} hasResult={!!result} />
      </div>

      {/* Route banner (always visible when result exists) */}
      {result && activeTab !== "setup" && (
        <div className="mb-4">
          <RouteBanner route={result.route} />
        </div>
      )}

      {/* ── Tab content ── */}
      {activeTab === "setup" && (
        <SetupForm onSubmit={handleJourneyPlan} loading={loadingPlan} />
      )}

      {activeTab === "itinerary" && activeTrip && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 space-y-4">
            <TimelinePanel
              trip={activeTrip} loading={loadingPlan}
              selectedDay={selectedDay} onSelectDay={setSelectedDay}
              weatherDays={weatherDays} issues={issues}
              focusedActivityId={focusedId} onSelectActivity={id => setFocusedId(id)}
              justApproved={justApproved}
            />
            <AIChatModify
              onModify={handleModify}
              loading={loadingReplan}
            />
            <DisruptionPanel
              trip={activeTrip} loading={loadingReplan}
              proposal={proposal} history={history}
              onTriggerReplan={handleReplan}
              onApprove={handleApprove} onReject={handleReject}
            />
          </div>
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-4 h-[460px] lg:h-[calc(100vh-180px)]">
              <TripMap
                trip={activeTrip} selectedDay={selectedDay}
                proposal={proposal} focusedActivityId={focusedId}
                onSelectActivity={id => setFocusedId(id)}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === "map" && (
        <div className="h-[70vh] min-h-[400px]">
          <TripMap
            trip={activeTrip} selectedDay={selectedDay}
            proposal={proposal} focusedActivityId={focusedId}
            onSelectActivity={id => setFocusedId(id)}
          />
        </div>
      )}

      {activeTab === "budget" && result && (
        <BudgetTab budget={result.budget} />
      )}

      {activeTab === "hotels" && result && (
        <HotelsTab hotels={result.hotels} />
      )}

      {activeTab === "discover" && (
        <DiscoverTab
          activeTrip={activeTrip}
          onUpload={handleUpload}
          loading={loadingUpload}
          lastUpload={lastUpload}
        />
      )}
    </div>
  );
}
