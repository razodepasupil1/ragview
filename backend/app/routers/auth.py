import bcrypt
import psycopg2
from fastapi import APIRouter, HTTPException
from psycopg2.extras import RealDictCursor
from pydantic import BaseModel, EmailStr, Field

from app.core.auth import create_access_token
from app.core.database import connect

router = APIRouter(prefix="/auth", tags=["auth"])


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


@router.post("/signup", response_model=AuthResponse)
def signup(credentials: Credentials):
    email = str(credentials.email).lower()
    password_hash = bcrypt.hashpw(
        credentials.password.encode("utf-8"), bcrypt.gensalt()
    ).decode("utf-8")

    try:
        with connect() as connection:
            with connection.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute(
                    """
                    INSERT INTO users (email, password_hash)
                    VALUES (%s, %s)
                    RETURNING id, email
                    """,
                    (email, password_hash),
                )
                user = cursor.fetchone()
    except psycopg2.errors.UniqueViolation:
        raise HTTPException(status_code=409, detail="An account with that email exists")

    user_id = str(user["id"])
    return {
        "access_token": create_access_token(user_id),
        "user": {"id": user_id, "email": user["email"]},
    }


@router.post("/login", response_model=AuthResponse)
def login(credentials: Credentials):
    email = str(credentials.email).lower()
    with connect() as connection:
        with connection.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                "SELECT id, email, password_hash FROM users WHERE email = %s",
                (email,),
            )
            user = cursor.fetchone()

    if not user or not bcrypt.checkpw(
        credentials.password.encode("utf-8"),
        user["password_hash"].encode("utf-8"),
    ):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    user_id = str(user["id"])
    return {
        "access_token": create_access_token(user_id),
        "user": {"id": user_id, "email": user["email"]},
    }
