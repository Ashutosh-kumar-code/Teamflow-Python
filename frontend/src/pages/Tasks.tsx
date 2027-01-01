import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, query } from "../api";
import { useAuth } from "../auth";
import TaskModal from "../components/TaskModal";
import TaskTable from "../components/TaskTable";
import { Loading, Pager } from "../components/ui";
import { PageHeader } from "../components/visuals";
import { useDebounced, useLoad } from "../hooks";
import { Member, OrgTask, Page, PRIORITIES, STATUS_LABELS, STATUSES } from "../types";
import { useOrg } from "./OrgLayout";

export default function Tasks() {
  const { org } = useOrg();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const mine = params.has("mine");
  const search = params.get("q") ?? "";
  const q = useDebounced(search);
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [paging, setPaging] = useState({ key: "", page: 1 });
  // Any filter change goes back to the first page.
  const key = `${mine}|${q}|${status}|${priority}`;
  const page = paging.key === key ? paging.page : 1;
  const [open, setOpen] = useState<OrgTask | null>(null);

  const tasks = useLoad(
    () =>
      api<Page<OrgTask>>(
        `/orgs/${org.id}/tasks${query({ q, status, priority, assignee_id: mine ? user.id : undefined, page, page_size: 15 })}`,
      ),
    [org.id, key, page],
  );
  const members = useLoad(() => api<Member[]>(`/orgs/${org.id}/members`), [org.id]);

  function setSearch(value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set("q", value);
    else next.delete("q");
    setParams(next, { replace: true });
  }

  return (
    <>
      <PageHeader
        title={mine ? "My tasks" : "All tasks"}
        subtitle={mine ? "Everything assigned to you." : "Every task across your projects."}
      />
      <div className="row filters">
        <input type="search" aria-label="Search tasks" placeholder="Search tasks…" maxLength={100} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <select aria-label="Filter by priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p[0]!.toUpperCase() + p.slice(1)}</option>)}
        </select>
      </div>

      {!tasks.data ? (
        <Loading error={tasks.error} />
      ) : (
        <div className="card flush">
          <TaskTable tasks={tasks.data.items} onOpen={setOpen} />
          <Pager data={tasks.data} onPage={(next) => setPaging({ key, page: next })} />
        </div>
      )}

      {open && (
        <TaskModal
          task={open}
          projectId={open.project_id}
          role={org.role}
          members={members.data ?? []}
          onClose={() => setOpen(null)}
          onSaved={tasks.reload}
        />
      )}
    </>
  );
}
