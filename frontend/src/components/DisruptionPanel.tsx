import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudRain,
  DollarSign,
  History,
  Lock,
  Plane,
  RefreshCw,
  X,
} from "lucide-react";
import type {
  DisruptionEvent,
  DisruptionType,
  Proposal,
  Trip,
} from "../types";

export interface ChangeHistoryItem {
  version: number;
  eventType: string;
  summary: string;
  status: "approved" | "rejected";
}

interface DisruptionPanelProps {
  trip: Trip;
  loading: boolean;
  proposal: Proposal | null;
  history: ChangeHistoryItem[];
  onTriggerReplan: (event?: DisruptionEvent, message?: string) => Promise<void>;
  onApprove: () => Promise<void>;
  onReject: () => Promise<void>;
}

const PROGRESS_STAGES = [
  "Classifying",
  "Finding affected",
  "Checking weather",
  "Finding alternatives",
  "Validating",
];

export function DisruptionPanel({
  trip,
  loading,
  proposal,
  history,
  onTriggerReplan,
  onApprove,
  onReject,
}: DisruptionPanelProps) {
  const [selectedSim, setSelectedSim] = useState<DisruptionType>("rain");
  const [day, setDay] = useState<number>(1);
  const [delayHours, setDelayHours] = useState<string>("3");
  const [closedPlace, setClosedPlace] = useState<string>("");
  const [newBudget, setNewBudget] = useState<string>(
    String(Math.round(trip.budget_total * 0.6))
  );
  const [freeText, setFreeText] = useState<string>("");

  const handleSimulatorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onTriggerReplan({
      type: selectedSim,
      day,
      details: `Simulated ${selectedSim.replace("_", " ")} on day ${day}`,
      delay_hours: selectedSim === "flight_delayed" ? Number(delayHours) || 3 : null,
      closed_place: selectedSim === "attraction_closed" ? closedPlace.trim() || null : null,
      new_budget: selectedSim === "budget_exceeded" ? Number(newBudget) || null : null,
    });
  };

  const handleFreeTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!freeText.trim()) return;
    await onTriggerReplan(undefined, freeText.trim());
  };

  const oldCost = trip.days.reduce(
    (s, d) => s + d.items.reduce((x, i) => x + i.cost, 0),
    0
  );
  const newCost = proposal
    ? proposal.new_trip.days.reduce(
        (s, d) => s + d.items.reduce((x, i) => x + i.cost, 0),
        0
      )
    : oldCost;
  const costDelta = newCost - oldCost;
  const unchangedPct = proposal ? Math.round(proposal.stats.kept_ratio * 100) : 100;

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-amber-400" />
          Disruption Simulator &amp; Replanner
        </h3>
      </div>

      {/* 4 Simulator Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { type: "flight_delayed" as DisruptionType, label: "Flight delayed", icon: Plane },
          { type: "rain" as DisruptionType, label: "Rain", icon: CloudRain },
          { type: "attraction_closed" as DisruptionType, label: "Attraction closed", icon: Lock },
          { type: "budget_exceeded" as DisruptionType, label: "Budget exceeded", icon: DollarSign },
        ].map(({ type, label, icon: Icon }) => (
          <button
            key={type}
            type="button"
            onClick={() => setSelectedSim(type)}
            className={`px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-amber-400 transition ${
              selectedSim === type
                ? "bg-amber-500/20 border-amber-400 text-amber-200"
                : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Small form for selected simulator */}
      <form onSubmit={handleSimulatorSubmit} className="flex flex-wrap items-end gap-2">
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Day</label>
          <select
            value={day}
            onChange={(e) => setDay(Number(e.target.value))}
            className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs"
          >
            {trip.days.map((d) => (
              <option key={d.day} value={d.day}>
                Day {d.day}
              </option>
            ))}
          </select>
        </div>

        {selectedSim === "flight_delayed" && (
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Delay (hrs)</label>
            <input
              type="number"
              step="0.5"
              value={delayHours}
              onChange={(e) => setDelayHours(e.target.value)}
              className="w-24 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs"
            />
          </div>
        )}

        {selectedSim === "attraction_closed" && (
          <div className="flex-1 min-w-[160px]">
            <label className="block text-[11px] text-slate-400 mb-1">Closed Place</label>
            <input
              type="text"
              value={closedPlace}
              onChange={(e) => setClosedPlace(e.target.value)}
              placeholder="e.g. Amber Fort"
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs"
            />
          </div>
        )}

        {selectedSim === "budget_exceeded" && (
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              New Budget ({trip.currency})
            </label>
            <input
              type="number"
              value={newBudget}
              onChange={(e) => setNewBudget(e.target.value)}
              className="w-32 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs disabled:opacity-50"
        >
          {loading ? "Replanning..." : "Simulate & Propose"}
        </button>
      </form>

      {/* Free-text "what went wrong" */}
      <form onSubmit={handleFreeTextSubmit} className="flex gap-2">
        <input
          type="text"
          value={freeText}
          onChange={(e) => setFreeText(e.target.value)}
          placeholder='What went wrong? e.g. "my 2pm flight is delayed 4 hours" or "pouring on day 2"'
          className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
        />
        <button
          type="submit"
          disabled={loading || !freeText.trim()}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium disabled:opacity-40"
        >
          Replan
        </button>
      </form>

      {/* Agent Progress View */}
      {proposal && (
        <div className="pt-3 border-t border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {PROGRESS_STAGES.map((stage, idx) => (
              <span
                key={stage}
                className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30"
              >
                {idx + 1}. {stage}
              </span>
            ))}
          </div>

          {proposal.trace.length > 0 && (
            <div className="text-[11px] text-slate-400 bg-slate-950 rounded-xl p-2.5 border border-slate-800 space-y-1">
              {proposal.trace.map((tr, i) => (
                <div key={i}>
                  <span className="text-sky-400 font-mono">{tr.tool}</span> → {tr.result_summary}
                </div>
              ))}
            </div>
          )}

          {/* Proposal Summary & Stats */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 p-3 rounded-xl border border-slate-800">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-slate-100">
                {proposal.explanation}
              </div>
              <div className="text-[11px] text-slate-400">
                {proposal.stats.kept} of {proposal.stats.total} kept — {unchangedPct}% unchanged ·
                Cost delta:{" "}
                <span className={costDelta <= 0 ? "text-emerald-400" : "text-amber-300"}>
                  {costDelta >= 0 ? `+${costDelta.toFixed(0)}` : costDelta.toFixed(0)} {trip.currency}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`text-[11px] px-2.5 py-1 rounded-full inline-flex items-center gap-1 ${
                  proposal.validation.valid
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-rose-500/15 text-rose-300"
                }`}
              >
                {proposal.validation.valid ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                {proposal.validation.valid ? "Valid" : "Invalid"}
              </span>
              {proposal.status === "pending" && (
                <>
                  <button
                    type="button"
                    onClick={onApprove}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={onReject}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs inline-flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> Reject
                  </button>
                </>
              )}
            </div>
          </div>

          {/* OLD vs NEW Side-by-Side Diff */}
          <div className="space-y-2">
            {proposal.changes
              .filter((c) => c.kind !== "kept" || c.before?.day === proposal.event.day)
              .map((c) => {
                const badgeCls =
                  c.kind === "modified"
                    ? "border-amber-500/40 bg-amber-950/20"
                    : c.kind === "removed"
                    ? "border-rose-500/40 bg-rose-950/20"
                    : c.kind === "added"
                    ? "border-emerald-500/40 bg-emerald-950/20"
                    : "border-slate-800 bg-slate-950/60";
                return (
                  <div key={c.activity_id} className={`rounded-xl border p-2.5 text-xs ${badgeCls}`}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] uppercase text-slate-500">OLD</span>
                        <div className={c.kind === "removed" ? "line-through text-rose-300" : "text-slate-300"}>
                          {c.before ? `${c.before.start_time} ${c.before.place} (${c.before.cost})` : "—"}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-500">NEW ({c.kind})</span>
                        <div className={c.kind === "modified" ? "text-amber-200 font-medium" : c.kind === "added" ? "text-emerald-300 font-medium" : "text-slate-300"}>
                          {c.after ? `${c.after.start_time} ${c.after.place} (${c.after.cost})` : "Removed"}
                        </div>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">Reason: {c.reason}</div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Change History List */}
      {history.length > 0 && (
        <div className="pt-3 border-t border-slate-800 space-y-1.5">
          <h4 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-slate-400" />
            Change History
          </h4>
          {history.map((h, i) => (
            <div key={i} className="text-[11px] text-slate-400 flex items-center justify-between">
              <span>
                v{h.version} · {h.eventType} — {h.summary}
              </span>
              <span className={h.status === "approved" ? "text-emerald-400" : "text-rose-400"}>
                {h.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
