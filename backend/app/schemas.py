from datetime import date, datetime
from typing import Annotated, ClassVar, Generic, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, StringConstraints, model_validator

from .models import Role, TaskPriority, TaskStatus

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
ProjectName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
LongText = Annotated[str, StringConstraints(max_length=10_000)]
Password = Annotated[str, StringConstraints(min_length=8, max_length=128)]

T = TypeVar("T")


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class PatchModel(BaseModel):
    """PATCH body: omit a field to keep it. Only `nullable` fields accept null."""

    NULLABLE: ClassVar[frozenset[str]] = frozenset()

    @model_validator(mode="after")
    def reject_explicit_null(self):
        for field in self.model_fields_set:
            if getattr(self, field) is None and field not in self.NULLABLE:
                raise ValueError(f"{field} cannot be null")
        return self


# --- auth ---
class RegisterIn(BaseModel):
    email: EmailStr
    full_name: Name
    password: Password


class LoginIn(BaseModel):
    email: EmailStr
    password: Annotated[str, StringConstraints(max_length=128)]


class RefreshIn(BaseModel):
    refresh_token: str


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class UserOut(ORMModel):
    id: int
    email: str
    full_name: str


# --- organizations, members, teams ---
class OrgIn(BaseModel):
    name: Name


class OrgOut(ORMModel):
    id: int
    name: str
    role: Role
    created_at: datetime


class MemberIn(BaseModel):
    email: EmailStr
    role: Role = Role.member


class MemberRoleIn(BaseModel):
    role: Role


class MemberOut(ORMModel):
    user: UserOut
    role: Role


class TeamIn(BaseModel):
    name: Name


class TeamOut(BaseModel):
    id: int
    name: str
    members: list[UserOut]


class TeamMemberIn(BaseModel):
    user_id: int


# --- projects ---
class ProjectIn(BaseModel):
    name: ProjectName
    description: LongText = ""
    team_id: int | None = None


class ProjectPatch(PatchModel):
    NULLABLE: ClassVar[frozenset[str]] = frozenset({"team_id"})

    name: ProjectName | None = None
    description: LongText | None = None
    team_id: int | None = None


class ProjectOut(ORMModel):
    id: int
    org_id: int
    team_id: int | None
    name: str
    description: str
    created_at: datetime


# --- tasks, comments, activity ---
class TaskIn(BaseModel):
    title: Title
    description: LongText = ""
    status: TaskStatus = TaskStatus.todo
    priority: TaskPriority = TaskPriority.medium
    assignee_id: int | None = None
    due_date: date | None = None


class TaskPatch(PatchModel):
    NULLABLE: ClassVar[frozenset[str]] = frozenset({"assignee_id", "due_date"})

    title: Title | None = None
    description: LongText | None = None
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    assignee_id: int | None = None
    due_date: date | None = None


class TaskOut(ORMModel):
    id: int
    project_id: int
    title: str
    description: str
    status: TaskStatus
    priority: TaskPriority
    assignee: UserOut | None
    created_by_id: int | None
    due_date: date | None
    created_at: datetime
    updated_at: datetime


class OrgTaskOut(TaskOut):
    project_name: str


class CommentIn(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]


class CommentOut(ORMModel):
    id: int
    body: str
    author: UserOut | None
    created_at: datetime


class ActivityOut(ORMModel):
    id: int
    project_id: int | None
    task_id: int | None
    action: str
    detail: dict
    actor: UserOut | None
    created_at: datetime


# --- analytics ---
class ProjectProgress(BaseModel):
    id: int
    name: str
    total: int
    completed: int


class Workload(BaseModel):
    user_id: int | None
    full_name: str
    open_tasks: int
    completed_tasks: int


class TrendPoint(BaseModel):
    day: date
    created: int
    completed: int


class Analytics(BaseModel):
    projects: int
    members: int
    tasks: int
    overdue: int
    by_status: dict[TaskStatus, int]
    by_priority: dict[TaskPriority, int]
    project_progress: list[ProjectProgress]
    workload: list[Workload]
    trend: list[TrendPoint]
