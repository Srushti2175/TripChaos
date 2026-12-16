import { AlertTriangle, Anchor, Calendar, CloudRain, Sun, Users } from "lucide-react";
import type { Issue, Trip, WeatherDay } from "../types";
import { CategoryIcon } from "./Doodles";

const F = "#1F3123";
const A = "#BE6C11";
const T = "#CFAC7F";
const P = "#F0DFC1";

const SLOT_COLORS: Record<string, string> = {
  morning:   A,
  afternoon: F,
  evening:   T,
};

interface Props {
  trip: Trip | null;
  loading: boolean;
  selectedDay: number | "all";
  onSelectDay: (d: number | "all") => void;
  weatherDays: WeatherDay[];
  issues: Issue[];
  focusedActivityId: string | null;
  onSelectActivity: (id: string) => void;
  justApproved: boolean;
}

export function TimelinePanel(p: Props) {

  if (p.loading && !p.trip) {
    return (
      <div className="rounded-3xl p-5 space-y-4 animate-pulse"
        style={{ background: P, border:`1.5px solid rgba(207,172,127,0.55)` }}>
        <div className="h-5 rounded-full" style={{ background:"rgba(207,172,127,0.40)", width:"33%" }} />
        <div className="h-4 rounded-full" style={{ background:"rgba(207,172,127,0.25)", width:"25%" }} />
        {[1,2,3].map(i => <div key={i} className="h-16 rounded-3xl" style={{ background:"rgba(207,172,127,0.20)" }} />)}
      </div>
    );
  }

  if (!p.trip) {
    return (
      <div className="rounded-3xl p-10 text-center space-y-3"
        style={{ background: P, border:`1.5px solid rgba(207,172,127,0.55)` }}>
        <div className="text-5xl">🗺️</div>
        <h2 className="font-display font-bold text-xl" style={{ color: F }}>No trip selected</h2>
        <p className="text-sm max-w-xs mx-auto" style={{ color:"rgba(31,49,35,0.55)" }}>Use the chat panel to generate an AI-powered itinerary.</p>
      </div>
    );
  }

  const trip = p.trip;
  const totalCost = trip.days.reduce((s, d) => s + d.items.reduce((x, a) => x + a.cost, 0), 0);
  const pct  = Math.min(100, Math.round((totalCost / trip.budget_total) * 100));
  const over = totalCost > trip.budget_total;
  const days = p.selectedDay === "all" ? trip.days : trip.days.filter(d => d.day === p.selectedDay);

  return (
    <div className={`space-y-3 transition-all duration-500 ${p.justApproved ? "ring-4 ring-offset-2" : ""}`}
      style={p.justApproved ? { outline:`4px solid ${A}`, borderRadius:"1.5rem", outlineOffset:"4px" } : {}}>

      {/* ── Header card ── */}
      <div className="rounded-3xl p-4 space-y-3"
        style={{ background: P, border:`1.5px solid rgba(207,172,127,0.55)` }}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-xl flex items-center gap-2" style={{ color: F }}>
              📍 {trip.destination}
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border opacity-60"
                style={{ borderColor:`rgba(31,49,35,0.30)`, color: F }}>v{trip.version}</span>
            </h2>
            <div className="flex flex-wrap gap-3 text-xs mt-1" style={{ color:`rgba(31,49,35,0.60)` }}>
              <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" style={{ color: A }} />{trip.start_date} · {trip.num_days}d</span>
              <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" style={{ color: A }} />{trip.travelers} traveler{trip.travelers > 1 ? "s" : ""}</span>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="font-bold text-sm" style={{ color: over ? A : F }}>{totalCost.toFixed(0)} / {trip.budget_total} {trip.currency}</div>
            <div className="text-[11px]" style={{ color:`rgba(31,49,35,0.45)` }}>{pct}% used</div>
          </div>
        </div>

        {/* Budget bar */}
        <div className="h-2 rounded-full overflow-hidden" style={{ background:"rgba(207,172,127,0.35)" }}>
          <div className="h-full rounded-full transition-all duration-500"
            style={{ width:`${pct}%`, background: over ? A : pct > 90 ? T : F }} />
        </div>

        {/* Day pills */}
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => p.onSelectDay("all")}
            className="px-3 py-1 rounded-full text-xs font-bold border-2 transition"
            style={p.selectedDay === "all"
              ? { background: F, color: P, borderColor: F }
              : { background:"rgba(207,172,127,0.20)", color: F, borderColor:"rgba(207,172,127,0.50)" }}>
            All
          </button>
          {trip.days.map((d, idx) => {
            const w = p.weatherDays[idx];
            return (
              <button key={d.day} onClick={() => p.onSelectDay(d.day)}
                className="flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border-2 transition"
                style={p.selectedDay === d.day
                  ? { background: A, color: P, borderColor: A }
                  : { background:"rgba(207,172,127,0.20)", color: F, borderColor:"rgba(207,172,127,0.50)" }}>
                Day {d.day}
                {w && (w.is_rainy ? <CloudRain className="w-3 h-3" /> : <Sun className="w-3 h-3" />)}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Days ── */}
      <div className="space-y-5">
        {days.map(d => {
          const dw = p.weatherDays[d.day - 1];
          return (
            <div key={d.day}>
              <div className="flex items-center justify-between px-1 mb-2">
                <span style={{ fontSize:"0.625rem", fontWeight:800, textTransform:"uppercase", letterSpacing:"0.1em", color:`rgba(31,49,35,0.50)` }}>
                  Day {d.day} · {d.date}
                </span>
                {dw && (
                  <span className="text-[11px] flex items-center gap-1" style={{ color:`rgba(31,49,35,0.55)` }}>
                    {dw.is_rainy ? <CloudRain className="w-3.5 h-3.5" style={{ color: A }} /> : <Sun className="w-3.5 h-3.5" style={{ color: A }} />}
                    {dw.summary.split(",")[0]}
                  </span>
                )}
              </div>

              <div className="relative pl-5 space-y-2.5">
                {/* Vertical timeline line */}
                <div className="absolute left-2 top-2 bottom-2 w-0.5 rounded-full" style={{ background:`rgba(207,172,127,0.45)` }} />

                {d.items.map(act => {
                  const actIssues = p.issues.filter(i => i.activity_id === act.id);
                  const focused   = p.focusedActivityId === act.id;
                  const slotColor = SLOT_COLORS[act.slot] ?? F;
                  return (
                    <div key={act.id}
                      onClick={() => p.onSelectActivity(act.id)}
                      role="button" tabIndex={0}
                      onKeyDown={e => { if (e.key === "Enter" || e.key === " ") p.onSelectActivity(act.id); }}
                      className="relative rounded-3xl p-3.5 cursor-pointer transition-all duration-150 hover:-translate-y-px focus:outline-none"
                      style={{
                        background: focused ? "#1F3123" : P,
                        border: `1.5px solid ${focused ? A : "rgba(207,172,127,0.55)"}`,
                        boxShadow: focused ? `0 4px 16px rgba(31,49,35,0.18)` : "0 1px 4px rgba(31,49,35,0.07)",
                      }}>

                      {/* Timeline dot */}
                      <div className="absolute -left-3.5 top-5 w-2.5 h-2.5 rounded-full border-2"
                        style={{ background: focused ? A : T, borderColor: P }} />

                      <div className="flex items-start gap-3">
                        <CategoryIcon cat={act.category} />

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                            <span className="text-[11px] font-bold tabular-nums" style={{ color: focused ? T : `rgba(31,49,35,0.55)` }}>
                              {act.start_time}–{act.end_time}
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold"
                              style={{ background:`${slotColor}22`, border:`1px solid ${slotColor}44`, color: slotColor }}>
                              {act.slot}
                            </span>
                          </div>
                          <div className="font-display font-bold text-sm truncate" style={{ color: focused ? P : F }}>
                            {act.place}
                          </div>
                          {act.description && (
                            <p className="text-xs mt-0.5 line-clamp-2" style={{ color: focused ? T : `rgba(31,49,35,0.55)` }}>
                              {act.description}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                              style={{ background:`rgba(207,172,127,0.20)`, border:`1px solid rgba(207,172,127,0.40)`, color: focused ? T : `rgba(31,49,35,0.60)` }}>
                              {act.indoor ? "🏠 Indoor" : "🌿 Outdoor"}
                            </span>
                            {act.fixed && (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                                style={{ background:`rgba(190,108,17,0.15)`, border:`1px solid rgba(190,108,17,0.35)`, color: A }}>
                                <Anchor className="w-2.5 h-2.5" /> Fixed
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          {act.cost > 0
                            ? <span className="font-bold text-sm" style={{ color: focused ? P : F }}>
                                {act.cost}
                                <span className="text-xs font-normal ml-0.5" style={{ color: focused ? T : `rgba(31,49,35,0.50)` }}>{trip.currency}</span>
                              </span>
                            : <span className="text-xs font-bold" style={{ color: A }}>Free</span>}
                        </div>
                      </div>

                      {actIssues.map((iss, i) => (
                        <div key={i} className="mt-2 flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-xl"
                          style={{
                            background: iss.severity === "error" ? "rgba(190,108,17,0.12)" : "rgba(207,172,127,0.20)",
                            border: `1px solid ${iss.severity === "error" ? "rgba(190,108,17,0.35)" : "rgba(207,172,127,0.40)"}`,
                            color: iss.severity === "error" ? A : F,
                          }}>
                          <AlertTriangle className="w-3 h-3 shrink-0" /> {iss.message}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
