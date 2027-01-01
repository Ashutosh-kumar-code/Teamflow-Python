from enum import Enum
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import joinedload

from .. import schemas
from ..deps import DB, CurrentUser, Paging, load_project, load_task, paginate, require_member
from ..models import (
    Activity,
    Comment,
    Membership,
    Project,
    Role,
    Task,
    TaskPriority,
    TaskStatus,
    User,
)
from ..services import activity
from ..services.notifications import notify

router = APIRouter(tags=["tasks"])


def _check_assignee(db, org_id: int, membership: Membership, assignee_id: int | None) -> None:
    if assignee_id is None:
        return
    if membership.role == Role.member and assignee_id != membership.user_id:
        raise HTTPException(403, "Members can only assign tasks to themselves")
    exists = db.scalar(
        select(Membership.id).where(Membership.org_id == org_id, Membership.user_id == assignee_id)
    )
    if not exists:
        raise HTTPException(400, "Assignee is not a member of this organization")


def _notify_assignee(background, task: Task, actor: User) -> None:
    if task.assignee and task.assignee.id != actor.id:
        notify(
            background,
            task.assignee.email,
            f"Task assigned: {task.title}",
            f"{actor.full_name} assigned you the task '{task.title}'.",
        )


def _filtered(stmt, q, status, priority, assignee_id):
    if q:
        stmt = stmt.where(
            or_(
                Task.title.icontains(q, autoescape=True),
                Task.description.icontains(q, autoescape=True),
            )
        )
    if status:
        stmt = stmt.where(Task.status == status)
    if priority:
        stmt = stmt.where(Task.priority == priority)
    if assignee_id is not None:
        stmt = stmt.where(Task.assignee_id == assignee_id)
    return stmt


@router.get("/orgs/{org_id}/tasks", response_model=schemas.Page[schemas.OrgTaskOut])
def list_org_tasks(
    org_id: int,
    db: DB,
    user: CurrentUser,
    paging: Paging,
    q: Annotated[str | None, Query(max_length=100)] = None,
    status: TaskStatus | None = None,
    priority: TaskPriority | None = None,
    assignee_id: int | None = None,
):
    """Tasks across every project of the organization, newest first."""
    require_member(db, org_id, user)
    stmt = (
        select(Task)
        .join(Project, Project.id == Task.project_id)
        .where(Project.org_id == org_id)
        .options(joinedload(Task.project))
        .order_by(Task.id.desc())
    )
    return paginate(db, _filtered(stmt, q, status, priority, assignee_id), paging)


@router.get("/projects/{project_id}/tasks", response_model=schemas.Page[schemas.TaskOut])
def list_tasks(
    project_id: int,
    db: DB,
    user: CurrentUser,
    paging: Paging,
    q: Annotated[str | None, Query(max_length=100)] = None,
    status: TaskStatus | None = None,
    priority: TaskPriority | None = None,
    assignee_id: int | None = None,
):
    load_project(db, project_id, user)
    stmt = select(Task).where(Task.project_id == project_id).order_by(Task.id.desc())
    return paginate(db, _filtered(stmt, q, status, priority, assignee_id), paging)


@router.post("/projects/{project_id}/tasks", response_model=schemas.TaskOut, status_code=201)
def create_task(
    project_id: int,
    data: schemas.TaskIn,
    db: DB,
    user: CurrentUser,
    background: BackgroundTasks,
):
    project, membership = load_project(db, project_id, user)
    _check_assignee(db, project.org_id, membership, data.assignee_id)
    task = Task(project_id=project.id, created_by_id=user.id, **data.model_dump())
    db.add(task)
    db.flush()
    activity.log(
        db,
        org_id=project.org_id,
        actor_id=user.id,
        action="task.created",
        project_id=project.id,
        task_id=task.id,
        title=task.title,
        status=task.status.value,
    )
    db.commit()
    db.refresh(task, ["assignee"])
    _notify_assignee(background, task, user)
    return task


@router.get("/tasks/{task_id}", response_model=schemas.TaskOut)
def get_task(task_id: int, db: DB, user: CurrentUser):
    task, _ = load_task(db, task_id, user)
    return task


def _require_task_editor(task: Task, membership: Membership) -> None:
    if membership.role == Role.member and membership.user_id not in (
        task.assignee_id,
        task.created_by_id,
    ):
        raise HTTPException(403, "Members can only edit tasks they created or are assigned to")


@router.patch("/tasks/{task_id}", response_model=schemas.TaskOut)
def update_task(
    task_id: int,
    data: schemas.TaskPatch,
    db: DB,
    user: CurrentUser,
    background: BackgroundTasks,
):
    task, membership = load_task(db, task_id, user)
    _require_task_editor(task, membership)
    changes = {
        field: value
        for field, value in data.model_dump(exclude_unset=True).items()
        if getattr(task, field) != value
    }
    if not changes:
        return task
    if "assignee_id" in changes:
        _check_assignee(db, task.project.org_id, membership, changes["assignee_id"])

    def plain(value):
        if isinstance(value, Enum):
            return value.value
        return None if value is None else str(value)

    diff = {}
    for field, value in changes.items():
        if field == "description":
            diff[field] = {}  # too long to copy into history
        elif field == "assignee_id":
            new = db.get(User, value) if value else None
            diff["assignee"] = {
                "from": task.assignee.full_name if task.assignee else None,
                "to": new.full_name if new else None,
            }
        else:
            diff[field] = {"from": plain(getattr(task, field)), "to": plain(value)}
        setattr(task, field, value)

    activity.log(
        db,
        org_id=task.project.org_id,
        actor_id=user.id,
        action="task.updated",
        project_id=task.project_id,
        task_id=task.id,
        title=task.title,
        changes=diff,
    )
    db.commit()
    db.refresh(task, ["assignee"])
    if "assignee_id" in changes:
        _notify_assignee(background, task, user)
    return task


@router.delete("/tasks/{task_id}", status_code=204)
def delete_task(task_id: int, db: DB, user: CurrentUser):
    task, membership = load_task(db, task_id, user)
    if membership.role == Role.member and task.created_by_id != user.id:
        raise HTTPException(403, "Members can only delete tasks they created")
    activity.log(
        db,
        org_id=task.project.org_id,
        actor_id=user.id,
        action="task.deleted",
        project_id=task.project_id,
        title=task.title,
    )
    db.delete(task)
    db.commit()


@router.get("/tasks/{task_id}/comments", response_model=schemas.Page[schemas.CommentOut])
def list_comments(task_id: int, db: DB, user: CurrentUser, paging: Paging):
    load_task(db, task_id, user)
    stmt = select(Comment).where(Comment.task_id == task_id).order_by(Comment.id.desc())
    return paginate(db, stmt, paging)


@router.post("/tasks/{task_id}/comments", response_model=schemas.CommentOut, status_code=201)
def add_comment(
    task_id: int,
    data: schemas.CommentIn,
    db: DB,
    user: CurrentUser,
    background: BackgroundTasks,
):
    task, _ = load_task(db, task_id, user)
    comment = Comment(task_id=task.id, author=user, body=data.body)
    db.add(comment)
    activity.log(
        db,
        org_id=task.project.org_id,
        actor_id=user.id,
        action="comment.added",
        project_id=task.project_id,
        task_id=task.id,
        title=task.title,
    )
    db.commit()

    # Tell the assignee and creator, but only if they still belong to the org.
    recipients = db.scalars(
        select(User)
        .join(Membership, Membership.user_id == User.id)
        .where(
            Membership.org_id == task.project.org_id,
            User.id.in_([i for i in (task.assignee_id, task.created_by_id) if i]),
            User.id != user.id,
        )
    ).all()
    for person in recipients:
        notify(
            background,
            person.email,
            f"New comment on: {task.title}",
            f"{user.full_name} commented:\n\n{data.body}",
        )
    return comment


@router.get("/tasks/{task_id}/activity", response_model=schemas.Page[schemas.ActivityOut])
def task_activity(task_id: int, db: DB, user: CurrentUser, paging: Paging):
    load_task(db, task_id, user)
    stmt = select(Activity).where(Activity.task_id == task_id).order_by(Activity.id.desc())
    return paginate(db, stmt, paging)
