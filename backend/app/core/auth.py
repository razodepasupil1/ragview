"""
Verifies Supabase-issued JWTs and extracts the caller's user ID. This —
not the RLS policies in supabase/schema.sql — is what actually stops one
user from reaching another user's data in this backend, because
vector_store.py queries with the service role key, which bypasses RLS.
Every route that touches a specific user's data must depend on
get_current_user_id and thread the result into vector_store.py's
owner_id parameters. Forgetting that on a new endpoint is the mistake
that matters here — not a typo, a real data leak.

Assumes the legacy HS256 shared JWT secret (Project Settings -> API ->
JWT Settings in the Supabase dashboard) — the default for a project that
hasn't explicitly migrated to the newer asymmetric JWT Signing Keys
feature. If you've migrated, this needs to switch to fetching the
project's JWKS endpoint and verifying with the public key instead; see
https://supabase.com/docs/guides/auth/jwts for that path. This wasn't
tested against a real Supabase project in the environment this was
built in (see the README) — test it against yours before trusting it.
"""

import jwt
from fastapi import Header, HTTPException

from app.core.config import settings


class AuthError(HTTPException):
    def __init__(self, detail: str = "Not authenticated"):
        super().__init__(status_code=401, detail=detail)


async def get_current_user_id(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise AuthError()

    token = authorization[len("Bearer "):]

    if not settings.supabase_jwt_secret:
        # Fails closed, not open — a misconfigured server should refuse
        # every request rather than silently skip verification.
        raise AuthError("Server auth is not configured")

    try:
        payload = jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
            options={"require": ["exp", "sub", "aud"]},
        )
    except jwt.PyJWTError:
        raise AuthError()

    if payload.get("role") != "authenticated":
        raise AuthError()

    return payload["sub"]
