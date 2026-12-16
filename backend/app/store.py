
from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from typing import Optional

from backend.app.db import get_database
from backend.app.schemas import Proposal, Trip


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Store:
    """MongoDB-backed store for trips, proposals, and tool/API cache."""

    def __init__(
        self,
        db_name: Optional[str] = None,
        db_path: Optional[str] = None,  # legacy SQLite arg, ignored
    ) -> None:
        self._db = get_database(db_name)
        self._trips = self._db["trips"]
        self._proposals = self._db["proposals"]
        self._kv = self._db["kv_cache"]
        self._trips.create_index([("saved_at", -1)])
        self._trips.create_index("destination")
        self._proposals.create_index("trip_id")

    # ── Trips ──────────────────────────────────────────────────────────────

    def save_trip(self, trip: Trip) -> None:
        payload = trip.model_dump_json()
        self._trips.update_one(
            {"_id": trip.trip_id},
            {
                "$set": {
                    "destination": trip.destination,
                    "version": trip.version,
                    "data": payload,
                    "saved_at": _utcnow(),
                }
            },
            upsert=True,
        )

    def get_trip(self, trip_id: str) -> Optional[Trip]:
        doc = self._trips.find_one({"_id": trip_id}, {"data": 1})
        if doc is None:
            return None
        return Trip.model_validate_json(doc["data"])

    def list_trips(self) -> list[Trip]:
        docs = self._trips.find({}, {"data": 1}).sort("saved_at", -1)
        return [Trip.model_validate_json(d["data"]) for d in docs]

    def delete_trip(self, trip_id: str) -> bool:
        res = self._trips.delete_one({"_id": trip_id})
        return res.deleted_count > 0

    # ── Proposals ──────────────────────────────────────────────────────────

    def save_proposal(self, proposal: Proposal) -> None:
        payload = proposal.model_dump_json()
        self._proposals.update_one(
            {"_id": proposal.proposal_id},
            {
                "$set": {
                    "trip_id": proposal.trip_id,
                    "status": proposal.status,
                    "data": payload,
                }
            },
            upsert=True,
        )

    def get_proposal(self, proposal_id: str) -> Optional[Proposal]:
        doc = self._proposals.find_one({"_id": proposal_id}, {"data": 1})
        if doc is None:
            return None
        return Proposal.model_validate_json(doc["data"])

    # ── Generic TTL cache (tool/API responses) ─────────────────────────────

    def get_cache(self, cache_key: str) -> Optional[str]:
        doc = self._kv.find_one({"_id": cache_key})
        if doc is None:
            return None

        expires_at = doc["expires_at"]

        # MongoDB returns naive datetimes in UTC by default.
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)

        if expires_at <= _utcnow():
            self._kv.delete_one({"_id": cache_key})
            return None

        return str(doc["value"])

    def set_cache(
        self,
        cache_key: str,
        namespace: str,
        value: str,
        ttl_seconds: int = 86400,
    ) -> None:
        self._kv.update_one(
            {"_id": cache_key},
            {
                "$set": {
                    "namespace": namespace,
                    "value": value,
                    "expires_at": datetime.fromtimestamp(
                        time.time() + ttl_seconds, tz=timezone.utc
                    ),
                }
            },
            upsert=True,
        )

    def get_cache_json(self, cache_key: str) -> Optional[object]:
        raw = self.get_cache(cache_key)
        return json.loads(raw) if raw is not None else None

    def set_cache_json(
        self,
        cache_key: str,
        namespace: str,
        obj: object,
        ttl_seconds: int = 86400,
    ) -> None:
        self.set_cache(
            cache_key,
            namespace,
            json.dumps(obj),
            ttl_seconds=ttl_seconds,
        )


_store: Optional[Store] = None


def get_store() -> Store:
    global _store
    if _store is None:
        _store = Store()
    return _store
