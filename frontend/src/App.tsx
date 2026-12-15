import { useCallback, useEffect, useState } from "react";
import { Compass, Map as MapIcon, MessageSquare, ListChecks, RefreshCw } from "lucide-react";
import {
  approveProposal,
  createReplanProposal,
  deleteTrip,
  getWeather,
  listTrips,
  planTrip,
  rejectProposal,
  uploadMedia,
} from "./api";
import { ChatPanel } from "./components/ChatPanel";
import {
  DisruptionPanel,
  type ChangeHistoryItem,
} from "./components/DisruptionPanel";
import { TimelinePanel } from "./components/TimelinePanel";
import { TripMap } from "./components/TripMap";
import type {
  DisruptionEvent,
  Issue,
  Proposal,
  Trip,
  UploadResponse,
  WeatherDay,
} from "./types";

type MobileTab = "chat" | "plan" | "map";

export default function App() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | "all">("all");
  const [mobileTab, setMobileTab] = useState<MobileTab>("chat");

  const [loadingPlan, setLoadingPlan] = useState(false);
  const [loadingReplan, setLoadingReplan] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);

  const [assumptions, setAssumptions] = useState<string[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [weatherDays, setWeatherDays] = useState<WeatherDay[]>([]);
  const [lastUpload, setLastUpload] = useState<UploadResponse | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [history, setHistory] = useState<ChangeHistoryItem[]>([]);
  const [focusedActivityId, setFocusedActivityId] = useState<string | null>(null);
  const [justApproved, setJustApproved] = useState(false);

  const loadTrips = useCallback(async () => {
    try {
      const data = await listTrips();
      setTrips(data);
      if (data.length > 0 && !activeTrip) {
        setActiveTrip(data[0]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load saved trips.");
      setRetryAction(() => () => void loadTrips());
    }
  }, [activeTrip]);

  useEffect(() => {
    void loadTrips();
  }, [loadTrips]);

  useEffect(() => {
    if (!activeTrip) {
      setWeatherDays([]);
      return;
    }
    const firstGeo = activeTrip.days
      .flatMap((d) => d.items)
      .find((a) => a.lat != null && a.lon != null);
    if (firstGeo && firstGeo.lat != null && firstGeo.lon != null) {
      getWeather(
        firstGeo.lat,
        firstGeo.lon,
        activeTrip.start_date,
        activeTrip.num_days
      )
        .then((w) => setWeatherDays(w.days))
        .catch(() => setWeatherDays([]));
    }
  }, [activeTrip]);

  const handlePlanMessage = async (message: string) => {
    setLoadingPlan(true);
    setErrorMsg(null);
    setRetryAction(null);
    setProposal(null);
    setLastUpload(null);
    try {
      const res = await planTrip({ message });
      setActiveTrip(res.trip);
      setTrips((prev) => [
        res.trip,
        ...prev.filter((t) => t.trip_id !== res.trip.trip_id),
      ]);
      setAssumptions(res.assumptions);
      setIssues(res.issues);
      setSelectedDay("all");
      setMobileTab("plan");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate trip.");
      setRetryAction(() => () => void handlePlanMessage(message));
    } finally {
      setLoadingPlan(false);
    }
  };

  const handleUploadFile = async (file: File, note: string) => {
    if (!activeTrip) return;
    setLoadingPlan(true);
    setErrorMsg(null);
    setRetryAction(null);
    try {
      const res = await uploadMedia(file, activeTrip.trip_id, note);
      setLastUpload(res);
      setActiveTrip(res.trip);
      setTrips((prev) =>
        prev.map((t) => (t.trip_id === res.trip.trip_id ? res.trip : t))
      );
      setIssues(res.issues);
      setMobileTab("plan");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
      setRetryAction(() => () => void handleUploadFile(file, note));
    } finally {
      setLoadingPlan(false);
    }
  };

  const handleDeleteTrip = async (tripId: string) => {
    try {
      await deleteTrip(tripId);
      const rem = trips.filter((t) => t.trip_id !== tripId);
      setTrips(rem);
      if (activeTrip?.trip_id === tripId) {
        setActiveTrip(rem[0] ?? null);
        setProposal(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete trip.");
    }
  };

  const handleTriggerReplan = async (
    event?: DisruptionEvent,
    message?: string
  ) => {
    if (!activeTrip) return;
    setLoadingReplan(true);
    setErrorMsg(null);
    setRetryAction(null);
    try {
      const prop = await createReplanProposal({
        trip_id: activeTrip.trip_id,
        event: event ?? null,
        message: message ?? null,
      });
      setProposal(prop);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Replanning failed.");
      setRetryAction(() => () => void handleTriggerReplan(event, message));
    } finally {
      setLoadingReplan(false);
    }
  };

  const handleApprove = async () => {
    if (!proposal) return;
    setErrorMsg(null);
    try {
      const updatedTrip = await approveProposal(proposal.proposal_id);
      setActiveTrip(updatedTrip);
      setTrips((prev) =>
        prev.map((t) => (t.trip_id === updatedTrip.trip_id ? updatedTrip : t))
      );
      setIssues(proposal.validation.issues);
      setHistory((prev) => [
        {
          version: updatedTrip.version,
          eventType: proposal.event.type,
          summary: proposal.explanation,
          status: "approved",
        },
        ...prev,
      ]);
      setProposal(null);
      setJustApproved(true);
      setTimeout(() => setJustApproved(false), 1200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Approval failed.");
    }
  };

  const handleReject = async () => {
    if (!proposal) return;
    setErrorMsg(null);
    try {
      await rejectProposal(proposal.proposal_id);
      setHistory((prev) => [
        {
          version: activeTrip?.version ?? 1,
          eventType: proposal.event.type,
          summary: proposal.explanation,
          status: "rejected",
        },
        ...prev,
      ]);
      setProposal(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Rejection failed.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur px-4 sm:px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-sky-500/20 text-sky-400">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight">
              TripChaos AI
            </h1>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Multimodal GenAI Travel Planner &amp; Minimal-Diff Replanner
            </p>
          </div>
        </div>
        <div className="text-[11px] text-slate-400 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700">
          Gemini · Open-Meteo · OSM
        </div>
      </header>

      {/* Mobile Tabs (< lg) */}
      <nav
        aria-label="Mobile view switcher"
        className="lg:hidden grid grid-cols-3 border-b border-slate-800 bg-slate-900"
      >
        {[
          { id: "chat" as MobileTab, label: "Chat", icon: MessageSquare },
          { id: "plan" as MobileTab, label: "Plan", icon: ListChecks },
          { id: "map" as MobileTab, label: "Map", icon: MapIcon },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobileTab(id)}
            className={`py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 border-b-2 transition ${
              mobileTab === id
                ? "border-sky-400 text-sky-300 bg-slate-950/50"
                : "border-transparent text-slate-400"
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Friendly Error Banner with Retry */}
      {errorMsg && (
        <div
          role="alert"
          className="mx-4 sm:mx-6 mt-3 p-3 rounded-xl bg-rose-950/70 border border-rose-700 text-rose-200 text-xs flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <div className="flex items-center gap-2 shrink-0">
            {retryAction && (
              <button
                type="button"
                onClick={retryAction}
                className="px-2.5 py-1 rounded-lg bg-rose-500 text-slate-950 font-semibold inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="underline text-rose-300"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Desktop 3-column layout / Mobile tabbed layout */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-6 max-w-[1680px] w-full mx-auto">
        <div
          className={`lg:col-span-3 ${
            mobileTab === "chat" ? "block" : "hidden lg:block"
          }`}
        >
          <ChatPanel
            trips={trips}
            activeTrip={activeTrip}
            loading={loadingPlan}
            assumptions={assumptions}
            issues={issues}
            lastUpload={lastUpload}
            onPlanMessage={handlePlanMessage}
            onUploadFile={handleUploadFile}
            onSelectTrip={(t) => {
              setActiveTrip(t);
              setProposal(null);
              setSelectedDay("all");
              setMobileTab("plan");
            }}
            onDeleteTrip={(id) => void handleDeleteTrip(id)}
          />
        </div>

        <div
          className={`lg:col-span-5 space-y-4 ${
            mobileTab === "plan" ? "block" : "hidden lg:block"
          }`}
        >
          <TimelinePanel
            trip={activeTrip}
            loading={loadingPlan}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            weatherDays={weatherDays}
            issues={issues}
            focusedActivityId={focusedActivityId}
            onSelectActivity={(id) => setFocusedActivityId(id)}
            justApproved={justApproved}
          />
          {activeTrip && (
            <DisruptionPanel
              trip={activeTrip}
              loading={loadingReplan}
              proposal={proposal}
              history={history}
              onTriggerReplan={handleTriggerReplan}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          )}
        </div>

        <div
          className={`lg:col-span-4 ${
            mobileTab === "map" ? "block" : "hidden lg:block"
          }`}
        >
          <div className="lg:sticky lg:top-4 h-[460px] lg:h-[calc(100vh-110px)]">
            <TripMap
              trip={activeTrip}
              selectedDay={selectedDay}
              proposal={proposal}
              focusedActivityId={focusedActivityId}
              onSelectActivity={(id) => setFocusedActivityId(id)}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
