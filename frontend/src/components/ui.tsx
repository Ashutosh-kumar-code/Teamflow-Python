import { ReactNode, useEffect } from "react";
import type { Activity, Page } from "../types";
import { STATUS_LABELS, TaskStatus } from "../types";
import { Avatar, EmptyState, Icon } from "./visuals";

export function ErrorText({ message }: { message: string }) {
  return message ? (
    <p className="error" role="alert">
      {message}
    </p>
  ) : null;
}

export function Loading({ error }: { error: string }) {
  return error ? (
    <ErrorText message={error} />
  ) : (
    <div className="loading" role="status">
      <span className="spinner" /> Loading…
    </div>
  );
}

export function Pager<T>({ data, onPage }: { data: Page<T>; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(data.total / data.page_size));
  if (pages === 1 && data.page === 1) return null;
  return (
    <div className="pager">
      <button className="secondary" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>
        Previous
      </button>
      <span className="muted">
        Page {data.page} of {pages}
      </span>
      <button className="secondary" disabled={data.page >= pages} onClick={() => onPage(data.page + 1)}>
        Next
      </button>
    </div>
  );
}

export function Modal({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="row between">
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close" title="Close">
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

function describe({ action, detail }: Activity): string {
  const label = (v?: string | null) => (v ? (STATUS_LABELS[v as TaskStatus] ?? v) : "none");
  const subject = detail.title ?? detail.name ?? "";
  switch (action) {
    case "task.updated": {
      const changes = Object.entries(detail.changes ?? {}).map(([field, c]) =>
        field === "description"
          ? "edited the description"
          : `${field.replace("_", " ")}: ${label(c.from)} → ${label(c.to)}`,
      );
      return `updated “${subject}” (${changes.join(", ")})`;
    }
    case "comment.added":
      return `commented on “${subject}”`;
    case "member.added":
      return `added ${subject} as ${detail.role}`;
    case "member.role_changed":
      return `made ${subject} ${detail.role}`;
    case "member.removed":
      return `removed ${subject}`;
    default: {
      const [kind, verb] = action.split(".");
      return `${verb} ${kind} “${subject}”`;
    }
  }
}

export function ActivityList({ items }: { items: Activity[] }) {
  if (!items.length) return <EmptyState icon="activity" title="No activity yet" />;
  return (
    <ul className="list timeline">
      {items.map((a) => (
        <li key={a.id}>
          <Avatar name={a.actor?.full_name ?? "Someone"} size="sm" />
          <div className="grow">
            <div>
              <strong>{a.actor?.full_name ?? "Someone"}</strong> {describe(a)}
            </div>
            <small className="muted">{new Date(a.created_at).toLocaleString()}</small>
          </div>
        </li>
      ))}
    </ul>
  );
}
