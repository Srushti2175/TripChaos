import type {
  PlanRequest,
  PlanResponse,
  Proposal,
  ReplanRequest,
  Trip,
  UploadResponse,
  WeatherResponse,
} from "./types";

const API_BASE = "/api";

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      detail = typeof err.detail === "string" ? err.detail : detail;
    } catch {
      const txt = await res.text();
      if (txt && txt.length < 200) detail = txt;
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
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
