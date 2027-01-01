import { FormEvent, useState } from "react";
import { api, query } from "../api";
import { useAction, useLoad } from "../hooks";
import { useAuth } from "../auth";
import {
  Activity, Comment, Member, Page, PRIORITIES, Role, STATUS_LABELS, STATUSES, Task, TaskStatus,
} from "../types";
import { ActivityList, ErrorText, Modal, Pager } from "./ui";
import { Avatar } from "./visuals";

interface Props {
  task: Task | null; // null = create a new task
  initialStatus?: TaskStatus;
  projectId: number;
  role: Role;
  members: Member[];
  onClose: () => void;
  onSaved: () => void;
}

export default function TaskModal({ task, initialStatus, projectId, role, members, onClose, onSaved }: Props) {
  const { user } = useAuth();
  const { error, busy, run } = useAction();
  const [form, setForm] = useState({
    title: task?.title ?? "",
    description: task?.description ?? "",
    status: task?.status ?? initialStatus ?? "todo",
    priority: task?.priority ?? "medium",
    assignee_id: task?.assignee?.id ?? null,
    due_date: task?.due_date ?? null,
  });

  // These mirror the server's rules; the API is what enforces them.
  const isMember = role === "member";
  const canEdit =
    !task || !isMember || task.created_by_id === user.id || task.assignee?.id === user.id;
  const canDelete = task && (!isMember || task.created_by_id === user.id);
  const assignable = members.filter(
    (m) => !isMember || m.user.id === user.id || m.user.id === form.assignee_id,
  );

  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save(event: FormEvent) {
    event.preventDefault();
    const ok = await run(() =>
      task
        ? api(`/tasks/${task.id}`, { method: "PATCH", body: form })
        : api(`/projects/${projectId}/tasks`, { method: "POST", body: form }),
    );
    if (ok) {
      onSaved();
      onClose();
    }
  }

  async function remove() {
    if (!task || !window.confirm(`Delete “${task.title}”?`)) return;
    if (await run(() => api(`/tasks/${task.id}`, { method: "DELETE" }))) {
      onSaved();
      onClose();
    }
  }

  return (
    <Modal title={task ? `Task #${task.id}` : "New task"} onClose={onClose}>
      <form onSubmit={save}>
        <fieldset disabled={!canEdit || busy}>
          <label>
            Title
            <input required maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <label>
            Description
            <textarea rows={4} maxLength={10000} value={form.description} onChange={(e) => set({ description: e.target.value })} />
          </label>
          <div className="row">
            <label>
              Status
              <select value={form.status} onChange={(e) => set({ status: e.target.value as Task["status"] })}>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </label>
            <label>
              Priority
              <select value={form.priority} onChange={(e) => set({ priority: e.target.value as Task["priority"] })}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p[0]!.toUpperCase() + p.slice(1)}</option>)}
              </select>
            </label>
            <label>
              Assignee
              <select
                value={form.assignee_id ?? ""}
                onChange={(e) => set({ assignee_id: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">Unassigned</option>
                {assignable.map((m) => <option key={m.user.id} value={m.user.id}>{m.user.full_name}</option>)}
              </select>
            </label>
            <label>
              Due date
              <input type="date" value={form.due_date ?? ""} onChange={(e) => set({ due_date: e.target.value || null })} />
            </label>
          </div>
        </fieldset>
        <ErrorText message={error} />
        {canEdit ? (
          <div className="row between">
            <button disabled={busy}>{task ? "Save changes" : "Create task"}</button>
            {canDelete && (
              <button type="button" className="danger" onClick={remove} disabled={busy}>
                Delete
              </button>
            )}
          </div>
        ) : (
          <p className="muted">You can edit only tasks you created or are assigned to.</p>
        )}
      </form>
      {task && <Discussion taskId={task.id} />}
    </Modal>
  );
}

function Discussion({ taskId }: { taskId: number }) {
  const [body, setBody] = useState("");
  const [page, setPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const comments = useLoad(
    () => api<Page<Comment>>(`/tasks/${taskId}/comments${query({ page, page_size: 10 })}`),
    [taskId, page],
  );
  const history = useLoad(
    () => api<Page<Activity>>(`/tasks/${taskId}/activity${query({ page: historyPage, page_size: 10 })}`),
    [taskId, historyPage],
  );
  const { error, busy, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => api(`/tasks/${taskId}/comments`, { method: "POST", body: { body } }))) {
      setBody("");
      setPage(1);
      comments.reload();
      history.reload();
    }
  }

  return (
    <>
      <h3>Comments</h3>
      <form className="row" onSubmit={submit}>
        <input className="grow" aria-label="Comment" placeholder="Write a comment…" required maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
        <button disabled={busy || !body.trim()}>Post</button>
      </form>
      <ErrorText message={error || comments.error} />
      <ul className="list">
        {comments.data?.items.map((c) => (
          <li key={c.id} className="comment">
            <Avatar name={c.author?.full_name ?? "Deleted user"} size="sm" />
            <div className="bubble">
              <strong>{c.author?.full_name ?? "Deleted user"}</strong>{" "}
              <small className="muted">{new Date(c.created_at).toLocaleString()}</small>
              <p className="pre">{c.body}</p>
            </div>
          </li>
        ))}
      </ul>
      {comments.data && <Pager data={comments.data} onPage={setPage} />}

      <h3>History</h3>
      {history.data && (
        <>
          <ActivityList items={history.data.items} />
          <Pager data={history.data} onPage={setHistoryPage} />
        </>
      )}
    </>
  );
}
