"""MongoDB connection helpers (local single-node for now)."""

from __future__ import annotations

from typing import Optional

from pymongo import MongoClient

from backend.app.config import get_settings

_client: Optional[MongoClient] = None


def get_client() -> MongoClient:
    """Return a process-wide MongoClient connected to the configured URI."""
    global _client
    if _client is None:
        settings = get_settings()
        _client = MongoClient(
            settings.mongodb_uri,
            serverSelectionTimeoutMS=5000,
            appname="TripChaosAI",
        )
    return _client


def get_database(db_name: Optional[str] = None):
    """Return the application database (or an explicitly named one, for tests)."""
    settings = get_settings()
    return get_client()[db_name or settings.mongodb_db]
