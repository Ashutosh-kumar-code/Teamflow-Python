from collections import Counter
from datetime import date, timedelta

from fastapi import APIRouter
from sqlalchemy import case, func, select

from .. import schemas
from ..deps import DB, CurrentUser, require_member
from ..models import (
    Activity,
    Membership,
    Project,
    Task,
    TaskPriority,
    TaskStatus,
    User,
    utcnow,
)

router = APIRouter(tags=["analytics"])

TREND_DAYS = 14


def _trend(db, org_id: int) -> list[schemas.TrendPoint]:
    """Tasks created and completed per day (UTC) over the last two weeks."""
    start = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    start -= timedelta(days=TREND_DAYS - 1)
    rows = db.execute(
        select(Activity.created_at, Activity.action, Activity.detail).where(
            Activity.org_id == org_id,
            Activity.action.in_(("task.created", "task.updated")),
            Activity.created_at >= start,
        )
    ).all()

    created, completed = Counter(), Counter()
    for when, action, detail in rows:
        if action == "task.created":
            created[when.date()] += 1
            status = detail.get("status")
        else:
            status = detail.get("changes", {}).get("status", {}).get("to")
        if status == TaskStatus.completed.value:
            completed[when.date()] += 1

    days = (start.date() + timedelta(days=i) for i in range(TREND_DAYS))
    return [schemas.TrendPoint(day=d, created=created[d], completed=completed[d]) for d in days]


@router.get("/orgs/{org_id}/analytics", response_model=schemas.Analytics)
def analytics(org_id: int, db: DB, user: CurrentUser):
    require_member(db, org_id, user)

    def tasks_query(*columns):
        return (
            select(*columns)
            .select_from(Task)
            .join(Project, Project.id == Task.project_id)
            .where(Project.org_id == org_id)
        )

    by_status = {s: 0 for s in TaskStatus}
    by_status.update(
        db.execute(tasks_query(Task.status, func.count()).group_by(Task.status)).all()
    )
    by_priority = {p: 0 for p in TaskPriority}
    by_priority.update(
        db.execute(tasks_query(Task.priority, func.count()).group_by(Task.priority)).all()
    )
    overdue = db.scalar(
        tasks_query(func.count()).where(
            Task.due_date < date.today(), Task.status != TaskStatus.completed
        )
    )

    completed = func.coalesce(func.sum(case((Task.status == TaskStatus.completed, 1), else_=0)), 0)
    progress = db.execute(
        select(Project.id, Project.name, func.count(Task.id), completed)
        .outerjoin(Task, Task.project_id == Project.id)
        .where(Project.org_id == org_id)
        .group_by(Project.id, Project.name)
        .order_by(Project.name)
    ).all()

    workload = db.execute(
        tasks_query(Task.assignee_id, User.full_name, func.count(), completed)
        .outerjoin(User, User.id == Task.assignee_id)
        .group_by(Task.assignee_id, User.full_name)
        .order_by(func.count().desc())
    ).all()

    return schemas.Analytics(
        trend=_trend(db, org_id),
        projects=len(progress),
        members=db.scalar(
            select(func.count()).select_from(Membership).where(Membership.org_id == org_id)
        ),
        tasks=sum(by_status.values()),
        overdue=overdue,
        by_status=by_status,
        by_priority=by_priority,
        project_progress=[
            schemas.ProjectProgress(id=i, name=n, total=t, completed=c) for i, n, t, c in progress
        ],
        workload=[
            schemas.Workload(
                user_id=i, full_name=n or "Unassigned", open_tasks=t - c, completed_tasks=c
            )
            for i, n, t, c in workload
        ],
    )
