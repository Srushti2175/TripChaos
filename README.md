# TripChaos AI

**TripChaos AI** is a full-stack, multimodal GenAI travel planner with deterministic itinerary validation and **minimal-diff disruption replanning**. When travel plans go sideways (delayed flights, rainstorms, closed attractions, or slashed budgets), TripChaos AI identifies only the affected non-fixed activities, fetches live weather and geocoding data, and proposes the smallest possible fix—while keeping fixed bookings (like tickets) and unaffected plans untouched.

---

## Table of Contents

- [What Has Been Built So Far](#what-has-been-built-so-far)
  - [1. AI Planning & Journey Generation](#1-ai-planning--journey-generation)
  - [2. Minimal-Diff Disruption Replanner](#2-minimal-diff-disruption-replanner)
  - [3. Multimodal Upload (Tickets & Photos)](#3-multimodal-upload-tickets--photos)
  - [4. Deterministic Validation Engine](#4-deterministic-validation-engine)
  - [5. Real External Tools & Simulated Transport](#5-real-external-tools--simulated-transport)
  - [6. Persistence & Authentication (MongoDB)](#6-persistence--authentication-mongodb)
  - [7. Frontend Web Application](#7-frontend-web-application)
  - [8. Known Limitations & Work in Progress](#8-known-limitations--work-in-progress)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [How to Run the Project](#how-to-run-the-project)
  - [Prerequisites](#prerequisites)
  - [1. Start MongoDB](#1-start-mongodb)
  - [2. Configure & Run the Backend](#2-configure--run-the-backend)
  - [3. Run the Frontend](#3-run-the-frontend)
  - [4. Demo Login & Exploring the App](#4-demo-login--exploring-the-app)
- [Running Tests](#running-tests)
- [API Endpoints Summary](#api-endpoints-summary)

---

## What Has Been Built So Far

### 1. AI Planning & Journey Generation
- **Free-Text Trip Planner (`POST /api/plan`, `backend/app/services/planner.py`)**:
  - Extracts structured trip parameters (`destination`, `num_days` 1–10, `budget_total`, `currency`, `travelers`, `start_date`, `interests`, `pace`, `travel_mode`, `food_pref`) from natural language using structured JSON-schema output (`LLMExtractedPlanParams`).
  - Geocodes the destination via OpenStreetMap Nominatim.
  - Runs an AI tool-calling loop (`generate_with_tools`, up to 10 steps) with access to `geocode_place`, `get_weather_forecast`, `estimate_travel_time`, and `search_places`.
  - Resolves any missing activity coordinates via Nominatim, validates the resulting itinerary, runs an automatic LLM repair round (`planner_repair.md`) if validation errors remain, and saves the trip to MongoDB.
- **End-to-End Source → Destination Journey Planner (`POST /api/journey`, `backend/app/services/journey.py`)**:
  - Geocodes both `source` and `destination` and computes route distance, estimated travel time, and recommended intermediate stopovers.
  - Generates the day-by-day itinerary via `plan_trip` and attaches source/destination coordinates to the saved `Trip`.
  - Generates a 5-category AI **Budget Breakdown** (`Transport`, `Hotels`, `Food`, `Activities`, `Miscellaneous`) with over-budget detection and 3 cheaper alternatives.
  - Generates 4 AI **Hotel Suggestions** tailored to check-in/out dates, traveler count, and ~35% of the total budget, including area, amenities, and approximate coordinates.

### 2. Minimal-Diff Disruption Replanner
- **Disruption Classification & Impact Analysis (`POST /api/replan`, `backend/app/services/replanner.py`)**:
  - Accepts either a structured `DisruptionEvent` (`flight_delayed`, `train_cancelled`, `rain`, `attraction_closed`, `budget_exceeded`, `other`) or a free-text message (classified at `temperature=0.0` using `backend/prompts/classifier.md`).
  - Deterministically identifies **only** the affected activity IDs (`find_affected`):
    - **`fixed=True` invariant**: Anchored items (e.g., uploaded tickets) are never modified or removed.
    - **`rain`**: Cross-checks Open-Meteo weather when coordinates are available and flags outdoor non-transport/non-rest activities.
    - **`flight_delayed` / `train_cancelled`**: Flags affected transport items and later colliding activities.
    - **`attraction_closed`**: Matches the closed venue and its slot-local transport.
    - **`budget_exceeded`**: Ranks non-fixed paid future activities by lowest value-per-cost ratio until within `new_budget`.
- **Constrained Replanning & Approval Workflow**:
  - Runs a tool-calling agent (`REPLANNER_TOOLS`, up to 6 steps) restricted to replacing/removing only `affected_ids`.
  - Geocodes replacement venues, runs `validate_partial` (asserting all unaffected activities remain byte-for-byte identical) with 1 repair round if needed, and records a full tool execution `trace`.
  - Returns a pending `Proposal` containing per-activity `changes` (`kept`, `modified`, `removed`, `added`), `kept_ratio` stats, and validation results.
  - Users can **Approve** (`POST /api/proposals/{proposal_id}/approve`, bumping `trip.version` and persisting the updated trip) or **Reject** (`POST /api/proposals/{proposal_id}/reject`).

### 3. Multimodal Upload (Tickets & Photos)
- **Media Upload & Gap Insertion (`POST /api/upload`, `backend/app/services/vision.py`)**:
  - Accepts `PNG`, `JPEG`, `WebP`, and `PDF` files up to **8 MB**.
  - Extracts text from up to 3 pages of PDF tickets using `pypdf` (with embedded image fallback for scanned PDFs).
  - Classifies the upload (`place_photo`, `screenshot`, `ticket`, `other`), extracts place/ticket metadata and suggested activity details, geocodes the venue, and finds the best open schedule gap (`_find_best_gap`) nearest existing stops without moving existing activities.
  - Marks `ticket` uploads as `fixed=True` anchors, warns if the venue is >50 km from the trip destination, validates, bumps `trip.version`, and saves.

### 4. Deterministic Validation Engine
- Implemented in `backend/app/services/validator.py` (`validate_trip` and `validate_partial`), emitting stable issue codes and severities (`error` / `warning`):
  - `SCHEMA` — Day count match, activity day consistency, non-negative costs, valid `HH:MM` times, and partial-replan immutability of unaffected items.
  - `TIME_ORDER` — `end_time > start_time` and no overlapping consecutive activities.
  - `DAY_WINDOW` — Activities must fall within `07:00–23:00`.
  - `DAILY_LIMIT` — Maximum 12 hours (`720` min) of active time per day.
  - `TRAVEL_FEASIBILITY` — Minimum gap between consecutive non-transport stops based on haversine distance (`walk`: 5 km/h, `transit`: 20 km/h, `drive`: 30 km/h, plus 10 min overhead).
  - `OPENING_HOURS` — Activities scheduled within `opens–closes` when provided.
  - `BUDGET` — Error if total activity cost exceeds `budget_total`; warning if above 90%.
  - `COORDS` — Warning if an activity lacks `lat`/`lon`.
  - `MEALS` — Warning if a day with 3+ activities has fewer than 2 `food` items.

### 5. Real External Tools & Simulated Transport
- **Geocoding (`backend/app/services/tools/geocode.py`)**: Live **OpenStreetMap Nominatim** API with an async `1.05s` rate limiter, 8s timeout, and 7-day MongoDB TTL caching (`kv_cache`).
- **Weather (`backend/app/services/tools/weather.py`, `GET /api/weather`)**: Live **Open-Meteo** Forecast API (within 16 days) and Archive API ("typical weather" beyond 16 days), cached in MongoDB for 30 minutes.
- **Places Search (`backend/app/services/tools/places.py`)**: AI venue suggestions filtered via Nominatim to within `8 km` of the reference coordinates.
- **Flight & Train Status (`backend/app/services/tools/flights.py`)**: Deterministic **simulated** status checks (`check_flight_status`, `check_train_status`) returning `"on_time"`, `"delayed"`, or `"cancelled"` (`simulated: true`).

### 6. Persistence & Authentication (MongoDB)
- **LLM Client (`backend/app/services/llm.py`)**: Uses the OpenAI Python SDK pointed at xAI Grok (`https://api.x.ai/v1`, configured via `XAI_API_KEY` and `LLM_MODEL`), with exponential backoff on transient errors (`429`, `500`, `502`, `503`, `504`) and local JSON caching under `./.llm_cache` for deterministic calls (`temperature <= 0.2`).
- **MongoDB Store (`backend/app/db.py`, `backend/app/store.py`)**: Migrated from SQLite to MongoDB (`pymongo`) with collections for `trips`, `proposals`, and TTL-backed `kv_cache`.
- **Auth (`backend/app/auth.py`, `backend/app/routes/auth.py`)**: Email/password signup, login, and bearer token verification (`/api/auth/signup`, `/api/auth/login`, `/api/auth/me`) backed by MongoDB `users` and `tokens` collections, plus an auto-seeded demo account (`demo@tripchaos.app` / `demo1234`).

### 7. Frontend Web Application
- Built with **React 18**, **TypeScript**, **Vite**, **Tailwind CSS**, and **React Leaflet** using a custom warm travel aesthetic (`#F0DFC1` parchment, `#1F3123` forest, `#BE6C11` amber, `#CFAC7F` tan) and custom SVG illustrations (`frontend/src/components/Doodles.tsx`):
  - **Public Pages**:
    - `/` (`LandingPage.tsx`): Hero section, 4-step walkthrough, feature cards, and CTAs.
    - `/login` & `/signup` (`LoginPage.tsx`, `SignupPage.tsx`): Auth forms with password strength checklist and one-click demo account fill.
  - **Authenticated App Shell (`/app`, `AppShell.tsx`)**: Responsive desktop sidebar & mobile bottom navigation:
    - `/app/discover` (`DiscoverPage.tsx`): Personalized greeting, Travel Moods, and Popular Destinations shortcuts.
    - `/app/plan` (`PlannerPage.tsx`): 6-tab workspace:
      1. **Journey**: Source, destination, dates, travelers, budget/currency, transport mode, pace, food preference, and interests.
      2. **Itinerary**: Day-by-day `TimelinePanel` with live Open-Meteo weather badges, budget bar, validation alerts, AI chat modification bar, embedded `DisruptionPanel`, and sticky side-by-side `TripMap`.
      3. **Map**: Full-height interactive Leaflet map with color-coded numbered pins and route polylines.
      4. **Budget**: Total vs. estimated spend comparison, category breakdown bars, and cheaper alternatives.
      5. **Hotels**: Hotel cards with estimated nightly/total prices, ratings, and amenities.
      6. **Discover**: Drag-and-drop / file picker for uploading landmark photos, screenshots, or PDF tickets into the active trip.
    - `/app/trips` (`MyTripsPage.tsx`): Saved trips grid with cost/budget indicators and delete support.
    - `/app/replan` (`ReplanPage.tsx`): Standalone disruption simulator (Flight delay, Rain, Place closed, Over budget, or free-text prompt) with diff cards, kept/changed stats, validation badges, approve/reject actions, and change history.
    - `/app/settings` (`SettingsPage.tsx`): Account profile view and sign-out.
  - **Voice Input (`VoiceInput.tsx`)**: Browser Web Speech API (`en-IN`) dictation support in `ChatPanel.tsx`.

### 8. Known Limitations & Work in Progress
- **Image Vision Model Support**: In `backend/app/services/llm.py`, `generate_structured` currently ignores the `images` parameter (noted in code as awaiting a vision-capable Grok model). Text-based PDF ticket uploads work via `pypdf` text extraction, whereas raw image uploads (`png`/`jpeg`/`webp`) rely on the optional `note` text until vision input forwarding is wired up.
- **UI/Docstring Naming**: Some frontend labels and older code comments still reference "Gemini 2.5" / "Gemini" from the initial commit, while the active backend LLM configuration uses xAI Grok (`XAI_API_KEY`, `LLM_MODEL=grok-beta`).
- **Planned Two-Step Planner Spec (`.kiro/specs/plan-trip-two-step/requirements.md`)**: A specification has been drafted for a two-step map-first `/app/plan` flow (dedicated geocode endpoint + `#5ba9d4` sky-blue global background), which is not yet implemented in `PlannerPage.tsx` or `index.css`.
- **Auth & Security Scope**: Trip/plan/replan endpoints are currently shared across the MongoDB database without per-user filtering or `Authorization` header enforcement on `/api/trips`, `/api/plan`, `/api/journey`, `/api/replan`, and `/api/upload`; passwords currently use SHA-256 hashing (`backend/app/auth.py` notes `bcrypt` should be used for production).
- **Simulated Transport**: Flight and train statuses are deterministically simulated (`backend/app/services/tools/flights.py`).

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend** | Python 3.12, FastAPI, Uvicorn, Pydantic v2, `pydantic-settings`, `httpx`, `pypdf` |
| **AI / LLM** | OpenAI Python SDK configured for **xAI Grok** (`https://api.x.ai/v1`), JSON Schema structured outputs, function tool calling |
| **Database & Cache** | MongoDB (`pymongo`) for trips/proposals/auth/TTL tool cache + file-based `.llm_cache` |
| **External APIs** | Open-Meteo (forecast & historical weather), OpenStreetMap Nominatim (geocoding) |
| **Frontend** | React 18, TypeScript, Vite 6, React Router v6, Tailwind CSS, Lucide Icons, Leaflet / React-Leaflet |
| **Testing** | `pytest`, `pytest-asyncio`, FastAPI `TestClient` |

---

## Project Structure

```text
TripChaos/
├── pyproject.toml                  # Pytest configuration (pythonpath, asyncio, markers)
├── contract/
│   └── example_trip.json           # Canonical valid 3-day Kyoto Trip fixture
├── .kiro/specs/
│   └── plan-trip-two-step/         # Draft spec for two-step map-first planner UI
├── backend/
│   ├── .env.example                # Environment variable template
│   ├── requirements.txt            # Python dependencies
│   ├── prompts/                    # Markdown prompt templates for LLM stages
│   ├── tests/
│   │   ├── test_core.py            # Contract, validator, travel, LLM wrapper & live API tests
│   │   ├── test_replan.py          # Disruption classifier & minimal-diff replanner tests
│   │   └── test_vision.py          # Media upload validation & insertion tests
│   └── app/
│       ├── main.py                 # FastAPI app, CORS, startup DB index warmup, router mounting
│       ├── config.py               # Pydantic settings reading backend/.env
│       ├── db.py                   # MongoDB client & database helpers
│       ├── store.py                # MongoDB Store (trips, proposals, TTL kv_cache)
│       ├── auth.py                 # User/token MongoDB models & demo user seeding
│       ├── schemas.py              # API & LLM-facing Pydantic models
│       ├── routes/
│       │   ├── auth.py             # /api/auth/signup, /login, /me
│       │   ├── journey.py          # POST /api/journey
│       │   ├── plan.py             # POST /api/plan
│       │   ├── replan.py           # POST /api/replan, /proposals/{id}/approve|reject
│       │   ├── trips.py            # GET/DELETE /api/trips
│       │   ├── upload.py           # POST /api/upload
│       │   └── weather.py          # GET /api/weather
│       └── services/
│           ├── llm.py              # Grok structured output + tool-calling loop + disk cache
│           ├── planner.py          # Single-destination itinerary planner
│           ├── journey.py          # End-to-end journey, route, budget & hotel planner
│           ├── replanner.py        # Minimal-diff disruption replanner
│           ├── validator.py        # Deterministic trip & partial-diff validator
│           ├── vision.py           # PDF/image upload analysis & gap insertion
│           └── tools/
│               ├── definitions.py  # Tool schemas/wrappers exposed to LLM
│               ├── geocode.py      # Nominatim geocoder (rate-limited + cached)
│               ├── weather.py      # Open-Meteo forecast & archive client
│               ├── places.py       # Nearby alternative venue search
│               ├── travel.py       # Haversine distance & travel time estimator
│               └── flights.py      # Simulated flight/train status & event helper
└── frontend/
    ├── package.json
    ├── vite.config.ts              # Proxies /api -> http://127.0.0.1:8000
    ├── tailwind.config.js
    └── src/
        ├── main.tsx                # Router & AuthProvider setup
        ├── api.ts                  # Typed fetch wrappers for all /api/* endpoints
        ├── types.ts                # TypeScript interfaces matching backend schemas
        ├── index.css               # Design tokens, Tailwind layers & Leaflet styles
        ├── contexts/
        │   └── AuthContext.tsx     # Session state backed by localStorage
        ├── pages/
        │   ├── LandingPage.tsx     # Public landing page (/)
        │   ├── LoginPage.tsx       # Login page (/login)
        │   ├── SignupPage.tsx      # Signup page (/signup)
        │   ├── AppShell.tsx        # Authenticated navigation shell (/app/*)
        │   ├── DiscoverPage.tsx    # Moods & popular destinations (/app/discover)
        │   ├── PlannerPage.tsx     # 6-tab AI journey planner (/app/plan)
        │   ├── MyTripsPage.tsx     # Saved trips manager (/app/trips)
        │   ├── ReplanPage.tsx      # Disruption replanner (/app/replan)
        │   └── SettingsPage.tsx    # Profile & app info (/app/settings)
        └── components/
            ├── ChatPanel.tsx       # Conversational trip & upload panel
            ├── DisruptionPanel.tsx # Disruption simulator, diff viewer & approve/reject
            ├── TimelinePanel.tsx   # Day-by-day activity & weather timeline
            ├── TripMap.tsx         # Interactive Leaflet map with day/proposal layers
            ├── VoiceInput.tsx      # Web Speech API voice input button
            └── Doodles.tsx         # Custom travel SVG illustrations & icons
```

---

## How to Run the Project

### Prerequisites
- **Python 3.10+** (developed with Python 3.12)
- **Node.js 18+** and **npm** (developed with Node v22)
- **MongoDB** running locally (default `mongodb://127.0.0.1:27017`) or a reachable MongoDB URI
- **xAI API Key** for Grok (`XAI_API_KEY`) from [xAI Console](https://console.x.ai/team/default/api-keys)

### 1. Start MongoDB
Make sure your local MongoDB service is running on `127.0.0.1:27017` before starting the backend (on startup, FastAPI pings MongoDB and ensures user/token indexes exist).

### 2. Configure & Run the Backend

All backend commands should be run from inside the `TripChaos/` directory so Python resolves `backend.*` imports and loads `backend/.env`.

```bash
cd TripChaos

# 1. Create and activate a virtual environment
python -m venv .venv
# Windows (PowerShell):
.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

# 2. Install Python dependencies
pip install -r backend/requirements.txt

# 3. Create backend/.env from the example file
# Windows (PowerShell):
Copy-Item backend\.env.example backend\.env
# macOS / Linux:
# cp backend/.env.example backend/.env
```

Edit `backend/.env` and set your `XAI_API_KEY` (and adjust `MONGODB_URI` or `LLM_MODEL` if needed):

```env
XAI_API_KEY=your_actual_xai_api_key
LLM_MODEL=grok-beta
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=tripchaos
DEMO_EMAIL=demo@tripchaos.app
DEMO_PASSWORD=demo1234
NOMINATIM_USER_AGENT=TripChaosAI/1.0 (contact@tripchaos.example)
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Start the FastAPI server:

```bash
uvicorn backend.app.main:app --reload --port 8000
```

- Health check: `http://127.0.0.1:8000/api/health`
- Interactive API docs (Swagger UI): `http://127.0.0.1:8000/docs`

### 3. Run the Frontend

Open a second terminal:

```bash
cd TripChaos/frontend
npm install
npm run dev
```

The Vite dev server starts at `http://localhost:5173` and automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

To create a production frontend build:

```bash
npm run build
```

### 4. Demo Login & Exploring the App
1. Open `http://localhost:5173` in your browser.
2. Click **Log in** and click **Use demo account** (or enter `demo@tripchaos.app` / `demo1234`), or create a new account on `/signup`.
3. Navigate to **Plan Trip** (`/app/plan`) to enter a source, destination, dates, budget, and preferences and generate a full itinerary, route summary, map, budget breakdown, and hotel suggestions.
4. Switch to **Replan** (`/app/replan`) or the embedded Disruption Replanner inside your itinerary to simulate a flight delay, rainstorm, closed attraction, or budget cut and review/approve the minimal-diff proposal.

---

## Running Tests

Tests are located in `backend/tests/` and configured via `pyproject.toml`. Ensure MongoDB is running locally (tests create isolated temporary database names such as `test_vision_<uuid>`).

From inside `TripChaos/`:

```bash
# Run offline unit and mocked integration tests (skipping live HTTP API tests)
pytest -m "not live"

# Run the full test suite (includes live Open-Meteo & Nominatim HTTP calls)
pytest
```

---

## API Endpoints Summary

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Service health check and active LLM model |
| `POST` | `/api/auth/signup` | Create user account and return bearer token |
| `POST` | `/api/auth/login` | Authenticate user (supports demo account) |
| `GET` | `/api/auth/me` | Fetch current user from `Authorization: Bearer <token>` |
| `POST` | `/api/plan` | Generate a 1–10 day itinerary from natural language / params |
| `POST` | `/api/journey` | Full source → destination plan (itinerary, route, budget, hotels) |
| `GET` | `/api/trips` | List saved trips |
| `GET` | `/api/trips/{trip_id}` | Retrieve a single trip |
| `DELETE` | `/api/trips/{trip_id}` | Delete a trip |
| `POST` | `/api/replan` | Generate a minimal-diff disruption replan `Proposal` |
| `POST` | `/api/proposals/{proposal_id}/approve` | Approve proposal, bump `trip.version`, and save trip |
| `POST` | `/api/proposals/{proposal_id}/reject` | Reject a proposal |
| `POST` | `/api/upload` | Upload photo/screenshot/PDF ticket (`multipart/form-data`) and insert into trip |
| `GET` | `/api/weather` | Fetch Open-Meteo daily forecast or archive weather (`lat`, `lon`, `start`, `days`) |
