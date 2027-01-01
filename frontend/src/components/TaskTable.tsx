import { STATUS_LABELS, Task } from "../types";
import { Avatar, EmptyState } from "./visuals";

export function isOverdue(task: Task): boolean {
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
  return task.status !== "completed" && task.due_date !== null && task.due_date < today;
}

export default function TaskTable<T extends Task & { project_name?: string }>({ tasks, onOpen }: {
  tasks: T[];
  onOpen: (task: T) => void;
}) {
  if (!tasks.length) return <EmptyState icon="check" title="No tasks found" />;
  const showProject = tasks.some((t) => t.project_name);
  return (
    <div className="table-scroll">
      <table className="task-table">
        <thead>
          <tr>
            <th>Task</th>
            {showProject && <th>Project</th>}
            <th>Status</th>
            <th>Priority</th>
            <th>Assignee</th>
            <th>Due</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <tr key={task.id} onClick={() => onOpen(task)}>
              <td>
                <button className="cell-button" onClick={(e) => { e.stopPropagation(); onOpen(task); }}>
                  {task.title}
                </button>
              </td>
              {showProject && <td className="muted">{task.project_name}</td>}
              <td><span className={`pill ${task.status}`}>{STATUS_LABELS[task.status]}</span></td>
              <td><span className={`badge ${task.priority}`}>{task.priority}</span></td>
              <td>
                <span className="assignee">
                  {task.assignee && <Avatar name={task.assignee.full_name} size="sm" />}
                  {task.assignee?.full_name ?? <span className="muted">Unassigned</span>}
                </span>
              </td>
              <td className={isOverdue(task) ? "late" : "muted"}>{task.due_date ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
