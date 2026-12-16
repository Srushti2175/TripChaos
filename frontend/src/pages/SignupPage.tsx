import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Logo, Backpacker, Suitcase, Map } from "../components/Doodles";

export function SignupPage() {
  const navigate = useNavigate();
  const { signup } = useAuth();
  const [name,     setName]     = useState("");
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [confirm,  setConfirm]  = useState("");
  const [showPw,   setShowPw]   = useState(false);
  const [error,    setError]    = useState<string | null>(null);
  const [busy,     setBusy]     = useState(false);

  const checks = [
    { ok: password.length >= 8, label: "8+ characters" },
    { ok: /[A-Z]/.test(password), label: "Uppercase" },
    { ok: /[a-z]/.test(password), label: "Lowercase" },
    { ok: /\d/.test(password),    label: "Number" },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    if (!checks.every(c => c.ok)) { setError("Password doesn't meet requirements."); return; }
    if (password !== confirm) { setError("Passwords don't match."); return; }
    setBusy(true);
    try { await signup({ name, email, password }); navigate("/app/discover"); }
    catch (err) { setError(err instanceof Error ? err.message : "Sign up failed."); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen font-body flex" style={{ background:"#F0DFC1" }}>

      {/* ── Form panel ── */}
      <div className="flex-1 flex flex-col justify-center px-6 sm:px-10 lg:px-16 py-10 overflow-y-auto">
        <div className="max-w-sm w-full mx-auto">
          <Link to="/" className="flex items-center gap-2 mb-8">
            <Logo className="w-9 h-9" />
            <span className="font-display font-bold text-xl" style={{ color:"#1F3123" }}>
              TripChaos <span style={{ color:"#BE6C11" }}>AI</span>
            </span>
          </Link>

          <h1 className="font-display font-bold text-3xl mb-1" style={{ color:"#1F3123" }}>Start your journey</h1>
          <p className="text-sm mb-6" style={{ color:"rgba(31,49,35,0.60)" }}>Create a free account — no card needed.</p>

          {error && (
            <div className="mb-5 flex items-center gap-2 text-xs rounded-2xl px-4 py-3"
              style={{ background:"rgba(190,108,17,0.12)", border:"2px solid rgba(190,108,17,0.35)", color:"#BE6C11" }}>
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="label">Full name</label>
              <input type="text" required value={name} onChange={e => setName(e.target.value)}
                placeholder="Your name" className="input" />
            </div>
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
              {password && (
                <div className="grid grid-cols-2 gap-1 pt-1">
                  {checks.map(c => (
                    <span key={c.label} className="flex items-center gap-1 text-[11px]"
                      style={{ color: c.ok ? "#1F3123" : "rgba(31,49,35,0.40)", fontWeight: c.ok ? 700 : 400 }}>
                      <CheckCircle2 className="w-3 h-3" style={{ color: c.ok ? "#BE6C11" : "rgba(31,49,35,0.30)" }} />
                      {c.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="label">Confirm password</label>
              <input type={showPw ? "text" : "password"} required value={confirm}
                onChange={e => setConfirm(e.target.value)} placeholder="••••••••" className="input" />
              {confirm && password !== confirm && (
                <p className="text-[11px]" style={{ color:"#BE6C11" }}>Passwords don't match</p>
              )}
            </div>
            <button type="submit" disabled={busy} className="btn-primary w-full py-3">
              {busy ? "Creating account…" : "🚀 Create My Account"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm" style={{ color:"rgba(31,49,35,0.60)" }}>
            Already have an account?{" "}
            <Link to="/login" className="font-bold" style={{ color:"#BE6C11" }}>Log in</Link>
          </p>
        </div>
      </div>

      {/* ── Illustration panel ── */}
      <div className="hidden lg:flex flex-1 items-center justify-center p-12 relative overflow-hidden"
        style={{ background:"#1F3123", borderLeft:"2px solid rgba(207,172,127,0.20)" }}>
        <Map      className="absolute top-10 right-8    w-16 opacity-40 doodle-a" />
        <Suitcase className="absolute bottom-10 left-8  w-14 opacity-40 doodle-b" />
        <div className="text-center max-w-xs">
          <Backpacker className="w-36 mx-auto mb-6 doodle-b" />
          <h2 className="font-display font-bold text-2xl mb-2" style={{ color:"#F0DFC1" }}>Adventure awaits!</h2>
          <p className="text-sm" style={{ color:"#CFAC7F" }}>Create your account and let AI plan your perfect trip in seconds.</p>
        </div>
      </div>
    </div>
  );
}
