import { DragEvent, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, query } from "../api";
import { useAuth } from "../auth";
import TaskModal from "../components/TaskModal";
import TaskTable, { isOverdue } from "../components/TaskTable";
import { ErrorText, Loading, Pager } from "../components/ui";
import { Avatar, Icon, PageHeader } from "../components/visuals";
import { useAction, useDebounced, useLoad } from "../hooks";
import {
  Member, Page, PRIORITIES, Project, STATUS_LABELS, STATUSES, Task, TaskStatus,
} from "../types";
import { useOrg } from "./OrgLayout";

type Filters = { q: string; priority: string; assignee_id: string };
type Editor = { task: Task | null; status?: TaskStatus };
const DRAG_TYPE = "application/x-teamflow-task";

export default function Board() {
  const { org, canManage } = useOrg();
  const { projectId } = useParams();
  const navigate = useNavigate();
  const project = useLoad(() => api<Project>(`/projects/${projectId}`), [projectId]);
  const members = useLoad(() => api<Member[]>(`/orgs/${org.id}/members`), [org.id]);
  const [filters, setFilters] = useState<Filters>({ q: "", priority: "", assignee_id: "" });
  const q = useDebounced(filters.q);
  const [view, setView] = useState<"board" | "list">("board");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [version, setVersion] = useState(0);
  const { error, run } = useAction();
  const refresh = () => setVersion((v) => v + 1);

  if (!project.data || project.data.id !== Number(projectId)) return <Loading error={project.error} />;
  if (project.data.org_id !== org.id) return <ErrorText message="Not found" />;

  async function remove() {
    if (!window.confirm(`Delete “${project.data!.name}” and all of its tasks?`)) return;
    if (await run(() => api(`/projects/${projectId}`, { method: "DELETE" }))) {
      navigate(`/orgs/${org.id}/projects`);
    }
  }

  async function move(taskId: number, status: TaskStatus) {
    // The server checks permissions; a refusal is shown above the board.
    await run(() => api(`/tasks/${taskId}`, { method: "PATCH", body: { status } }));
    refresh();
  }

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const filterKey = `${projectId}|${q}|${filters.priority}|${filters.assignee_id}`;
  const active: Filters = { ...filters, q };

  return (
    <>
      <PageHeader title={project.data.name} subtitle={project.data.description}>
        <button onClick={() => setEditor({ task: null })}>
          <Icon name="plus" size={16} /> New task
        </button>
        {canManage && (
          <button className="danger" onClick={remove}>
            <Icon name="trash" size={16} /> Delete project
          </button>
        )}
      </PageHeader>

      <div className="view-bar">
        <div className="view-tabs" role="group" aria-label="View">
          <button className={view === "board" ? "active" : ""} aria-pressed={view === "board"} onClick={() => setView("board")}>
            <Icon name="board" size={16} /> Board
          </button>
          <button className={view === "list" ? "active" : ""} aria-pressed={view === "list"} onClick={() => setView("list")}>
            <Icon name="list" size={16} /> List
          </button>
        </div>
        <div className="row filters">
          <input type="search" aria-label="Search tasks" placeholder="Search tasks…" maxLength={100} value={filters.q} onChange={(e) => set({ q: e.target.value })} />
          <select aria-label="Filter by priority" value={filters.priority} onChange={(e) => set({ priority: e.target.value })}>
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{p[0]!.toUpperCase() + p.slice(1)}</option>)}
          </select>
          <select aria-label="Filter by assignee" value={filters.assignee_id} onChange={(e) => set({ assignee_id: e.target.value })}>
            <option value="">Anyone</option>
            {members.data?.map((m) => <option key={m.user.id} value={m.user.id}>{m.user.full_name}</option>)}
          </select>
        </div>
      </div>
      <ErrorText message={error} />

      {view === "board" ? (
        <div className="board">
          {STATUSES.map((status) => (
            <Column
              key={`${status}|${filterKey}`}
              projectId={Number(projectId)}
              status={status}
              filters={active}
              version={version}
              onOpen={(task) => setEditor({ task })}
              onAdd={() => setEditor({ task: null, status })}
              onDrop={(id) => move(id, status)}
            />
          ))}
        </div>
      ) : (
        <ListView
          key={filterKey}
          projectId={Number(projectId)}
          filters={active}
          version={version}
          onOpen={(task) => setEditor({ task })}
        />
      )}

      {editor && (
        <TaskModal
          task={editor.task}
          initialStatus={editor.status}
          projectId={Number(projectId)}
          role={org.role}
          members={members.data ?? []}
          onClose={() => setEditor(null)}
          onSaved={refresh}
        />
      )}
    </>
  );
}

function ListView({ projectId, filters, version, onOpen }: {
  projectId: number;
  filters: Filters;
  version: number;
  onOpen: (task: Task) => void;
}) {
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(
    () => api<Page<Task>>(`/projects/${projectId}/tasks${query({ ...filters, page, page_size: 15 })}`),
    [projectId, page, version],
  );
  if (!data) return <Loading error={error} />;
  return (
    <div className="card flush">
      <TaskTable tasks={data.items} onOpen={onOpen} />
      <Pager data={data} onPage={setPage} />
    </div>
  );
}

function Column({ projectId, status, filters, version, onOpen, onAdd, onDrop }: {
  projectId: number;
  status: TaskStatus;
  filters: Filters;
  version: number;
  onOpen: (task: Task) => void;
  onAdd: () => void;
  onDrop: (taskId: number) => void;
}) {
  const { org } = useOrg();
  const { user } = useAuth();
  // The parent remounts columns when filters change, which resets the page.
  const [page, setPage] = useState(1);
  const [over, setOver] = useState(false);
  const { data, error } = useLoad(
    () => api<Page<Task>>(`/projects/${projectId}/tasks${query({ ...filters, status, page, page_size: 20 })}`),
    [projectId, page, version],
  );
  // If the last item on a page moved away, step back.
  if (data && data.items.length === 0 && data.total > 0 && data.page === page && page > 1) {
    setPage(page - 1);
  }

  const canMove = (task: Task) =>
    org.role !== "member" || task.created_by_id === user.id || task.assignee?.id === user.id;
  const isTask = (e: DragEvent) => e.dataTransfer.types.includes(DRAG_TYPE);

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    const [id, from] = event.dataTransfer.getData(DRAG_TYPE).split(":");
    if (id && from !== status) onDrop(Number(id));
  }

  return (
    <section
      className={`column ${status} ${over ? "over" : ""}`}
      onDragOver={(e) => {
        if (!isTask(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={drop}
    >
      <h3>
        <i className={`swatch ${status}`} />
        {STATUS_LABELS[status]} <span className="count">{data?.total ?? ""}</span>
        <button className="icon-button add" aria-label={`Add task to ${STATUS_LABELS[status]}`} title="Add task" onClick={onAdd}>
          <Icon name="plus" size={16} />
        </button>
      </h3>
      <ErrorText message={error} />
      {data?.items.map((task) => (
        <button
          key={task.id}
          className="task"
          draggable={canMove(task)}
          onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, `${task.id}:${task.status}`)}
          onClick={() => onOpen(task)}
        >
          <span className="row between">
            <span className={`badge ${task.priority}`}>{task.priority}</span>
            <small className="muted">#{task.id}</small>
          </span>
          <span className="task-title">{task.title}</span>
          {task.description && <span className="muted clamp small">{task.description}</span>}
          <span className="row between meta">
            <span className="assignee">
              {task.assignee && <Avatar name={task.assignee.full_name} size="sm" />}
              {task.assignee?.full_name ?? "Unassigned"}
            </span>
            {task.due_date && (
              <span className={`due ${isOverdue(task) ? "late" : ""}`}>
                <Icon name="calendar" size={13} />
                {isOverdue(task) ? "Overdue " : ""}
                {task.due_date}
              </span>
            )}
          </span>
        </button>
      ))}
      <button className="add-row" onClick={onAdd}>
        <Icon name="plus" size={15} /> Add new task
      </button>
    </section>
  );
}
