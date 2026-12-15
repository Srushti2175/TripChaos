import React, { useState } from "react";
import {
  AlertTriangle,
  FileUp,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Issue, Trip, UploadResponse } from "../types";
import { VoiceInput } from "./VoiceInput";

const EXAMPLE_CHIPS = [
  "4 days in Jaipur, budget 25000 INR, love food and forts",
  "2 days Paris, 600 EUR, museums and cafes",
  "3 days Kyoto, 900 USD, temples and ramen",
];

interface ChatPanelProps {
  trips: Trip[];
  activeTrip: Trip | null;
  loading: boolean;
  assumptions: string[];
  issues: Issue[];
  lastUpload: UploadResponse | null;
  onPlanMessage: (message: string) => Promise<void>;
  onUploadFile: (file: File, note: string) => Promise<void>;
  onSelectTrip: (trip: Trip) => void;
  onDeleteTrip: (tripId: string) => void;
}

export function ChatPanel({
  trips,
  activeTrip,
  loading,
  assumptions,
  issues,
  lastUpload,
  onPlanMessage,
  onUploadFile,
  onSelectTrip,
  onDeleteTrip,
}: ChatPanelProps) {
  const [message, setMessage] = useState("");
  const [uploadNote, setUploadNote] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || loading) return;
    await onPlanMessage(message.trim());
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await onUploadFile(file, uploadNote);
    e.target.value = "";
  };

  return (
    <div className="flex flex-col gap-4 h-full">
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-400" />
            Plan a Trip
          </h2>
          <VoiceInput
            disabled={loading}
            onTranscript={(t) =>
              setMessage((prev) => (prev ? `${prev} ${t}` : t))
            }
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {EXAMPLE_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setMessage(chip)}
              className="text-left text-[11px] px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-400 transition"
            >
              {chip}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5">
          <label htmlFor="trip-chat-input" className="sr-only">
            Describe your trip
          </label>
          <textarea
            id="trip-chat-input"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe any trip: city, days, budget, interests..."
            className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <button
            type="submit"
            disabled={loading || !message.trim()}
            className="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-sky-300 disabled:opacity-50 transition"
          >
            <Send className="w-3.5 h-3.5" />
            {loading ? "Planning..." : "Generate Itinerary"}
          </button>
        </form>

        {/* Assistant Reply: Assumptions & Warnings */}
        {(assumptions.length > 0 || issues.length > 0) && activeTrip && (
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2 text-xs">
            <div className="font-semibold text-sky-300">
              Planned {activeTrip.num_days} days in {activeTrip.destination}
            </div>
            {assumptions.length > 0 && (
              <ul className="list-disc list-inside text-slate-400 space-y-0.5 text-[11px]">
                {assumptions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            )}
            {issues.slice(0, 3).map((iss, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-1.5 text-[11px] px-2 py-1 rounded-md ${
                  iss.severity === "error"
                    ? "bg-rose-950/60 text-rose-300"
                    : "bg-amber-950/50 text-amber-300"
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{iss.message}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Multimodal Image / PDF Ticket Upload */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2.5">
        <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
          <FileUp className="w-4 h-4 text-emerald-400" />
          Upload Photo or PDF Ticket
        </h3>
        <input
          type="text"
          value={uploadNote}
          onChange={(e) => setUploadNote(e.target.value)}
          placeholder="Optional note (e.g. flight ticket, reel spot)..."
          className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <label
          className={`block w-full text-center py-2 rounded-xl border border-dashed text-xs font-medium cursor-pointer transition ${
            activeTrip
              ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              : "border-slate-800 bg-slate-950 text-slate-500 cursor-not-allowed"
          }`}
        >
          <span>
            {activeTrip
              ? "Choose PNG / JPEG / WebP / PDF (max 8 MB)"
              : "Plan or select a trip first to upload"}
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            disabled={!activeTrip || loading}
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {lastUpload && (
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 text-[11px] space-y-1">
            <div className="font-semibold text-emerald-300">
              Detected {lastUpload.vision.kind}:{" "}
              {lastUpload.vision.place_name || lastUpload.vision.suggested_activity.title}
            </div>
            <div className="text-slate-400">
              Confidence: {Math.round(lastUpload.vision.confidence * 100)}% ·{" "}
              {lastUpload.vision.reasoning}
            </div>
          </div>
        )}
      </section>

      {/* Saved Trips */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2 flex-1 min-h-[140px]">
        <h3 className="text-xs font-semibold text-slate-300">
          Saved Trips ({trips.length})
        </h3>
        {trips.length === 0 ? (
          <p className="text-xs text-slate-500">No saved trips yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {trips.map((t) => (
              <div
                key={t.trip_id}
                onClick={() => onSelectTrip(t)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") onSelectTrip(t);
                }}
                className={`flex items-center justify-between p-2 rounded-xl border cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-400 ${
                  activeTrip?.trip_id === t.trip_id
                    ? "bg-sky-500/15 border-sky-500"
                    : "bg-slate-950 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {t.destination} (v{t.version})
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {t.num_days}d · {t.start_date} · {t.budget_total} {t.currency}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${t.destination}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteTrip(t.trip_id);
                  }}
                  className="p-1 text-slate-500 hover:text-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-400 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
