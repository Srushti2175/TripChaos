import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import "./index.css";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { LandingPage }   from "./pages/LandingPage";
import { LoginPage }     from "./pages/LoginPage";
import { SignupPage }    from "./pages/SignupPage";
import { AppShell }      from "./pages/AppShell";
import { DiscoverPage }  from "./pages/DiscoverPage";
import { PlannerPage }   from "./pages/PlannerPage";
import { MyTripsPage }   from "./pages/MyTripsPage";
import { ReplanPage }    from "./pages/ReplanPage";
import { SettingsPage }  from "./pages/SettingsPage";

function Spinner() {
  return (
    <div className="min-h-screen bg-cream-200 flex items-center justify-center">
      <div className="w-10 h-10 rounded-full border-4 border-terra-DEFAULT/30 border-t-terra-DEFAULT animate-spin" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <Spinner />;
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <Spinner />;
  return isAuthenticated ? <Navigate to="/app/discover" replace /> : <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login"  element={<PublicRoute><LoginPage  /></PublicRoute>} />
      <Route path="/signup" element={<PublicRoute><SignupPage /></PublicRoute>} />

      {/* Authenticated app — nested under AppShell */}
      <Route path="/app" element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
        <Route index element={<Navigate to="discover" replace />} />
        <Route path="discover"  element={<DiscoverPage />} />
        <Route path="plan"      element={<PlannerPage  />} />
        <Route path="trips"     element={<MyTripsPage  />} />
        <Route path="replan"    element={<ReplanPage   />} />
        <Route path="settings"  element={<SettingsPage />} />
      </Route>

      {/* Legacy /app redirect */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
