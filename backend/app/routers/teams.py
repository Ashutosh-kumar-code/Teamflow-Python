from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from .. import schemas
from ..deps import DB, CurrentUser, require_member
from ..models import Membership, Role, Team, TeamMember
from ..services import activity

router = APIRouter(prefix="/orgs/{org_id}/teams", tags=["teams"])

MANAGE = (Role.admin, Role.manager)


def _team_out(team: Team) -> schemas.TeamOut:
    return schemas.TeamOut(
        id=team.id,
        name=team.name,
        members=[schemas.UserOut.model_validate(m.user) for m in team.members],
    )


def _load_team(db, org_id: int, team_id: int) -> Team:
    team = db.get(Team, team_id)
    if not team or team.org_id != org_id:
        raise HTTPException(404, "Team not found")
    return team


@router.get("", response_model=list[schemas.TeamOut])
def list_teams(org_id: int, db: DB, user: CurrentUser):
    require_member(db, org_id, user)
    teams = db.scalars(
        select(Team)
        .where(Team.org_id == org_id)
        .options(selectinload(Team.members))
        .order_by(Team.name)
    ).all()
    return [_team_out(t) for t in teams]


@router.post("", response_model=schemas.TeamOut, status_code=201)
def create_team(org_id: int, data: schemas.TeamIn, db: DB, user: CurrentUser):
    require_member(db, org_id, user, *MANAGE)
    team = Team(org_id=org_id, name=data.name)
    db.add(team)
    activity.log(db, org_id=org_id, actor_id=user.id, action="team.created", name=data.name)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "A team with this name already exists")
    return _team_out(team)


@router.delete("/{team_id}", status_code=204)
def delete_team(org_id: int, team_id: int, db: DB, user: CurrentUser):
    require_member(db, org_id, user, *MANAGE)
    team = _load_team(db, org_id, team_id)
    activity.log(db, org_id=org_id, actor_id=user.id, action="team.deleted", name=team.name)
    db.delete(team)
    db.commit()


@router.post("/{team_id}/members", response_model=schemas.TeamOut, status_code=201)
def add_team_member(
    org_id: int, team_id: int, data: schemas.TeamMemberIn, db: DB, user: CurrentUser
):
    require_member(db, org_id, user, *MANAGE)
    team = _load_team(db, org_id, team_id)
    is_member = db.scalar(
        select(Membership.id).where(Membership.org_id == org_id, Membership.user_id == data.user_id)
    )
    if not is_member:
        raise HTTPException(400, "User is not a member of this organization")
    if not db.get(TeamMember, (team_id, data.user_id)):
        db.add(TeamMember(team_id=team_id, user_id=data.user_id))
        db.commit()
        db.refresh(team, ["members"])
    return _team_out(team)


@router.delete("/{team_id}/members/{user_id}", status_code=204)
def remove_team_member(org_id: int, team_id: int, user_id: int, db: DB, user: CurrentUser):
    require_member(db, org_id, user, *MANAGE)
    _load_team(db, org_id, team_id)
    link = db.get(TeamMember, (team_id, user_id))
    if link:
        db.delete(link)
        db.commit()
