import {
  AlertTriangle,
  Anchor,
  Bed,
  Calendar,
  CloudRain,
  Compass,
  Landmark,
  Plane,
  ShoppingBag,
  Sun,
  Train,
  Users,
  Utensils,
  Bus,
} from "lucide-react";
import type { ActivityCategory, Issue, Trip, WeatherDay } from "../types";

function CategoryIcon({ category }: { category: ActivityCategory }) {
  const cls = "w-4 h-4 text-sky-400 shrink-0";
  switch (category) {
    case "food":
      return <Utensils className={cls} />;
    case "sightseeing":
      return <Landmark className={cls} />;
    case "flight":
      return <Plane className={cls} />;
    case "train":
      return <Train className={cls} />;
    case "transport":
      return <Bus className={cls} />;
    case "shopping":
      return <ShoppingBag className={cls} />;
    case "rest":
      return <Bed className={cls} />;
    default:
      return <Compass className={cls} />;
  }
}

interface TimelinePanelProps {
  trip: Trip | null;
  loading: boolean;
  selectedDay: number | "all";
  onSelectDay: (day: number | "all") => void;
  weatherDays: WeatherDay[];
  issues: Issue[];
  focusedActivityId: string | null;
  onSelectActivity: (id: string) => void;
  justApproved: boolean;
}

export function TimelinePanel({
  trip,
  loading,
  selectedDay,
  onSelectDay,
  weatherDays,
  issues,
  focusedActivityId,
  onSelectActivity,
  justApproved,
}: TimelinePanelProps) {
  if (loading && !trip) {
    return (
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4 animate-pulse">
        <div className="h-6 bg-slate-800 rounded w-1/2" />
        <div className="h-4 bg-slate-800 rounded w-1/3" />
        <div className="space-y-3 pt-4">
          <div className="h-20 bg-slate-800 rounded-xl" />
          <div className="h-20 bg-slate-800 rounded-xl" />
          <div className="h-20 bg-slate-800 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center space-y-2">
        <Compass className="w-10 h-10 text-sky-400 mx-auto" />
        <h2 className="text-base font-semibold">No Trip Selected</h2>
        <p className="text-xs text-slate-400 max-w-sm mx-auto">
          Use the chat panel or an example chip to generate a weather-aware,
          geocoded itinerary for any city.
        </p>
      </div>
    );
  }

  const totalCost = trip.days.reduce(
    (sum, d) => sum + d.items.reduce((s, i) => s + i.cost, 0),
    0
  );
  const budgetPct = Math.min(100, Math.round((totalCost / trip.budget_total) * 100));
  const overBudget = totalCost > trip.budget_total;
  const visibleDays =
    selectedDay === "all" ? trip.days : trip.days.filter((d) => d.day === selectedDay);

  return (
    <div
      className={`space-y-4 transition-all duration-500 ${
        justApproved ? "ring-2 ring-emerald-400 rounded-2xl p-1" : ""
      }`}
    >
      {/* Header + Budget Tracker */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              {trip.destination}
              <span className="text-xs font-normal px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                v{trip.version}
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-sky-400" />
                {trip.start_date} · {trip.num_days} days
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                {trip.travelers} traveler{trip.travelers > 1 ? "s" : ""}
              </span>
            </div>
          </div>
          <div className="text-right text-xs">
            <div className={`font-semibold ${overBudget ? "text-rose-400" : "text-emerald-400"}`}>
              {totalCost.toFixed(0)} / {trip.budget_total} {trip.currency}
            </div>
            <div className="text-[11px] text-slate-400">{budgetPct}% of budget</div>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              overBudget ? "bg-rose-500" : budgetPct > 90 ? "bg-amber-400" : "bg-emerald-400"
            }`}
            style={{ width: `${budgetPct}%` }}
          />
        </div>

        {/* Day Tabs + Live Weather Strip */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onSelectDay("all")}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border focus:outline-none focus:ring-2 focus:ring-sky-400 ${
              selectedDay === "all"
                ? "bg-sky-500/15 border-sky-400 text-white"
                : "bg-slate-950 border-slate-800 text-slate-300"
            }`}
          >
            All Days
          </button>
          {trip.days.map((d, idx) => {
            const w = weatherDays[idx];
            return (
              <button
                key={d.day}
                type="button"
                onClick={() => onSelectDay(d.day)}
                className={`px-3 py-1.5 rounded-xl text-left border focus:outline-none focus:ring-2 focus:ring-sky-400 ${
                  selectedDay === d.day
                    ? "bg-sky-500/15 border-sky-400 text-white"
                    : "bg-slate-950 border-slate-800 text-slate-300"
                }`}
              >
                <div className="text-xs font-semibold">Day {d.day}</div>
                {w && (
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    {w.is_rainy ? (
                      <CloudRain className="w-3 h-3 text-sky-400" />
                    ) : (
                      <Sun className="w-3 h-3 text-amber-400" />
                    )}
                    {Math.round(w.temp_min_c)}–{Math.round(w.temp_max_c)}°C
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Day Activity Cards */}
      <div className="space-y-4">
        {visibleDays.map((d) => {
          const dayWeather = weatherDays[d.day - 1];
          return (
            <div key={d.day} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 px-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 shrink-0 whitespace-nowrap">
                  Day {d.day} · {d.date}
                </h3>
                {dayWeather && (
                  <span className="text-[11px] text-slate-400">
                    {dayWeather.summary}
                  </span>
                )}
              </div>

              {d.items.map((act) => {
                const actIssues = issues.filter((i) => i.activity_id === act.id);
                const isFocused = focusedActivityId === act.id;
                return (
                  <div
                    key={act.id}
                    onClick={() => onSelectActivity(act.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") onSelectActivity(act.id);
                    }}
                    className={`rounded-xl border p-3.5 cursor-pointer transition focus:outline-none focus:ring-2 focus:ring-sky-400 ${
                      isFocused
                        ? "bg-sky-500/10 border-sky-400"
                        : "bg-slate-900 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="mt-0.5">
                          <CategoryIcon category={act.category} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono text-sky-400">
                            {act.start_time} – {act.end_time} · {act.slot}
                          </div>
                          <div className="text-sm font-semibold text-slate-100 truncate">
                            {act.place}
                          </div>
                          {act.description && (
                            <p className="text-xs text-slate-400 mt-0.5">
                              {act.description}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded ${
                                act.indoor
                                  ? "bg-indigo-500/20 text-indigo-300"
                                  : "bg-teal-500/20 text-teal-300"
                              }`}
                            >
                              {act.indoor ? "Indoor" : "Outdoor"}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                              {act.source}
                            </span>
                            {act.fixed && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 inline-flex items-center gap-0.5">
                                <Anchor className="w-2.5 h-2.5" /> Fixed
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="text-xs font-semibold text-emerald-400 shrink-0">
                        {act.cost} {trip.currency}
                      </div>
                    </div>

                    {actIssues.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {actIssues.map((iss, idx) => (
                          <div
                            key={idx}
                            className={`text-[11px] px-2 py-1 rounded flex items-center gap-1.5 ${
                              iss.severity === "error"
                                ? "bg-rose-950/70 text-rose-300"
                                : "bg-amber-950/60 text-amber-300"
                            }`}
                          >
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>{iss.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
