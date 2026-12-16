import React, { useEffect, useState } from "react";
import { Send, Upload, Trash2, Sparkles, AlertTriangle, ChevronRight } from "lucide-react";
import type { Issue, Trip, UploadResponse } from "../types";
import { VoiceInput } from "./VoiceInput";

const CHIPS = [
  "4 days Jaipur, ₹25k, food & forts",
  "2 days Paris, €600, museums & cafes",
  "3 days Kyoto, $900, temples & ramen",
];

interface Props {
  trips: Trip[];
  activeTrip: Trip | null;
  loading: boolean;
  assumptions: string[];
  issues: Issue[];
  lastUpload: UploadResponse | null;
  onPlanMessage: (m: string) => Promise<void>;
  onUploadFile:  (f: File, note: string) => Promise<void>;
  onSelectTrip:  (t: Trip) => void;
  onDeleteTrip:  (id: string) => void;
  initialMessage?: string;
}

const BG  = "#F0DFC1";
const F   = "#1F3123";
const A   = "#BE6C11";
const T   = "#CFAC7F";

export function ChatPanel(p: Props) {
  const [msg,  setMsg]  = useState(p.initialMessage ?? "");
  const [note, setNote] = useState("");

  useEffect(() => { if (p.initialMessage) setMsg(p.initialMessage); }, [p.initialMessage]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msg.trim() || p.loading) return;
    await p.onPlanMessage(msg.trim());
    setMsg("");
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await p.onUploadFile(file, note);
    e.target.value = "";
  };

  const card: React.CSSProperties = { background: BG, border:`1.5px solid rgba(207,172,127,0.55)`, borderRadius:"1.5rem", padding:"1rem" };
  const inner: React.CSSProperties = { background:"rgba(240,223,193,0.6)", border:`1px solid rgba(207,172,127,0.40)`, borderRadius:"1rem", padding:"0.75rem" };

  return (
    <div className="flex flex-col gap-3 h-full">

      {/* ── Plan input ── */}
      <div style={card} className="space-y-3">
        <div className="flex items-center justify-between">
          <span style={{ fontSize:"0.625rem", fontWeight:800, textTransform:"uppercase", letterSpacing:"0.1em", color:`rgba(31,49,35,0.50)` }}>Plan a trip</span>
          <VoiceInput disabled={p.loading} onTranscript={t => setMsg(prev => prev ? `${prev} ${t}` : t)} />
        </div>

        {/* chips */}
        <div className="flex flex-wrap gap-1.5">
          {CHIPS.map(c => (
            <button key={c} type="button" onClick={() => setMsg(c)}
              className="text-[11px] px-2.5 py-1 rounded-full font-semibold transition"
              style={{ background:`rgba(190,108,17,0.12)`, border:`1px solid rgba(190,108,17,0.35)`, color: A }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "rgba(190,108,17,0.22)"; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = "rgba(190,108,17,0.12)"; }}>
              {c}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-2.5">
          <label htmlFor="trip-input" className="sr-only">Describe your trip</label>
          <textarea id="trip-input" rows={3} value={msg} onChange={e => setMsg(e.target.value)}
            placeholder="Describe any trip — destination, days, budget, interests…"
            className="input text-sm" style={{ resize:"none" }} />
          <button type="submit" disabled={p.loading || !msg.trim()} className="btn-primary w-full text-sm py-2.5"
            style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:"0.5rem" }}>
            <Send className="w-3.5 h-3.5" />
            {p.loading ? "Planning your adventure…" : "Generate Itinerary"}
          </button>
        </form>

        {/* AI response bubble */}
        {(p.assumptions.length > 0 || p.issues.length > 0) && p.activeTrip && (
          <div style={inner} className="space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-sm" style={{ color: A }}>
              <Sparkles className="w-3.5 h-3.5" />
              {p.activeTrip.num_days}d in {p.activeTrip.destination} — planned! 🎉
            </div>
            {p.assumptions.length > 0 && (
              <ul className="list-disc list-inside space-y-0.5 text-[11px]" style={{ color:`rgba(31,49,35,0.65)` }}>
                {p.assumptions.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            )}
            {p.issues.slice(0, 3).map((iss, i) => (
              <div key={i} className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px]"
                style={{
                  background: iss.severity === "error" ? "rgba(190,108,17,0.12)" : "rgba(207,172,127,0.20)",
                  border: `1px solid ${iss.severity === "error" ? "rgba(190,108,17,0.35)" : "rgba(207,172,127,0.40)"}`,
                  color: iss.severity === "error" ? A : F,
                }}>
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" /> {iss.message}
              </div>
            ))}
          </div>
        )}

        {p.trips.length === 0 && !p.loading && (
          <p className="text-center text-xs italic" style={{ color:`rgba(31,49,35,0.40)` }}>Type a destination above to begin!</p>
        )}
      </div>

      {/* ── Upload ── */}
      <div style={card} className="space-y-2.5">
        <span style={{ fontSize:"0.625rem", fontWeight:800, textTransform:"uppercase", letterSpacing:"0.1em", color:`rgba(31,49,35,0.50)` }}>Upload photo or ticket</span>
        <input type="text" value={note} onChange={e => setNote(e.target.value)}
          placeholder="Optional note (e.g. flight ticket)…" className="input text-xs py-2" />
        <label className="flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed text-xs font-bold cursor-pointer transition"
          style={{
            borderColor: p.activeTrip ? `rgba(190,108,17,0.50)` : "rgba(207,172,127,0.30)",
            color:       p.activeTrip ? A : `rgba(31,49,35,0.35)`,
            background:  p.activeTrip ? "rgba(190,108,17,0.06)" : "transparent",
            pointerEvents: p.activeTrip ? "auto" : "none",
          }}>
          <Upload className="w-3.5 h-3.5" />
          {p.activeTrip ? "Choose PNG / JPEG / PDF (max 8 MB)" : "Select a trip first"}
          <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf"
            disabled={!p.activeTrip || p.loading} onChange={onFile} className="hidden" />
        </label>
        {p.lastUpload && (
          <div style={inner} className="text-[11px] space-y-0.5">
            <div className="font-bold" style={{ color: F }}>
              ✓ {p.lastUpload.vision.kind}: {p.lastUpload.vision.place_name || p.lastUpload.vision.suggested_activity.title}
            </div>
            <div style={{ color:`rgba(31,49,35,0.60)` }}>{p.lastUpload.vision.reasoning}</div>
          </div>
        )}
      </div>

      {/* ── Saved trips ── */}
      <div style={{ ...card, flex:1, minHeight:"120px" }} className="space-y-2">
        <div className="flex items-center justify-between">
          <span style={{ fontSize:"0.625rem", fontWeight:800, textTransform:"uppercase", letterSpacing:"0.1em", color:`rgba(31,49,35,0.50)` }}>Saved trips</span>
          <span className="text-[11px]" style={{ color:`rgba(31,49,35,0.40)` }}>{p.trips.length}</span>
        </div>
        {p.trips.length === 0 ? (
          <p className="text-xs italic py-2" style={{ color:`rgba(31,49,35,0.40)` }}>No trips yet — plan one above.</p>
        ) : (
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {p.trips.map(t => (
              <div key={t.trip_id}
                onClick={() => p.onSelectTrip(t)}
                role="button" tabIndex={0}
                onKeyDown={e => { if (e.key === "Enter" || e.key === " ") p.onSelectTrip(t); }}
                className="flex items-center gap-3 px-3 py-2.5 rounded-2xl cursor-pointer transition group"
                style={{
                  background: p.activeTrip?.trip_id === t.trip_id ? "#1F3123" : "rgba(207,172,127,0.18)",
                  border: `1.5px solid ${p.activeTrip?.trip_id === t.trip_id ? "rgba(190,108,17,0.40)" : "rgba(207,172,127,0.35)"}`,
                }}>
                <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-sm"
                  style={{ background: p.activeTrip?.trip_id === t.trip_id ? A : "rgba(207,172,127,0.30)" }}>
                  🗺️
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold truncate"
                    style={{ color: p.activeTrip?.trip_id === t.trip_id ? "#F0DFC1" : F }}>
                    {t.destination}
                  </div>
                  <div className="text-[11px]"
                    style={{ color: p.activeTrip?.trip_id === t.trip_id ? T : `rgba(31,49,35,0.55)` }}>
                    {t.num_days}d · {t.start_date}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[10px]" style={{ color: p.activeTrip?.trip_id === t.trip_id ? T : `rgba(31,49,35,0.40)` }}>v{t.version}</span>
                  <button type="button"
                    onClick={e => { e.stopPropagation(); p.onDeleteTrip(t.trip_id); }}
                    className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded-lg flex items-center justify-center transition"
                    style={{ background:"rgba(190,108,17,0.15)" }}>
                    <Trash2 className="w-3 h-3" style={{ color: A }} />
                  </button>
                  <ChevronRight className="w-3.5 h-3.5" style={{ color: p.activeTrip?.trip_id === t.trip_id ? T : `rgba(31,49,35,0.35)` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
