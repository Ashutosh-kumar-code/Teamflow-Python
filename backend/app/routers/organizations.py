from fastapi import APIRouter, BackgroundTasks, HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError

from .. import schemas
from ..deps import DB, CurrentUser, Paging, paginate, require_member
from ..models import Activity, Membership, Organization, Project, Role, Task, Team, TeamMember, User
from ..services import activity
from ..services.notifications import notify

router = APIRouter(prefix="/orgs", tags=["organizations"])


def _org_out(org: Organization, role: Role) -> schemas.OrgOut:
    return schemas.OrgOut(id=org.id, name=org.name, role=role, created_at=org.created_at)


@router.get("", response_model=list[schemas.OrgOut])
def list_orgs(db: DB, user: CurrentUser):
    rows = db.execute(
        select(Organization, Membership.role)
        .join(Membership, Membership.org_id == Organization.id)
        .where(Membership.user_id == user.id)
        .order_by(Organization.name)
    ).all()
    return [_org_out(org, role) for org, role in rows]


@router.post("", response_model=schemas.OrgOut, status_code=201)
def create_org(data: schemas.OrgIn, db: DB, user: CurrentUser):
    org = Organization(name=data.name)
    db.add(org)
    db.flush()
    db.add(Membership(org_id=org.id, user_id=user.id, role=Role.admin))
    activity.log(db, org_id=org.id, actor_id=user.id, action="organization.created", name=org.name)
    db.commit()
    return _org_out(org, Role.admin)


@router.get("/{org_id}", response_model=schemas.OrgOut)
def get_org(org_id: int, db: DB, user: CurrentUser):
    membership = require_member(db, org_id, user)
    return _org_out(db.get(Organization, org_id), membership.role)


@router.delete("/{org_id}", status_code=204)
def delete_org(org_id: int, db: DB, user: CurrentUser):
    require_member(db, org_id, user, Role.admin)
    db.delete(db.get(Organization, org_id))
    db.commit()


@router.get("/{org_id}/members", response_model=list[schemas.MemberOut])
def list_members(org_id: int, db: DB, user: CurrentUser):
    require_member(db, org_id, user)
    return db.scalars(
        select(Membership)
        .join(User, User.id == Membership.user_id)
        .where(Membership.org_id == org_id)
        .order_by(User.full_name)
    ).all()


@router.post("/{org_id}/members", response_model=schemas.MemberOut, status_code=201)
def add_member(
    org_id: int,
    data: schemas.MemberIn,
    db: DB,
    user: CurrentUser,
    background: BackgroundTasks,
):
    require_member(db, org_id, user, Role.admin)
    target = db.scalar(select(User).where(User.email == data.email.lower()))
    if not target:
        raise HTTPException(404, "No user with that email. Ask them to register first.")
    membership = Membership(org_id=org_id, user=target, role=data.role)
    db.add(membership)
    activity.log(
        db,
        org_id=org_id,
        actor_id=user.id,
        action="member.added",
        name=target.full_name,
        role=data.role.value,
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "That user is already a member")
    org = db.get(Organization, org_id)
    notify(
        background,
        target.email,
        f"You were added to {org.name}",
        f"{user.full_name} added you to {org.name} as {data.role.value}.",
    )
    return membership


def _target_membership(db, org_id: int, user_id: int) -> Membership:
    membership = db.scalar(
        select(Membership).where(Membership.org_id == org_id, Membership.user_id == user_id)
    )
    if not membership:
        raise HTTPException(404, "Member not found")
    return membership


def _ensure_not_last_admin(db, membership: Membership) -> None:
    if membership.role != Role.admin:
        return
    # FOR UPDATE stops two admins demoting each other at once (PostgreSQL).
    admins = db.scalars(
        select(Membership.id)
        .where(Membership.org_id == membership.org_id, Membership.role == Role.admin)
        .with_for_update()
    ).all()
    if len(admins) <= 1:
        raise HTTPException(400, "An organization needs at least one admin")


@router.patch("/{org_id}/members/{user_id}", response_model=schemas.MemberOut)
def change_role(org_id: int, user_id: int, data: schemas.MemberRoleIn, db: DB, user: CurrentUser):
    require_member(db, org_id, user, Role.admin)
    membership = _target_membership(db, org_id, user_id)
    if data.role != membership.role:
        _ensure_not_last_admin(db, membership)
        membership.role = data.role
        activity.log(
            db,
            org_id=org_id,
            actor_id=user.id,
            action="member.role_changed",
            name=membership.user.full_name,
            role=data.role.value,
        )
        db.commit()
    return membership


@router.delete("/{org_id}/members/{user_id}", status_code=204)
def remove_member(org_id: int, user_id: int, db: DB, user: CurrentUser):
    # Admins can remove anyone; anyone can leave.
    require_member(db, org_id, user, *(() if user_id == user.id else (Role.admin,)))
    membership = _target_membership(db, org_id, user_id)
    _ensure_not_last_admin(db, membership)

    org_projects = select(Project.id).where(Project.org_id == org_id)
    org_teams = select(Team.id).where(Team.org_id == org_id)
    db.execute(
        update(Task)
        .where(Task.assignee_id == user_id, Task.project_id.in_(org_projects))
        .values(assignee_id=None)
    )
    db.execute(
        delete(TeamMember).where(TeamMember.user_id == user_id, TeamMember.team_id.in_(org_teams))
    )
    activity.log(
        db, org_id=org_id, actor_id=user.id, action="member.removed", name=membership.user.full_name
    )
    db.delete(membership)
    db.commit()


@router.get("/{org_id}/activity", response_model=schemas.Page[schemas.ActivityOut])
def org_activity(org_id: int, db: DB, user: CurrentUser, paging: Paging):
    require_member(db, org_id, user)
    stmt = select(Activity).where(Activity.org_id == org_id).order_by(Activity.id.desc())
    return paginate(db, stmt, paging)
