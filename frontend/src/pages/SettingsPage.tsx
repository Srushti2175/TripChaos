import { useNavigate } from "react-router-dom";
import { LogOut, User, Bell, Globe, Shield, ChevronRight } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Compass, Backpacker } from "../components/Doodles";

const SECTIONS = [
  { title:"Account", items:[
    { icon:User,   label:"Profile",           sub:"Name, email and avatar",     dark:true  },
    { icon:Bell,   label:"Notifications",     sub:"Trip updates and reminders", dark:false },
  ]},
  { title:"App", items:[
    { icon:Globe,  label:"Language & region", sub:"Currency and date format",   dark:true  },
    { icon:Shield, label:"Privacy",           sub:"Data and permissions",       dark:false },
  ]},
];

export function SettingsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto space-y-5" style={{ color:"#1F3123" }}>

      {/* Profile tile */}
      <div className="rounded-3xl p-5 flex items-center gap-4"
        style={{ background:"#1F3123", border:"1.5px solid rgba(207,172,127,0.18)" }}>
        <Backpacker className="w-16 shrink-0" />
        <div>
          <h2 className="font-display font-bold text-xl" style={{ color:"#F0DFC1" }}>{user?.name}</h2>
          <p className="text-sm" style={{ color:"#CFAC7F" }}>{user?.email}</p>
          <span className="inline-flex items-center mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
            style={{ background:"rgba(190,108,17,0.25)", color:"#F0DFC1", border:"1px solid rgba(207,172,127,0.30)" }}>
            ✈️ Free plan
          </span>
        </div>
      </div>

      {/* Settings sections */}
      {SECTIONS.map(section => (
        <div key={section.title} className="rounded-3xl overflow-hidden"
          style={{ background:"#F0DFC1", border:"1.5px solid rgba(207,172,127,0.55)" }}>
          <div className="px-4 py-3" style={{ borderBottom:"1.5px dashed rgba(207,172,127,0.40)" }}>
            <span className="label">{section.title}</span>
          </div>
          {section.items.map((item, i) => (
            <button key={item.label}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-left transition group"
              style={{ borderTop: i > 0 ? "1px dashed rgba(207,172,127,0.30)" : "none" }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "rgba(207,172,127,0.15)"; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: item.dark ? "#1F3123" : "#BE6C11" }}>
                <item.icon className="w-4 h-4" style={{ color:"#F0DFC1" }} />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold" style={{ color:"#1F3123" }}>{item.label}</div>
                <div className="text-xs" style={{ color:"rgba(31,49,35,0.55)" }}>{item.sub}</div>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0" style={{ color:"rgba(31,49,35,0.35)" }} />
            </button>
          ))}
        </div>
      ))}

      {/* About tile */}
      <div className="rounded-3xl p-5 flex items-center gap-4"
        style={{ background:"#BE6C11", border:"1.5px solid rgba(240,223,193,0.25)" }}>
        <Compass className="w-12 shrink-0 opacity-80" />
        <div>
          <div className="font-display font-bold text-sm" style={{ color:"#F0DFC1" }}>TripChaos AI v1.0</div>
          <div className="text-xs" style={{ color:"rgba(240,223,193,0.75)" }}>Powered by Gemini · Open-Meteo · OSM</div>
        </div>
      </div>

      {/* Sign out */}
      <button
        onClick={() => { logout(); navigate("/"); }}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-3xl font-bold text-sm transition"
        style={{ border:"2px dashed rgba(190,108,17,0.50)", color:"#BE6C11" }}
        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "rgba(190,108,17,0.08)"; }}
        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}>
        <LogOut className="w-4 h-4" /> Sign out
      </button>
    </div>
  );
}
