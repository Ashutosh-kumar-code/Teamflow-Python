import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useLoad } from "../hooks";
import type { Member, Org, Page, Project } from "../types";
import { Avatar, Icon, IconName, Logo, toneOf } from "./visuals";

function Item({ to, icon, label, end }: { to: string; icon: IconName; label: string; end?: boolean }) {
  return (
    <NavLink to={to} end={end}>
      <Icon name={icon} size={17} /> {label}
    </NavLink>
  );
}

export default function Sidebar({ orgId }: { orgId?: string }) {
  const { user, logout } = useAuth();
  return (
    <aside className="sidebar">
      <Link to="/" className="brand">
        <Logo />
      </Link>
      {orgId ? (
        <Workspace key={orgId} orgId={orgId} />
      ) : (
        <nav className="side-nav">
          <Item to="/" icon="home" label="Organizations" end />
        </nav>
      )}
      <div className="side-user">
        <Avatar name={user.full_name} />
        <div className="side-user-text">
          <strong>{user.full_name}</strong>
          <small>{user.email}</small>
        </div>
        <button className="icon-button" onClick={logout} aria-label="Log out" title="Log out">
          <Icon name="logout" />
        </button>
      </div>
    </aside>
  );
}

function Workspace({ orgId }: { orgId: string }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const orgs = useLoad(() => api<Org[]>("/orgs"), [orgId]);
  // Reload on navigation so new projects and members show up.
  const projects = useLoad(() => api<Page<Project>>(`/orgs/${orgId}/projects?page_size=6`), [pathname]);
  const members = useLoad(() => api<Member[]>(`/orgs/${orgId}/members`), [pathname]);
  const base = `/orgs/${orgId}`;
  const mine = pathname === `${base}/tasks` && new URLSearchParams(search).has("mine");
  const allTasks = pathname === `${base}/tasks` && !mine;

  return (
    <>
      <select
        className="org-switch"
        aria-label="Switch organization"
        value={orgId}
        onChange={(e) => navigate(e.target.value ? `/orgs/${e.target.value}` : "/")}
      >
        {orgs.data?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        <option value="">All organizations…</option>
      </select>

      <nav className="side-nav tabs">
        <Item to={base} icon="home" label="Dashboard" end />
        <Link to={`${base}/tasks?mine=1`} className={mine ? "active" : ""}>
          <Icon name="check" size={17} /> My tasks
        </Link>
        <Link to={`${base}/tasks`} className={allTasks ? "active" : ""}>
          <Icon name="list" size={17} /> All tasks
        </Link>
        <Item to={`${base}/projects`} icon="folder" label="Projects" end />
        <Item to={`${base}/teams`} icon="users" label="Teams" />
        <Item to={`${base}/members`} icon="user" label="Members" />
        <Item to={`${base}/activity`} icon="activity" label="Activity" />
      </nav>

      {!!projects.data?.items.length && (
        <nav className="side-nav side-section">
          <span className="side-title">Recent projects</span>
          {projects.data.items.map((p) => (
            <NavLink key={p.id} to={`${base}/projects/${p.id}`}>
              <i className={`project-dot tone-${toneOf(p.name)}`} />
              <span className="ellipsis">{p.name}</span>
            </NavLink>
          ))}
        </nav>
      )}

      {!!members.data?.length && (
        <div className="side-section">
          <span className="side-title">People</span>
          <Link to={`${base}/members`} className="avatar-stack" aria-label="View members">
            {members.data.slice(0, 6).map((m) => <Avatar key={m.user.id} name={m.user.full_name} size="sm" />)}
            {members.data.length > 6 && <span className="more">+{members.data.length - 6}</span>}
          </Link>
        </div>
      )}
    </>
  );
}
