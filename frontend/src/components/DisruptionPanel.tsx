import React, { useState } from "react";
import { AlertTriangle, Check, CheckCircle2, History, RefreshCw, Zap, X } from "lucide-react";
import type { DisruptionEvent, DisruptionType, Proposal, Trip } from "../types";
import { RainCloud, Train as TrainDoodle } from "./Doodles";

export interface ChangeHistoryItem {
  version: number; eventType: string; summary: string; status: "approved" | "rejected";
}

interface Props {
  trip: Trip; loading: boolean; proposal: Proposal | null; history: ChangeHistoryItem[];
  onTriggerReplan: (event?: DisruptionEvent, message?: string) => Promise<void>;
  onApprove: () => Promise<void>; onReject: () => Promise<void>;
}

const F = "#1F3123"; const A = "#BE6C11"; const P = "#F0DFC1";

const SIM_TYPES: { type: DisruptionType; label: string; emoji: string }[] = [
  { type:"flight_delayed",    label:"Flight delay", emoji:"✈️" },
  { type:"rain",              label:"Rain",         emoji:"🌧️" },
  { type:"attraction_closed", label:"Place closed", emoji:"🔒" },
  { type:"budget_exceeded",   label:"Over budget",  emoji:"💸" },
];
const STAGES = ["Classify","Find affected","Weather","Alternatives","Validate"];

export function DisruptionPanel({ trip, loading, proposal, history, onTriggerReplan, onApprove, onReject }: Props) {
  const [sim,      setSim]      = useState<DisruptionType>("rain");
  const [day,      setDay]      = useState(1);
  const [delay,    setDelay]    = useState("3");
  const [place,    setPlace]    = useState("");
  const [budget,   setBudget]   = useState(String(Math.round(trip.budget_total * 0.6)));
  const [freeText, setFreeText] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onTriggerReplan({ type:sim, day, details:`Simulated ${sim} on day ${day}`,
      delay_hours:  sim === "flight_delayed"    ? Number(delay)  || 3    : null,
      closed_place: sim === "attraction_closed" ? place.trim()   || null : null,
      new_budget:   sim === "budget_exceeded"   ? Number(budget) || null : null,
    });
  };

  const submitFree = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!freeText.trim()) return;
    await onTriggerReplan(undefined, freeText.trim());
    setFreeText("");
  };

  const oldCost = trip.days.reduce((s,d)=>s+d.items.reduce((x,a)=>x+a.cost,0),0);
  const newCost = proposal ? proposal.new_trip.days.reduce((s,d)=>s+d.items.reduce((x,a)=>x+a.cost,0),0) : oldCost;
  const delta   = newCost - oldCost;
  const keptPct = proposal ? Math.round(proposal.stats.kept_ratio * 100) : 100;

  const card: React.CSSProperties = { background: P, border:`1.5px solid rgba(207,172,127,0.55)`, borderRadius:"1.5rem", padding:"1rem" };
  const inner: React.CSSProperties = { background:"rgba(240,223,193,0.6)", border:`1px solid rgba(207,172,127,0.40)`, borderRadius:"1rem", padding:"0.75rem" };

  return (
    <div style={card} className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex gap-2 shrink-0">
          <RainCloud className="w-10 doodle-a" />
          <TrainDoodle className="w-10 doodle-b" />
        </div>
        <div>
          <h3 className="font-display font-bold text-base" style={{ color: F }}>Disruption Replanner ⚡</h3>
          <p className="text-[11px]" style={{ color:`rgba(31,49,35,0.55)` }}>Simulate a problem and AI fixes the minimum.</p>
        </div>
      </div>

      {/* Type buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {SIM_TYPES.map(({ type, label, emoji }) => (
          <button key={type} type="button" onClick={() => setSim(type)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold border-2 transition"
            style={sim === type
              ? { background: F, color: P, borderColor: F }
              : { background:"rgba(207,172,127,0.18)", color: F, borderColor:"rgba(207,172,127,0.45)" }}>
            <span>{emoji}</span> {label}
          </button>
        ))}
      </div>

      {/* Sim form */}
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <span className="label block">Day</span>
          <select value={day} onChange={e => setDay(Number(e.target.value))} className="input text-xs py-2 w-auto pr-6">
            {trip.days.map(d => <option key={d.day} value={d.day}>Day {d.day}</option>)}
          </select>
        </div>
        {sim === "flight_delayed" && (
          <div className="space-y-1">
            <span className="label block">Delay (hrs)</span>
            <input type="number" step="0.5" value={delay} onChange={e => setDelay(e.target.value)} className="input text-xs py-2 w-20" />
          </div>
        )}
        {sim === "attraction_closed" && (
          <div className="space-y-1 flex-1 min-w-[140px]">
            <span className="label block">Closed place</span>
            <input type="text" value={place} onChange={e => setPlace(e.target.value)} placeholder="e.g. Amber Fort" className="input text-xs py-2" />
          </div>
        )}
        {sim === "budget_exceeded" && (
          <div className="space-y-1">
            <span className="label block">New budget ({trip.currency})</span>
            <input type="number" value={budget} onChange={e => setBudget(e.target.value)} className="input text-xs py-2 w-28" />
          </div>
        )}
        <button type="submit" disabled={loading} className="btn-primary text-xs py-2 px-4"
          style={{ display:"flex", alignItems:"center", gap:"0.375rem" }}>
          {loading ? <><RefreshCw className="w-3 h-3 animate-spin" /> Replanning…</> : <><Zap className="w-3 h-3" /> Simulate &amp; Propose</>}
        </button>
      </form>

      {/* Free text */}
      <form onSubmit={submitFree} className="flex gap-2">
        <input type="text" value={freeText} onChange={e => setFreeText(e.target.value)}
          placeholder='Or describe what went wrong… "my flight is 4 hours late"'
          className="input text-xs flex-1 py-2" />
        <button type="submit" disabled={loading || !freeText.trim()} className="btn-secondary text-xs px-3 py-2 whitespace-nowrap">Replan</button>
      </form>

      {/* Proposal */}
      {proposal && (
        <div className="space-y-3 pt-2" style={{ borderTop:`2px dashed rgba(207,172,127,0.40)` }}>
          {/* Stage pills */}
          <div className="flex flex-wrap gap-1.5">
            {STAGES.map((s, i) => (
              <span key={s} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold"
                style={{ background:`rgba(31,49,35,0.08)`, border:`1px solid rgba(31,49,35,0.18)`, color: F }}>
                {i+1}. {s}
              </span>
            ))}
          </div>

          {/* Trace */}
          {proposal.trace.length > 0 && (
            <div className="text-[11px] space-y-0.5 px-3 py-2 rounded-2xl"
              style={{ background:"rgba(207,172,127,0.20)", border:`1px solid rgba(207,172,127,0.40)`, color:`rgba(31,49,35,0.70)` }}>
              {proposal.trace.map((tr, i) => (
                <div key={i}><span className="font-bold" style={{ color: A }}>{tr.tool}</span> → {tr.result_summary}</div>
              ))}
            </div>
          )}

          {/* Summary */}
          <div style={inner} className="space-y-2">
            <p className="text-sm font-bold" style={{ color: F }}>{proposal.explanation}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color:`rgba(31,49,35,0.60)` }}>
              <span>{proposal.stats.kept}/{proposal.stats.total} kept ({keptPct}%)</span>
              <span className="font-bold" style={{ color: delta <= 0 ? F : A }}>
                {delta >= 0 ? `+${delta.toFixed(0)}` : delta.toFixed(0)} {trip.currency}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                style={proposal.validation.valid
                  ? { background:"rgba(31,49,35,0.10)", border:`1px solid rgba(31,49,35,0.25)`, color: F }
                  : { background:"rgba(190,108,17,0.12)", border:`1px solid rgba(190,108,17,0.35)`, color: A }}>
                {proposal.validation.valid ? <><CheckCircle2 className="w-3 h-3" /> Valid</> : <><AlertTriangle className="w-3 h-3" /> Invalid</>}
              </span>
            </div>
            {proposal.status === "pending" && (
              <div className="flex gap-2 pt-1">
                <button onClick={onApprove} className="btn-secondary flex-1 text-xs py-2"
                  style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:"0.375rem", background: F, color: P, borderColor: F }}>
                  <Check className="w-3.5 h-3.5" /> Approve
                </button>
                <button onClick={onReject} className="btn-ghost flex-1 text-xs py-2"
                  style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:"0.375rem", color: A, borderColor:"rgba(190,108,17,0.40)" }}>
                  <X className="w-3.5 h-3.5" /> Reject
                </button>
              </div>
            )}
          </div>

          {/* Diff */}
          <div className="space-y-2">
            {proposal.changes.filter(c => c.kind !== "kept").map(c => {
              const accent = c.kind === "modified" ? A : c.kind === "removed" ? A : F;
              return (
                <div key={c.activity_id} className="rounded-2xl p-2.5 text-xs"
                  style={{ background:"rgba(207,172,127,0.15)", border:`1px solid rgba(207,172,127,0.40)`, borderLeft:`4px solid ${accent}` }}>
                  <div className="grid grid-cols-2 gap-2 mb-1">
                    <div>
                      <span className="label block">Before</span>
                      <div className={c.kind === "removed" ? "line-through" : ""} style={{ color: c.kind === "removed" ? A : `rgba(31,49,35,0.65)`, marginTop:"2px" }}>
                        {c.before ? `${c.before.start_time} ${c.before.place}` : "—"}
                      </div>
                    </div>
                    <div>
                      <span className="label block" style={{ color: accent }}>→ {c.kind}</span>
                      <div className="font-bold" style={{ color: accent, marginTop:"2px" }}>
                        {c.after ? `${c.after.start_time} ${c.after.place}` : "Removed"}
                      </div>
                    </div>
                  </div>
                  <p className="italic" style={{ color:`rgba(31,49,35,0.55)` }}>{c.reason}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div className="space-y-1.5 pt-3" style={{ borderTop:`2px dashed rgba(207,172,127,0.40)` }}>
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest" style={{ color:`rgba(31,49,35,0.45)` }}>
            <History className="w-3 h-3" /> History
          </div>
          {history.map((h, i) => (
            <div key={i} className="flex items-center justify-between text-[11px]" style={{ color:`rgba(31,49,35,0.60)` }}>
              <span>v{h.version} · {h.eventType}</span>
              <span className="font-bold" style={{ color: h.status === "approved" ? F : A }}>
                {h.status === "approved" ? "✅" : "❌"} {h.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
