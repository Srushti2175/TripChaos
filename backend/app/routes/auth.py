from __future__ import annotations

from fastapi import APIRouter, HTTPException, Header
from typing import Optional

from backend.app.auth import (
    LoginRequest,
    SignupRequest,
    AuthResponse,
    UserPublic,
    create_user,
    authenticate_user,
    create_token,
    get_user_from_token,
    to_public_user,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/signup", response_model=AuthResponse)
def signup(req: SignupRequest) -> AuthResponse:
    """Create a new user account"""
    try:
        user = create_user(email=req.email, password=req.password, name=req.name)
        token = create_token(user.id)
        return AuthResponse(user=to_public_user(user), token=token)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/login", response_model=AuthResponse)
def login(req: LoginRequest) -> AuthResponse:
    """Login with email and password"""
    user = authenticate_user(email=req.email, password=req.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    token = create_token(user.id)
    return AuthResponse(user=to_public_user(user), token=token)


@router.get("/me", response_model=dict[str, UserPublic])
def get_current_user(authorization: Optional[str] = Header(None)) -> dict[str, UserPublic]:
    """Get current authenticated user"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = authorization.replace("Bearer ", "")
    user = get_user_from_token(token)
    
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    return {"user": to_public_user(user)}
