import type {
  AuthResponse,
  JourneyPlanRequest,
  JourneyPlanResponse,
  LoginRequest,
  PlanRequest,
  PlanResponse,
  Proposal,
  ReplanRequest,
  SignupRequest,
  Trip,
  UploadResponse,
  User,
  WeatherResponse,
} from "./types";

const API_BASE = "/api";

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      // Read the body once as text, then try to parse as JSON.
      const txt = await res.text();
      try {
        const err = JSON.parse(txt);
        if (typeof err.detail === "string") detail = err.detail;
      } catch {
        if (txt && txt.length < 200) detail = txt;
      }
    } catch { /* ignore read errors */ }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function getHealth(): Promise<{ status: string; model: string }> {
  return handleJson<{ status: string; model: string }>(
    await fetch(`${API_BASE}/health`)
  );
}

export async function listTrips(): Promise<Trip[]> {
  return handleJson<Trip[]>(await fetch(`${API_BASE}/trips`));
}

export async function getTrip(tripId: string): Promise<Trip> {
  return handleJson<Trip>(await fetch(`${API_BASE}/trips/${tripId}`));
}

export async function planTrip(req: PlanRequest): Promise<PlanResponse> {
  return handleJson<PlanResponse>(
    await fetch(`${API_BASE}/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    })
  );
}

export async function deleteTrip(tripId: string): Promise<void> {
  await handleJson<{ deleted: boolean }>(
    await fetch(`${API_BASE}/trips/${tripId}`, { method: "DELETE" })
  );
}

export async function createReplanProposal(req: ReplanRequest): Promise<Proposal> {
  return handleJson<Proposal>(
    await fetch(`${API_BASE}/replan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    })
  );
}

export async function approveProposal(proposalId: string): Promise<Trip> {
  return handleJson<Trip>(
    await fetch(`${API_BASE}/proposals/${proposalId}/approve`, {
      method: "POST",
    })
  );
}

export async function rejectProposal(proposalId: string): Promise<Proposal> {
  return handleJson<Proposal>(
    await fetch(`${API_BASE}/proposals/${proposalId}/reject`, {
      method: "POST",
    })
  );
}

export async function uploadMedia(
  file: File,
  tripId: string,
  note = ""
): Promise<UploadResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("trip_id", tripId);
  form.append("note", note);
  return handleJson<UploadResponse>(
    await fetch(`${API_BASE}/upload`, { method: "POST", body: form })
  );
}

export async function getWeather(
  lat: number,
  lon: number,
  start: string,
  days: number
): Promise<WeatherResponse> {
  const qs = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    start,
    days: String(days),
  });
  return handleJson<WeatherResponse>(await fetch(`${API_BASE}/weather?${qs}`));
}

// Auth API calls
export async function login(req: LoginRequest): Promise<AuthResponse> {
  return handleJson<AuthResponse>(
    await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    })
  );
}

export async function signup(req: SignupRequest): Promise<AuthResponse> {
  return handleJson<AuthResponse>(
    await fetch(`${API_BASE}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    })
  );
}

export async function getCurrentUser(): Promise<{ user: User }> {
  return handleJson<{ user: User }>(
    await fetch(`${API_BASE}/auth/me`, {
      headers: getAuthHeaders(),
    })
  );
}

export function logout(): void {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

// ── Journey planner ────────────────────────────────────────────────────────

export async function planJourney(req: JourneyPlanRequest): Promise<JourneyPlanResponse> {
  return handleJson<JourneyPlanResponse>(
    await fetch(`${API_BASE}/journey`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    })
  );
}
