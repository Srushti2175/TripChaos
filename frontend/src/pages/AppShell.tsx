import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LayoutDashboard, Map, PlusCircle, Zap, Settings, LogOut } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Logo } from "../components/Doodles";

const NAV = [
  { to:"/app/discover", icon:LayoutDashboard, label:"Discover"  },
  { to:"/app/plan",     icon:PlusCircle,      label:"Plan Trip" },
  { to:"/app/trips",    icon:Map,             label:"My Trips"  },
  { to:"/app/replan",   icon:Zap,             label:"Replan"    },
  { to:"/app/settings", icon:Settings,        label:"Settings"  },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const handleLogout = () => { logout(); navigate("/"); };

  return (
    <div className="min-h-screen font-body flex flex-col lg:flex-row" style={{ background:"#F0DFC1", color:"#1F3123" }}>

      {/* ── Desktop Sidebar ── */}
      <aside className="hidden lg:flex flex-col w-56 shrink-0 min-h-screen sticky top-0 h-screen overflow-y-auto"
        style={{ background:"#1F3123", borderRight:"2px solid rgba(207,172,127,0.20)" }}>

        {/* Logo */}
        <div className="flex items-center gap-2.5 px-5 py-4"
          style={{ borderBottom:"1.5px solid rgba(207,172,127,0.18)" }}>
          <Logo className="w-8 h-8" />
          <span className="font-display font-bold text-base" style={{ color:"#F0DFC1" }}>
            TripChaos <span style={{ color:"#BE6C11" }}>AI</span>
          </span>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to}
              className={({ isActive }) => isActive ? "nav-active flex items-center gap-3 px-3 py-2.5 text-sm font-semibold" : "nav-idle flex items-center gap-3 px-3 py-2.5 text-sm font-semibold"}>
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* User */}
        <div className="px-4 py-4 space-y-2" style={{ borderTop:"1.5px solid rgba(207,172,127,0.18)" }}>
          <div className="text-xs font-semibold truncate" style={{ color:"#F0DFC1" }}>{user?.name}</div>
          <div className="text-[11px] truncate" style={{ color:"#CFAC7F" }}>{user?.email}</div>
          <button onClick={handleLogout}
            className="flex items-center gap-2 text-xs font-semibold mt-1 transition"
            style={{ color:"#CFAC7F" }}
            onMouseEnter={e => (e.currentTarget.style.color = "#BE6C11")}
            onMouseLeave={e => (e.currentTarget.style.color = "#CFAC7F")}>
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </aside>

      {/* ── Mobile top bar ── */}
      <div className="lg:hidden sticky top-0 z-40 backdrop-blur h-13 flex items-center px-4 justify-between"
        style={{ background:"#1F3123", borderBottom:"1.5px solid rgba(207,172,127,0.20)" }}>
        <div className="flex items-center gap-2">
          <Logo className="w-7 h-7" />
          <span className="font-display font-bold text-base" style={{ color:"#F0DFC1" }}>
            TripChaos <span style={{ color:"#BE6C11" }}>AI</span>
          </span>
        </div>
        <button onClick={handleLogout} className="text-xs font-semibold flex items-center gap-1" style={{ color:"#CFAC7F" }}>
          <LogOut className="w-3.5 h-3.5" /> Out
        </button>
      </div>

      {/* ── Page content ── */}
      <main className="flex-1 overflow-y-auto pb-20 lg:pb-0">
        <Outlet />
      </main>

      {/* ── Mobile bottom nav ── */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5"
        style={{ background:"#1F3123", borderTop:"1.5px solid rgba(207,172,127,0.20)" }}>
        {NAV.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-bold transition ${isActive ? "" : ""}`
            }
            style={({ isActive }) => ({ color: isActive ? "#BE6C11" : "rgba(207,172,127,0.60)" })}>
            <Icon className="w-5 h-5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
