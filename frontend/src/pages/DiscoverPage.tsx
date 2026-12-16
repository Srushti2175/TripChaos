import { useNavigate } from "react-router-dom";
import { Sparkles, TrendingUp, Compass, MapPin } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Backpacker, Sun, Plane, LocationPin } from "../components/Doodles";

// Tiles alternate between forest (#1F3123) and amber (#BE6C11)
const POPULAR = [
  { dest:"Kyoto",  days:3, budget:"$450", emoji:"⛩️",  mood:"Temples & ramen",     dark:true  },
  { dest:"Paris",  days:2, budget:"€600", emoji:"🗼",  mood:"Museums & cafés",     dark:false },
  { dest:"Jaipur", days:4, budget:"₹25k", emoji:"🏯",  mood:"Forts & food",        dark:true  },
  { dest:"Bali",   days:5, budget:"$700", emoji:"🌴",  mood:"Temples & beaches",   dark:false },
  { dest:"Tokyo",  days:4, budget:"¥80k", emoji:"🗾",  mood:"Street food & tech",  dark:true  },
  { dest:"Rome",   days:3, budget:"€500", emoji:"🏛️",  mood:"History & pasta",     dark:false },
];

const MOODS = [
  { label:"Adventure", emoji:"🏕️", dark:true  },
  { label:"Food Tour",  emoji:"🍜", dark:false },
  { label:"Culture",    emoji:"🏛️", dark:true  },
  { label:"Relaxation", emoji:"🌅", dark:false },
  { label:"Shopping",   emoji:"🛍️", dark:true  },
  { label:"Nature",     emoji:"🌿", dark:false },
];

const ACTIONS = [
  { emoji:"🗺️", title:"New Itinerary",  body:"Generate a full day-by-day plan.", to:"/app/plan",    dark:true  },
  { emoji:"📋", title:"My Trips",       body:"View and manage saved itineraries.", to:"/app/trips",  dark:false },
  { emoji:"⚡", title:"Replan",         body:"Handle disruptions with AI.",        to:"/app/replan", dark:true  },
];

function Tile({ dark, children, className="", onClick }: { dark:boolean; children:React.ReactNode; className?:string; onClick?:()=>void }) {
  return (
    <div onClick={onClick}
      className={`rounded-3xl border transition-all duration-200 hover:-translate-y-1 ${onClick ? "cursor-pointer" : ""} ${className}`}
      style={{
        background: dark ? "#1F3123" : "#BE6C11",
        borderColor: dark ? "rgba(207,172,127,0.18)" : "rgba(240,223,193,0.25)",
        boxShadow: dark ? "0 4px 16px rgba(31,49,35,0.18)" : "0 4px 16px rgba(190,108,17,0.20)",
        color: "#F0DFC1",
      }}>
      {children}
    </div>
  );
}

export function DiscoverPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-8" style={{ color:"#1F3123" }}>

      {/* ── Greeting hero tile ── */}
      <Tile dark className="p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 relative overflow-hidden">
        <Plane className="absolute top-3  right-16 w-10 opacity-30 doodle-a pointer-events-none" />
        <Sun   className="absolute bottom-3 right-6  w-10 opacity-25 doodle-b pointer-events-none" />
        <Backpacker className="hidden sm:block w-24 shrink-0 doodle-b" />
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest block mb-1" style={{ color:"#CFAC7F" }}>Good day 👋</span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl mb-2" style={{ color:"#F0DFC1" }}>
            Where to next, <span style={{ color:"#BE6C11" }}>{user?.name?.split(" ")[0]}?</span>
          </h1>
          <p className="text-sm mb-4" style={{ color:"rgba(207,172,127,0.80)" }}>
            Describe a destination and let Gemini AI build your perfect itinerary in seconds.
          </p>
          <button onClick={() => navigate("/app/plan")} className="btn-primary text-sm py-2.5 px-6">
            <Sparkles className="w-4 h-4" /> Plan a new trip
          </button>
        </div>
      </Tile>

      {/* ── Travel moods ── */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4" style={{ color:"#BE6C11" }} />
          <h2 className="font-display font-bold text-lg" style={{ color:"#1F3123" }}>Travel Moods</h2>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {MOODS.map((m) => (
            <Tile key={m.label} dark={m.dark} className="p-3 text-center active:scale-95"
              onClick={() => navigate(`/app/plan?mood=${m.label.toLowerCase()}`)}>
              <div className="text-2xl mb-1.5">{m.emoji}</div>
              <div className="text-xs font-bold" style={{ color: m.dark ? "#CFAC7F" : "#F0DFC1" }}>{m.label}</div>
            </Tile>
          ))}
        </div>
      </div>

      {/* ── Popular destinations ── */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <Compass className="w-4 h-4" style={{ color:"#BE6C11" }} />
          <h2 className="font-display font-bold text-lg" style={{ color:"#1F3123" }}>Popular Destinations</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {POPULAR.map((p) => (
            <Tile key={p.dest} dark={p.dark} className="p-5 text-left active:scale-[.98]"
              onClick={() => navigate(`/app/plan?dest=${p.dest}`)}>
              <div className="flex items-start justify-between mb-3">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl"
                  style={{ background:"rgba(240,223,193,0.12)", border:"1.5px solid rgba(207,172,127,0.25)" }}>
                  {p.emoji}
                </div>
                <LocationPin className="w-6 h-6 opacity-60 doodle-a" color={p.dark ? "#CFAC7F" : "#F0DFC1"} />
              </div>
              <h3 className="font-display font-bold text-base" style={{ color:"#F0DFC1" }}>{p.dest}</h3>
              <p className="text-xs mb-3" style={{ color: p.dark ? "rgba(207,172,127,0.75)" : "rgba(240,223,193,0.75)" }}>{p.mood}</p>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{ background:"rgba(240,223,193,0.12)", border:"1px solid rgba(240,223,193,0.20)", color:"rgba(240,223,193,0.85)" }}>
                  📅 {p.days} days
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{ background:"rgba(240,223,193,0.12)", border:"1px solid rgba(240,223,193,0.20)", color:"rgba(240,223,193,0.85)" }}>
                  💰 {p.budget}
                </span>
              </div>
            </Tile>
          ))}
        </div>
      </div>

      {/* ── Quick actions ── */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <MapPin className="w-4 h-4" style={{ color:"#BE6C11" }} />
          <h2 className="font-display font-bold text-lg" style={{ color:"#1F3123" }}>Quick Actions</h2>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          {ACTIONS.map(a => (
            <Tile key={a.title} dark={a.dark} className="p-5 text-left" onClick={() => navigate(a.to)}>
              <div className="text-2xl mb-2">{a.emoji}</div>
              <h4 className="font-display font-bold text-sm" style={{ color:"#F0DFC1" }}>{a.title}</h4>
              <p className="text-xs mt-1" style={{ color: a.dark ? "rgba(207,172,127,0.70)" : "rgba(240,223,193,0.70)" }}>{a.body}</p>
            </Tile>
          ))}
        </div>
      </div>
    </div>
  );
}
