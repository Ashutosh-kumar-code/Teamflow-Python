from typing import Annotated

from fastapi import Depends, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .database import get_db
from .models import Membership, Project, Role, Task, User
from .security import read_token

bearer = HTTPBearer(auto_error=False)

DB = Annotated[Session, Depends(get_db)]


def current_user(
    db: DB, creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]
) -> User:
    user_id = read_token(creds.credentials, "access") if creds else None
    user = db.get(User, user_id) if user_id else None
    if not user:
        raise HTTPException(401, "Not authenticated", headers={"WWW-Authenticate": "Bearer"})
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def require_member(db: Session, org_id: int, user: User, *roles: Role) -> Membership:
    """Non-members get 404 so other organizations' ids can't be probed."""
    membership = db.scalar(
        select(Membership).where(Membership.org_id == org_id, Membership.user_id == user.id)
    )
    if not membership:
        raise HTTPException(404, "Not found")
    if roles and membership.role not in roles:
        raise HTTPException(403, "Your role does not allow this action")
    return membership


def load_project(db: Session, project_id: int, user: User, *roles: Role):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, "Not found")
    return project, require_member(db, project.org_id, user, *roles)


def load_task(db: Session, task_id: int, user: User):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(404, "Not found")
    return task, require_member(db, task.project.org_id, user)


class Pagination:
    def __init__(
        self,
        page: Annotated[int, Query(ge=1, le=100_000)] = 1,
        page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    ):
        self.page = page
        self.page_size = page_size


Paging = Annotated[Pagination, Depends()]


def paginate(db: Session, stmt, paging: Pagination) -> dict:
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    rows = db.scalars(
        stmt.limit(paging.page_size).offset((paging.page - 1) * paging.page_size)
    ).all()
    return {"items": rows, "total": total, "page": paging.page, "page_size": paging.page_size}
