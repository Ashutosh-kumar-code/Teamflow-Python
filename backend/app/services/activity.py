from sqlalchemy.orm import Session

from ..models import Activity


def log(
    db: Session,
    *,
    org_id: int,
    actor_id: int,
    action: str,
    project_id: int | None = None,
    task_id: int | None = None,
    **detail,
) -> None:
    """Add an activity row to the current transaction (caller commits)."""
    db.add(
        Activity(
            org_id=org_id,
            actor_id=actor_id,
            action=action,
            project_id=project_id,
            task_id=task_id,
            detail=detail,
        )
    )
