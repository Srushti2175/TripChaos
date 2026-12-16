from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import get_settings
from backend.app.routes.auth import router as auth_router
from backend.app.routes.journey import router as journey_router
from backend.app.routes.plan import router as plan_router
from backend.app.routes.replan import router as replan_router
from backend.app.routes.trips import router as trips_router
from backend.app.routes.upload import router as upload_router
from backend.app.routes.weather import router as weather_router

settings = get_settings()

app = FastAPI(
    title="TripChaos AI",
    description="Multimodal GenAI travel planner with minimal-diff disruption replanning.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup_event():
    """Initialize database indexes and connections on startup."""
    from backend.app.db import get_client
    from backend.app.auth import _users_coll, _tokens_coll, _ensure_demo_user
    
    # Warm up MongoDB connection
    get_client().admin.command("ping")
    
    # Pre-create indexes (cached for subsequent requests)
    _users_coll()
    _tokens_coll()
    
    # Pre-warm demo user cache
    _ensure_demo_user()


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "model": settings.llm_model}


app.include_router(auth_router)
app.include_router(journey_router)
app.include_router(plan_router)
app.include_router(replan_router)
app.include_router(trips_router)
app.include_router(upload_router)
app.include_router(weather_router)
