
import logging

import jwt
from fastapi import Header, HTTPException
from jwt import PyJWKClient

from app.core.config import settings

logger = logging.getLogger(__name__)

_jwks_client: PyJWKClient | None = None


def _get_jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        jwks_url = (
    settings.supabase_jwks_url
    or f"{settings.supabase_url}/auth/v1/.well-known/jwks.json"
)
        _jwks_client = PyJWKClient(jwks_url, cache_keys=True, lifespan=600)
    return _jwks_client


class AuthError(HTTPException):
    def __init__(self, detail: str = "Not authenticated"):
        super().__init__(status_code=401, detail=detail)


async def get_current_user_id(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise AuthError()

    token = authorization[len("Bearer "):]

    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError:
        raise AuthError()

    alg = header.get("alg")

    try:
        if alg == "HS256":
            if not settings.supabase_jwt_secret:
                raise AuthError("Server auth is not configured (SUPABASE_JWT_SECRET)")
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
                options={"require": ["exp", "sub", "aud"]},
            )
        elif alg in ("RS256", "ES256"):
            if not settings.supabase_url and not settings.supabase_jwks_url:
                raise AuthError("Server auth is not configured (SUPABASE_URL)")
            signing_key = _get_jwks_client().get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience="authenticated",
                options={"require": ["exp", "sub", "aud"]},
            )
        else:
            logger.warning(f"JWT verification failed: unsupported alg {alg!r}")
            raise AuthError()
    except jwt.PyJWTError as exc:
        logger.warning(f"JWT verification failed: {type(exc).__name__}: {exc}")
        raise AuthError()

    if payload.get("role") != "authenticated":
        raise AuthError()

    return payload["sub"]