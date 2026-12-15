from __future__ import annotations

import json
import sqlite3
import threading
import time
from typing import Optional

from backend.app.config import get_settings
from backend.app.schemas import Proposal, Trip


class Store:
    """SQLite + in-memory cache for trips, proposals, and tool/API cache."""

    def __init__(self, db_path: Optional[str] = None) -> None:
        self._db_path = db_path or get_settings().database_path
        self._lock = threading.Lock()
        self._trips: dict[str, Trip] = {}
        self._proposals: dict[str, Proposal] = {}
        self._kv: dict[str, tuple[float, str]] = {}
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self._db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS trips (
                    trip_id TEXT PRIMARY KEY,
                    destination TEXT NOT NULL,
                    version INTEGER NOT NULL,
                    data TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS proposals (
                    proposal_id TEXT PRIMARY KEY,
                    trip_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    data TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS kv_cache (
                    cache_key TEXT PRIMARY KEY,
                    namespace TEXT NOT NULL,
                    value TEXT NOT NULL,
                    expires_at REAL NOT NULL
                )
                """
            )
            conn.commit()

    def save_trip(self, trip: Trip) -> None:
        payload = trip.model_dump_json()
        with self._lock:
            self._trips[trip.trip_id] = trip.model_copy(deep=True)
            with self._connect() as conn:
                conn.execute(
                    """
                    INSERT INTO trips (trip_id, destination, version, data)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(trip_id) DO UPDATE SET
                        destination = excluded.destination,
                        version = excluded.version,
                        data = excluded.data
                    """,
                    (trip.trip_id, trip.destination, trip.version, payload),
                )
                conn.commit()

    def get_trip(self, trip_id: str) -> Optional[Trip]:
        with self._lock:
            if trip_id in self._trips:
                return self._trips[trip_id].model_copy(deep=True)
            with self._connect() as conn:
                row = conn.execute(
                    "SELECT data FROM trips WHERE trip_id = ?", (trip_id,)
                ).fetchone()
            if row is None:
                return None
            trip = Trip.model_validate_json(row["data"])
            self._trips[trip_id] = trip
            return trip.model_copy(deep=True)

    def list_trips(self) -> list[Trip]:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT data FROM trips").fetchall()
        trips = [Trip.model_validate_json(r["data"]) for r in rows]
        with self._lock:
            for t in trips:
                self._trips[t.trip_id] = t
        return list(reversed(trips))

    def delete_trip(self, trip_id: str) -> bool:
        with self._lock:
            self._trips.pop(trip_id, None)
            with self._connect() as conn:
                cur = conn.execute("DELETE FROM trips WHERE trip_id = ?", (trip_id,))
                conn.commit()
                return cur.rowcount > 0

    def save_proposal(self, proposal: Proposal) -> None:
        payload = proposal.model_dump_json()
        with self._lock:
            self._proposals[proposal.proposal_id] = proposal.model_copy(deep=True)
            with self._connect() as conn:
                conn.execute(
                    """
                    INSERT INTO proposals (proposal_id, trip_id, status, data)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(proposal_id) DO UPDATE SET
                        status = excluded.status,
                        data = excluded.data
                    """,
                    (proposal.proposal_id, proposal.trip_id, proposal.status, payload),
                )
                conn.commit()

    def get_proposal(self, proposal_id: str) -> Optional[Proposal]:
        with self._lock:
            if proposal_id in self._proposals:
                return self._proposals[proposal_id].model_copy(deep=True)
            with self._connect() as conn:
                row = conn.execute(
                    "SELECT data FROM proposals WHERE proposal_id = ?", (proposal_id,)
                ).fetchone()
            if row is None:
                return None
            prop = Proposal.model_validate_json(row["data"])
            self._proposals[proposal_id] = prop
            return prop.model_copy(deep=True)

    def get_cache(self, cache_key: str) -> Optional[str]:
        now = time.time()
        with self._lock:
            mem = self._kv.get(cache_key)
            if mem is not None:
                exp, val = mem
                if exp > now:
                    return val
                self._kv.pop(cache_key, None)
            with self._connect() as conn:
                row = conn.execute(
                    "SELECT value, expires_at FROM kv_cache WHERE cache_key = ?",
                    (cache_key,),
                ).fetchone()
            if row is None:
                return None
            if float(row["expires_at"]) <= now:
                with self._connect() as conn:
                    conn.execute("DELETE FROM kv_cache WHERE cache_key = ?", (cache_key,))
                    conn.commit()
                return None
            val = str(row["value"])
            self._kv[cache_key] = (float(row["expires_at"]), val)
            return val

    def set_cache(
        self, cache_key: str, namespace: str, value: str, ttl_seconds: int = 86400
    ) -> None:
        exp = time.time() + ttl_seconds
        with self._lock:
            self._kv[cache_key] = (exp, value)
            with self._connect() as conn:
                conn.execute(
                    """
                    INSERT INTO kv_cache (cache_key, namespace, value, expires_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(cache_key) DO UPDATE SET
                        namespace = excluded.namespace,
                        value = excluded.value,
                        expires_at = excluded.expires_at
                    """,
                    (cache_key, namespace, value, exp),
                )
                conn.commit()

    def get_cache_json(self, cache_key: str) -> Optional[object]:
        raw = self.get_cache(cache_key)
        return json.loads(raw) if raw is not None else None

    def set_cache_json(
        self, cache_key: str, namespace: str, obj: object, ttl_seconds: int = 86400
    ) -> None:
        self.set_cache(cache_key, namespace, json.dumps(obj), ttl_seconds=ttl_seconds)


_store: Optional[Store] = None


def get_store() -> Store:
    global _store
    if _store is None:
        _store = Store()
    return _store
