"""
Authentication module for TripChaos, backed by local MongoDB.

Demo credentials always work: logging in with settings.demo_email /
demo_password returns a persistent demo user, so the app is always
reachable even on a fresh database.
"""

from __future__ import annotations

import hashlib
import re
import secrets
from datetime import datetime, timezone
from typing import Optional

from pydantic import BaseModel, Field

from backend.app.config import get_settings
from backend.app.db import get_database

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

DEMO_USER_ID = "user-demo"


def _validate_email(email: str) -> str:
    if not _EMAIL_RE.match(email):
        raise ValueError(f"Invalid email address: {email!r}")
    return email.lower().strip()


class User(BaseModel):
    id: str
    email: str
    name: str
    password_hash: str
    created_at: str


class LoginRequest(BaseModel):
    email: str
    password: str


class SignupRequest(BaseModel):
    email: str
    password: str = Field(..., min_length=8)
    name: str = Field(..., min_length=1)


class UserPublic(BaseModel):
    id: str
    email: str
    name: str
    created_at: str


class AuthResponse(BaseModel):
    user: UserPublic
    token: str


_users_coll_cached = None
_tokens_coll_cached = None


def _users_coll():
    """Return users collection with unique email index (cached)."""
    global _users_coll_cached
    if _users_coll_cached is None:
        db = get_database()
        coll = db["users"]
        coll.create_index("email", unique=True)
        _users_coll_cached = coll
    return _users_coll_cached


def _tokens_coll():
    """Return tokens collection (cached)."""
    global _tokens_coll_cached
    if _tokens_coll_cached is None:
        _tokens_coll_cached = get_database()["tokens"]
    return _tokens_coll_cached


def hash_password(password: str) -> str:
    """Simple password hashing (use bcrypt in production)."""
    return hashlib.sha256(password.encode()).hexdigest()


def generate_token() -> str:
    """Generate a random token."""
    return secrets.token_urlsafe(32)


_demo_user_cache: Optional[User] = None


def _ensure_demo_user() -> User:
    """Create the demo user if missing; return it either way. Cached after first call."""
    global _demo_user_cache
    if _demo_user_cache is not None:
        return _demo_user_cache
    
    settings = get_settings()
    coll = _users_coll()
    doc = coll.find_one({"_id": DEMO_USER_ID})
    if doc is None:
        doc = {
            "_id": DEMO_USER_ID,
            "email": settings.demo_email,
            "name": "Demo Traveler",
            "password_hash": hash_password(settings.demo_password),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        coll.insert_one(doc)
    
    _demo_user_cache = User(
        id=doc["_id"],
        email=doc["email"],
        name=doc["name"],
        password_hash=doc["password_hash"],
        created_at=doc["created_at"],
    )
    return _demo_user_cache


def _doc_to_user(doc: dict) -> User:
    return User(
        id=doc["_id"],
        email=doc["email"],
        name=doc["name"],
        password_hash=doc["password_hash"],
        created_at=doc["created_at"],
    )


def create_user(email: str, password: str, name: str) -> User:
    """Create a new user."""
    settings = get_settings()
    email = _validate_email(email)
    coll = _users_coll()
    if coll.find_one({"email": email}) is not None or email == settings.demo_email:
        raise ValueError("User with this email already exists")

    doc = {
        "_id": f"user-{secrets.token_urlsafe(8)}",
        "email": email,
        "name": name,
        "password_hash": hash_password(password),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        coll.insert_one(doc)
    except Exception as exc:  # unique-index race
        raise ValueError("User with this email already exists") from exc
    return _doc_to_user(doc)


def authenticate_user(email: str, password: str) -> Optional[User]:
    """Authenticate user by email and password."""
    settings = get_settings()
    try:
        email = _validate_email(email)
    except ValueError:
        return None

    # Demo credentials always work.
    if email == settings.demo_email and password == settings.demo_password:
        return _ensure_demo_user()

    doc = _users_coll().find_one({"email": email})
    if doc is None:
        return None
    if doc["password_hash"] != hash_password(password):
        return None
    return _doc_to_user(doc)


def create_token(user_id: str) -> str:
    """Create authentication token for user."""
    token = generate_token()
    _tokens_coll().insert_one({"_id": token, "user_id": user_id})
    return token


def get_user_from_token(token: str) -> Optional[User]:
    """Get user from authentication token."""
    tok = _tokens_coll().find_one({"_id": token})
    if tok is None:
        return None
    doc = _users_coll().find_one({"_id": tok["user_id"]})
    if doc is None:
        # Demo user may have been removed; re-seed it for existing tokens.
        if tok["user_id"] == DEMO_USER_ID:
            return _ensure_demo_user()
        return None
    return _doc_to_user(doc)


def to_public_user(user: User) -> UserPublic:
    """Convert User to UserPublic (without password hash)."""
    return UserPublic(
        id=user.id,
        email=user.email,
        name=user.name,
        created_at=user.created_at,
    )
