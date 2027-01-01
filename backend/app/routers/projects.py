from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import or_, select

from .. import schemas
from ..deps import DB, CurrentUser, Paging, load_project, paginate, require_member
from ..models import Project, Role, Team
from ..services import activity

router = APIRouter(tags=["projects"])

MANAGE = (Role.admin, Role.manager)


def _check_team(db, org_id: int, team_id: int | None) -> None:
    if team_id is None:
        return
    team = db.get(Team, team_id)
    if not team or team.org_id != org_id:
        raise HTTPException(400, "Team does not belong to this organization")


@router.get("/orgs/{org_id}/projects", response_model=schemas.Page[schemas.ProjectOut])
def list_projects(
    org_id: int,
    db: DB,
    user: CurrentUser,
    paging: Paging,
    q: Annotated[str | None, Query(max_length=100)] = None,
    team_id: int | None = None,
):
    require_member(db, org_id, user)
    stmt = select(Project).where(Project.org_id == org_id).order_by(Project.id.desc())
    if q:
        stmt = stmt.where(
            or_(
                Project.name.icontains(q, autoescape=True),
                Project.description.icontains(q, autoescape=True),
            )
        )
    if team_id is not None:
        stmt = stmt.where(Project.team_id == team_id)
    return paginate(db, stmt, paging)


@router.post("/orgs/{org_id}/projects", response_model=schemas.ProjectOut, status_code=201)
def create_project(org_id: int, data: schemas.ProjectIn, db: DB, user: CurrentUser):
    require_member(db, org_id, user, *MANAGE)
    _check_team(db, org_id, data.team_id)
    project = Project(org_id=org_id, **data.model_dump())
    db.add(project)
    db.flush()
    activity.log(
        db,
        org_id=org_id,
        actor_id=user.id,
        action="project.created",
        project_id=project.id,
        name=project.name,
    )
    db.commit()
    return project


@router.get("/projects/{project_id}", response_model=schemas.ProjectOut)
def get_project(project_id: int, db: DB, user: CurrentUser):
    project, _ = load_project(db, project_id, user)
    return project


@router.patch("/projects/{project_id}", response_model=schemas.ProjectOut)
def update_project(project_id: int, data: schemas.ProjectPatch, db: DB, user: CurrentUser):
    project, _ = load_project(db, project_id, user, *MANAGE)
    changes = data.model_dump(exclude_unset=True)
    _check_team(db, project.org_id, changes.get("team_id"))
    for field, value in changes.items():
        setattr(project, field, value)
    activity.log(
        db,
        org_id=project.org_id,
        actor_id=user.id,
        action="project.updated",
        project_id=project.id,
        name=project.name,
    )
    db.commit()
    return project


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: int, db: DB, user: CurrentUser):
    project, _ = load_project(db, project_id, user, *MANAGE)
    activity.log(
        db, org_id=project.org_id, actor_id=user.id, action="project.deleted", name=project.name
    )
    db.delete(project)
    db.commit()
