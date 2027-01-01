from fastapi import APIRouter, BackgroundTasks, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from .. import schemas
from ..deps import DB, CurrentUser
from ..models import User
from ..security import DUMMY_HASH, create_token, hash_password, read_token, verify_password
from ..services.notifications import notify

router = APIRouter(prefix="/auth", tags=["auth"])


def _tokens(user_id: int) -> schemas.TokenOut:
    return schemas.TokenOut(
        access_token=create_token(user_id, "access"),
        refresh_token=create_token(user_id, "refresh"),
    )


@router.post("/register", response_model=schemas.UserOut, status_code=201)
def register(data: schemas.RegisterIn, db: DB, background: BackgroundTasks):
    user = User(
        email=data.email.lower(),
        full_name=data.full_name,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account with this email already exists")
    notify(background, user.email, "Welcome", f"Hi {user.full_name}, your account is ready.")
    return user


@router.post("/login", response_model=schemas.TokenOut)
def login(data: schemas.LoginIn, db: DB):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    valid = verify_password(data.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid:
        raise HTTPException(401, "Incorrect email or password")
    return _tokens(user.id)


@router.post("/refresh", response_model=schemas.TokenOut)
def refresh(data: schemas.RefreshIn, db: DB):
    user_id = read_token(data.refresh_token, "refresh")
    if not user_id or not db.get(User, user_id):
        raise HTTPException(401, "Invalid or expired refresh token")
    return _tokens(user_id)


@router.get("/me", response_model=schemas.UserOut)
def me(user: CurrentUser):
    return user
