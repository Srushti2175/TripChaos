import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { approveProposal, createReplanProposal, listTrips, rejectProposal } from "../api";
import { DisruptionPanel, type ChangeHistoryItem } from "../components/DisruptionPanel";
import type { DisruptionEvent, Proposal, Trip } from "../types";
import { RainCloud, Plane, Train } from "../components/Doodles";

export function ReplanPage() {
  const navigate = useNavigate();
  const [trips,      setTrips]      = useState<Trip[]>([]);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [proposal,   setProposal]   = useState<Proposal | null>(null);
  const [history,    setHistory]    = useState<ChangeHistoryItem[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState<string | null>(null);

  const loadTrips = useCallback(async () => {
    try { const data = await listTrips(); setTrips(data); if (data.length > 0) setActiveTrip(data[0]); }
    catch { /* silent */ }
  }, []);
  useEffect(() => { void loadTrips(); }, [loadTrips]);

  const handleReplan = async (event?: DisruptionEvent, message?: string) => {
    if (!activeTrip) return;
    setLoading(true); setError(null);
    try { setProposal(await createReplanProposal({ trip_id: activeTrip.trip_id, event: event ?? null, message: message ?? null })); }
    catch (err) { setError(err instanceof Error ? err.message : "Replanning failed."); }
    finally { setLoading(false); }
  };

  const handleApprove = async () => {
    if (!proposal) return;
    try {
      const updated = await approveProposal(proposal.proposal_id);
      setActiveTrip(updated);
      setTrips(prev => prev.map(t => t.trip_id === updated.trip_id ? updated : t));
      setHistory(prev => [{ version: updated.version, eventType: proposal.event.type, summary: proposal.explanation, status: "approved" }, ...prev]);
      setProposal(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Approval failed."); }
  };

  const handleReject = async () => {
    if (!proposal) return;
    try {
      await rejectProposal(proposal.proposal_id);
      setHistory(prev => [{ version: activeTrip?.version ?? 1, eventType: proposal.event.type, summary: proposal.explanation, status: "rejected" }, ...prev]);
      setProposal(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Rejection failed."); }
  };

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-6" style={{ color:"#1F3123" }}>

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="flex gap-3 shrink-0">
          <RainCloud className="w-14 doodle-a" />
          <Plane     className="w-14 doodle-b" />
          <Train     className="w-14 doodle-c" />
        </div>
        <div>
          <h1 className="font-display font-bold text-2xl" style={{ color:"#1F3123" }}>Disruption Replanner ⚡</h1>
          <p className="text-sm" style={{ color:"rgba(31,49,35,0.60)" }}>
            When plans go sideways, AI fixes the minimum to get you back on track.
          </p>
        </div>
      </div>

      {/* Trip selector */}
      {trips.length === 0 ? (
        <div className="rounded-3xl p-8 text-center space-y-3"
          style={{ background:"#1F3123", border:"1.5px solid rgba(207,172,127,0.18)" }}>
          <p className="text-sm" style={{ color:"#CFAC7F" }}>You need a saved trip to replan.</p>
          <button onClick={() => navigate("/app/plan")} className="btn-primary text-sm mx-auto">Plan a trip first</button>
        </div>
      ) : (
        <div className="card p-4 space-y-2">
          <span className="label block mb-2">Select trip to replan</span>
          <div className="flex flex-wrap gap-2">
            {trips.map(t => (
              <button key={t.trip_id}
                onClick={() => { setActiveTrip(t); setProposal(null); }}
                className="px-4 py-2 rounded-full text-xs font-bold border-2 transition"
                style={
                  activeTrip?.trip_id === t.trip_id
                    ? { background:"#BE6C11", color:"#F0DFC1", borderColor:"#9e590d", boxShadow:"2px 3px 0 rgba(31,49,35,0.20)" }
                    : { background:"rgba(240,223,193,0.6)", color:"#1F3123", borderColor:"rgba(207,172,127,0.50)" }
                }>
                📍 {t.destination} (v{t.version})
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="text-xs rounded-2xl px-4 py-3"
          style={{ background:"rgba(190,108,17,0.12)", border:"2px solid rgba(190,108,17,0.35)", color:"#BE6C11" }}>
          ⚠ {error}
        </div>
      )}

      {activeTrip && (
        <DisruptionPanel
          trip={activeTrip} loading={loading}
          proposal={proposal} history={history}
          onTriggerReplan={handleReplan}
          onApprove={handleApprove} onReject={handleReject}
        />
      )}
    </div>
  );
}
