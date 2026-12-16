import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2, Calendar, Users, DollarSign } from "lucide-react";
import { deleteTrip, listTrips } from "../api";
import type { Trip } from "../types";
import { Map, LocationPin } from "../components/Doodles";

// Alternating tile colours
const TILE_STYLES = [
  { bg:"#1F3123", border:"rgba(207,172,127,0.18)", bar:"#BE6C11",  text:"#F0DFC1", meta:"rgba(207,172,127,0.75)" },
  { bg:"#BE6C11", border:"rgba(240,223,193,0.25)", bar:"#1F3123",  text:"#F0DFC1", meta:"rgba(240,223,193,0.75)" },
  { bg:"#1F3123", border:"rgba(207,172,127,0.18)", bar:"#CFAC7F",  text:"#F0DFC1", meta:"rgba(207,172,127,0.75)" },
  { bg:"#BE6C11", border:"rgba(240,223,193,0.25)", bar:"#F0DFC1",  text:"#F0DFC1", meta:"rgba(240,223,193,0.75)" },
  { bg:"#1F3123", border:"rgba(207,172,127,0.18)", bar:"#BE6C11",  text:"#F0DFC1", meta:"rgba(207,172,127,0.75)" },
];

export function MyTripsPage() {
  const navigate = useNavigate();
  const [trips,    setTrips]   = useState<Trip[]>([]);
  const [loading,  setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setTrips(await listTrips()); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const handleDelete = async (tripId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleting(tripId);
    try { await deleteTrip(tripId); setTrips(prev => prev.filter(t => t.trip_id !== tripId)); }
    finally { setDeleting(null); }
  };

  if (loading) {
    return (
      <div className="p-4 sm:p-6 max-w-5xl mx-auto">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1,2,3].map(i => (
            <div key={i} className="rounded-3xl p-5 animate-pulse space-y-3"
              style={{ background:"#1F3123", border:"1.5px solid rgba(207,172,127,0.18)" }}>
              <div className="h-5 rounded-full" style={{ background:"rgba(207,172,127,0.15)", width:"66%" }} />
              <div className="h-4 rounded-full" style={{ background:"rgba(207,172,127,0.10)", width:"50%" }} />
              <div className="h-4 rounded-full" style={{ background:"rgba(207,172,127,0.08)", width:"40%" }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6" style={{ color:"#1F3123" }}>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-bold text-2xl" style={{ color:"#1F3123" }}>My Trips</h1>
          <p className="text-sm" style={{ color:"rgba(31,49,35,0.55)" }}>
            {trips.length} saved itinerar{trips.length === 1 ? "y" : "ies"}
          </p>
        </div>
        <button onClick={() => navigate("/app/plan")} className="btn-primary text-sm py-2.5 px-5">
          <Plus className="w-4 h-4" /> New trip
        </button>
      </div>

      {/* Empty state */}
      {trips.length === 0 && (
        <div className="rounded-3xl p-12 text-center space-y-4"
          style={{ background:"#1F3123", border:"1.5px solid rgba(207,172,127,0.18)" }}>
          <Map className="w-20 mx-auto opacity-50" />
          <h2 className="font-display font-bold text-xl" style={{ color:"#F0DFC1" }}>No trips yet!</h2>
          <p className="text-sm max-w-xs mx-auto" style={{ color:"#CFAC7F" }}>
            Use the planner to generate your first AI-powered itinerary.
          </p>
          <button onClick={() => navigate("/app/plan")} className="btn-primary text-sm mx-auto">
            Plan my first trip
          </button>
        </div>
      )}

      {/* Trip cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {trips.map((trip, idx) => {
          const style = TILE_STYLES[idx % TILE_STYLES.length];
          const totalCost = trip.days.reduce((s, d) => s + d.items.reduce((x, a) => x + a.cost, 0), 0);
          const pct = Math.min(100, Math.round((totalCost / trip.budget_total) * 100));
          return (
            <div key={trip.trip_id}
              onClick={() => navigate("/app/plan")}
              className="rounded-3xl p-5 cursor-pointer hover:-translate-y-1 transition-all duration-200 group"
              style={{ background: style.bg, border:`1.5px solid ${style.border}`, boxShadow:"0 4px 16px rgba(31,49,35,0.15)" }}>

              {/* colour accent strip */}
              <div className="h-1.5 rounded-full mb-4" style={{ background: style.bar }} />

              {/* header */}
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-display font-bold text-base flex items-center gap-1.5" style={{ color: style.text }}>
                    <LocationPin className="w-5 h-5 shrink-0" color={style.bar} />
                    {trip.destination}
                  </h3>
                  <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border opacity-60"
                    style={{ borderColor:"rgba(207,172,127,0.40)", color: style.meta }}>
                    v{trip.version}
                  </span>
                </div>
                <button onClick={e => void handleDelete(trip.trip_id, e)}
                  disabled={deleting === trip.trip_id}
                  className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-xl flex items-center justify-center transition shrink-0 ml-2"
                  style={{ background:"rgba(240,223,193,0.12)" }}>
                  <Trash2 className="w-3.5 h-3.5" style={{ color: style.text }} />
                </button>
              </div>

              {/* meta */}
              <div className="space-y-1.5 text-xs mb-4">
                {[
                  { icon: Calendar,   text:`${trip.start_date} · ${trip.num_days} days` },
                  { icon: Users,      text:`${trip.travelers} traveler${trip.travelers > 1 ? "s" : ""}` },
                  { icon: DollarSign, text:`${totalCost.toFixed(0)} / ${trip.budget_total} ${trip.currency}` },
                ].map(({ icon: Icon, text }) => (
                  <div key={text} className="flex items-center gap-1.5" style={{ color: style.meta }}>
                    <Icon className="w-3.5 h-3.5" style={{ color: style.bar }} /> {text}
                  </div>
                ))}
              </div>

              {/* budget bar */}
              <div className="h-1.5 rounded-full overflow-hidden" style={{ background:"rgba(240,223,193,0.12)" }}>
                <div className="h-full rounded-full transition-all" style={{ width:`${pct}%`, background: style.bar }} />
              </div>
              <div className="text-[11px] mt-1 text-right" style={{ color: style.meta }}>{pct}% budget used</div>

              {/* interests */}
              {trip.interests.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {trip.interests.slice(0, 3).map(i => (
                    <span key={i} className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold"
                      style={{ background:"rgba(240,223,193,0.10)", border:"1px solid rgba(240,223,193,0.20)", color: style.meta }}>
                      {i}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
