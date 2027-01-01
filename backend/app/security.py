from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, InvalidHashError

from .config import get_settings

ALGORITHM = "HS256"
_hasher = PasswordHasher()
# Verified against when the email is unknown, so login timing doesn't reveal accounts.
DUMMY_HASH = _hasher.hash("dummy-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (Argon2Error, InvalidHashError):
        return False


def create_token(user_id: int, kind: str) -> str:
    s = get_settings()
    lifetime = (
        timedelta(minutes=s.access_token_minutes)
        if kind == "access"
        else timedelta(days=s.refresh_token_days)
    )
    now = datetime.now(UTC)
    payload = {"sub": str(user_id), "type": kind, "iat": now, "exp": now + lifetime}
    return jwt.encode(payload, s.jwt_secret, algorithm=ALGORITHM)


def read_token(token: str, kind: str) -> int | None:
    try:
        payload = jwt.decode(
            token,
            get_settings().jwt_secret,
            algorithms=[ALGORITHM],
            options={"require": ["sub", "exp", "type"]},
        )
        if payload["type"] != kind:
            return None
        return int(payload["sub"])
    except (jwt.PyJWTError, ValueError):
        return None
