import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, AlertCircle } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Logo, Backpacker, Plane, Compass } from "../components/Doodles";

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [showPw,   setShowPw]   = useState(false);
  const [error,    setError]    = useState<string | null>(null);
  const [busy,     setBusy]     = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setBusy(true);
    try { await login({ email, password }); navigate("/app/discover"); }
    catch (err) { setError(err instanceof Error ? err.message : "Login failed."); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen font-body flex" style={{ background:"#F0DFC1" }}>

      {/* ── Illustration panel ── */}
      <div className="hidden lg:flex flex-1 items-center justify-center p-12 relative overflow-hidden"
        style={{ background:"#1F3123", borderRight:"2px solid rgba(207,172,127,0.20)" }}>
        <Plane   className="absolute top-10  left-8   w-16 opacity-45 doodle-a" />
        <Compass className="absolute bottom-14 left-10 w-12 opacity-45 doodle-b" />
        <div className="text-center max-w-xs">
          <Backpacker className="w-32 mx-auto mb-6 doodle-b" />
          <h2 className="font-display font-bold text-2xl mb-2" style={{ color:"#F0DFC1" }}>Welcome back, traveler!</h2>
          <p className="text-sm" style={{ color:"#CFAC7F" }}>Your adventures are waiting. Log in to continue planning.</p>
        </div>
      </div>

      {/* ── Form panel ── */}
      <div className="flex-1 flex flex-col justify-center px-6 sm:px-10 lg:px-16 py-10">
        <div className="max-w-sm w-full mx-auto">
          <Link to="/" className="flex items-center gap-2 mb-8">
            <Logo className="w-9 h-9" />
            <span className="font-display font-bold text-xl" style={{ color:"#1F3123" }}>
              TripChaos <span style={{ color:"#BE6C11" }}>AI</span>
            </span>
          </Link>

          <h1 className="font-display font-bold text-3xl mb-1" style={{ color:"#1F3123" }}>Log in</h1>
          <p className="text-sm mb-6" style={{ color:"rgba(31,49,35,0.60)" }}>Sign in to your travel account</p>

          {error && (
            <div className="mb-5 flex items-center gap-2 text-xs rounded-2xl px-4 py-3"
              style={{ background:"rgba(190,108,17,0.12)", border:"2px solid rgba(190,108,17,0.35)", color:"#BE6C11" }}>
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          <div className="mb-5 text-xs rounded-2xl px-4 py-3"
            style={{ background:"rgba(31,49,35,0.06)", border:"1px solid rgba(207,172,127,0.45)", color:"rgba(31,49,35,0.70)" }}>
            <span className="font-bold">Demo login:</span>{" "}
            <span style={{ color:"#BE6C11" }}>demo@tripchaos.app</span> /{" "}
            <span style={{ color:"#BE6C11" }}>demo1234</span>
            <button type="button"
              onClick={() => { setEmail("demo@tripchaos.app"); setPassword("demo1234"); }}
              className="ml-2 font-bold underline underline-offset-2"
              style={{ color:"#BE6C11" }}>
              Use demo account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="label">Email</label>
              <input type="email" required value={email} onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com" className="input" />
            </div>
            <div className="space-y-1.5">
              <label className="label">Password</label>
              <div className="relative">
                <input type={showPw ? "text" : "password"} required value={password}
                  onChange={e => setPassword(e.target.value)} placeholder="••••••••" className="input pr-10" />
                <button type="button" onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2"
                  style={{ color:"rgba(31,49,35,0.45)" }}>
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={busy} className="btn-primary w-full py-3">
              {busy ? "Signing in…" : "🗺️ Let's Go!"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm" style={{ color:"rgba(31,49,35,0.60)" }}>
            New traveler?{" "}
            <Link to="/signup" className="font-bold" style={{ color:"#BE6C11" }}>Create a free account</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
