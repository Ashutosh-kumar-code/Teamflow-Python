import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import TaskModal from "../components/TaskModal";
import TaskTable from "../components/TaskTable";
import TrendChart from "../components/TrendChart";
import { Loading } from "../components/ui";
import { Avatar, EmptyState, Icon, IconName, PageHeader } from "../components/visuals";
import { useLoad } from "../hooks";
import { Analytics, Member, OrgTask, Page, PRIORITIES, STATUS_LABELS, STATUSES } from "../types";
import { useOrg } from "./OrgLayout";

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export default function Dashboard() {
  const { org } = useOrg();
  const { user } = useAuth();
  const analytics = useLoad(() => api<Analytics>(`/orgs/${org.id}/analytics`), [org.id]);
  const recent = useLoad(() => api<Page<OrgTask>>(`/orgs/${org.id}/tasks?page_size=6`), [org.id]);
  const members = useLoad(() => api<Member[]>(`/orgs/${org.id}/members`), [org.id]);
  const [open, setOpen] = useState<OrgTask | null>(null);

  const data = analytics.data;
  if (!data) return <Loading error={analytics.error} />;

  const stats: [string, number, IconName, string, string][] = [
    ["Total tasks", data.tasks, "list", "violet", `across ${data.projects} project${data.projects === 1 ? "" : "s"}`],
    ["Completed", data.by_status.completed, "check", "green",
      `${data.tasks ? Math.round((data.by_status.completed / data.tasks) * 100) : 0}% of all tasks`],
    ["In progress", data.by_status.in_progress, "clock", "blue", `${data.by_status.todo} still to do`],
    ["Overdue", data.overdue, "alert", "red", data.overdue ? "needs attention" : "all on schedule"],
  ];
  const busiest = Math.max(1, ...data.workload.map((w) => w.open_tasks + w.completed_tasks));

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.full_name.split(" ")[0]}!`}
        subtitle={`Here is what's happening at ${org.name} today.`}
      >
        <span className="date-chip">
          <Icon name="calendar" size={15} />
          {new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
        </span>
        <Link className="button" to="projects">
          <Icon name="folder" size={16} /> Open projects
        </Link>
      </PageHeader>

      <div className="grid stats">
        {stats.map(([label, value, icon, tone, note]) => (
          <div className="card stat-card" key={label}>
            <div className="row between">
              <span className="stat-label">{label}</span>
              <span className={`stat-icon ${tone}`}>
                <Icon name={icon} size={17} />
              </span>
            </div>
            <div className="stat">{value}</div>
            <small className="muted">{note}</small>
          </div>
        ))}
      </div>

      <div className="dash-grid">
        <section className="card">
          <h3>Task progress</h3>
          <p className="muted small">Last 14 days</p>
          <TrendChart points={data.trend} />
        </section>
        <section className="card">
          <h3>Tasks by status</h3>
          <Donut data={data} />
        </section>

        <section className="card">
          <div className="row between">
            <h3>Recent tasks</h3>
            <Link className="open-link" to="tasks">
              View all <Icon name="arrow" size={14} />
            </Link>
          </div>
          {recent.data ? <TaskTable tasks={recent.data.items} onOpen={setOpen} /> : <Loading error={recent.error} />}
        </section>
        <section className="card">
          <h3>Team workload</h3>
          <div className="legend">
            <span><i className="swatch open" /> Open</span>
            <span><i className="swatch done" /> Completed</span>
          </div>
          {data.workload.length === 0 && <EmptyState icon="users" title="No tasks yet" />}
          {data.workload.map((w) => (
            <div className="load" key={w.user_id ?? "none"} title={`${w.full_name}: ${w.open_tasks} open, ${w.completed_tasks} completed`}>
              <Avatar name={w.full_name} size="sm" />
              <div className="grow">
                <div className="row between">
                  <span>{w.full_name}</span>
                  <small className="muted">{w.open_tasks} / {w.completed_tasks}</small>
                </div>
                <span className="track stacked">
                  {w.open_tasks > 0 && <span className="fill open" style={{ width: `${(w.open_tasks / busiest) * 100}%` }} />}
                  {w.completed_tasks > 0 && <span className="fill done" style={{ width: `${(w.completed_tasks / busiest) * 100}%` }} />}
                </span>
              </div>
            </div>
          ))}
        </section>

        <section className="card">
          <h3>Project progress</h3>
          {data.project_progress.length === 0 && <EmptyState icon="folder" title="No projects yet" />}
          {data.project_progress.map((p) => (
            <Bar key={p.id} label={p.name} value={p.completed} max={p.total} text={`${p.completed} of ${p.total} done`} />
          ))}
        </section>
        <section className="card cap">
          <h3>Tasks by priority</h3>
          {PRIORITIES.map((p) => (
            <Bar key={p} label={p} value={data.by_priority[p]} max={data.tasks} />
          ))}
        </section>
      </div>

      {open && (
        <TaskModal
          task={open}
          projectId={open.project_id}
          role={org.role}
          members={members.data ?? []}
          onClose={() => setOpen(null)}
          onSaved={() => {
            analytics.reload();
            recent.reload();
          }}
        />
      )}
    </>
  );
}

function Donut({ data }: { data: Analytics }) {
  const radius = 54;
  const length = 2 * Math.PI * radius;
  const present = STATUSES.filter((s) => data.by_status[s] > 0).length;
  const gap = present > 1 ? 2 : 0; // surface gap between segments
  let offset = 0;

  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 140 140" className="donut" role="img" aria-label="Tasks by status">
        <circle cx="70" cy="70" r={radius} className="donut-track" />
        {STATUSES.map((s) => {
          const value = data.by_status[s];
          if (!value) return null;
          const size = (value / data.tasks) * length;
          const start = offset;
          offset += size;
          return (
            <circle
              key={s}
              cx="70"
              cy="70"
              r={radius}
              className={`donut-segment ${s}`}
              strokeDasharray={`${Math.max(size - gap, 0)} ${length}`}
              strokeDashoffset={-start}
              transform="rotate(-90 70 70)"
            >
              <title>{`${STATUS_LABELS[s]}: ${value} of ${data.tasks} tasks`}</title>
            </circle>
          );
        })}
        <text x="70" y="70" className="donut-total">{data.tasks}</text>
        <text x="70" y="89" className="donut-caption">tasks</text>
      </svg>
      <ul className="donut-legend">
        {STATUSES.map((s) => (
          <li key={s}>
            <i className={`swatch ${s}`} />
            <span className="grow">{STATUS_LABELS[s]}</span>
            <strong>{data.by_status[s]}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Bar({ label, value, max, text }: { label: string; value: number; max: number; text?: string }) {
  return (
    <div className="bar-row" title={`${label}: ${text ?? `${value} of ${max} tasks`}`}>
      <span className="bar-label">{label}</span>
      <span className="track">
        {value > 0 && <span className="fill open" style={{ width: `${(value / max) * 100}%` }} />}
      </span>
      <span className="bar-value">{text ?? value}</span>
    </div>
  );
}
