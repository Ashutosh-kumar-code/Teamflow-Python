import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api, query } from "../api";
import { ErrorText, Loading, Pager } from "../components/ui";
import { useAction, useDebounced, useLoad } from "../hooks";
import { Avatar, EmptyState, Icon, PageHeader } from "../components/visuals";
import type { Page, Project, Team } from "../types";
import { useOrg } from "./OrgLayout";

export default function Projects() {
  const { org, canManage } = useOrg();
  const [search, setSearch] = useState("");
  const [teamId, setTeamId] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const projects = useLoad(
    () => api<Page<Project>>(`/orgs/${org.id}/projects${query({ q, team_id: teamId, page, page_size: 12 })}`),
    [org.id, q, teamId, page],
  );
  const teams = useLoad(() => api<Team[]>(`/orgs/${org.id}/teams`), [org.id]);
  const [form, setForm] = useState({ name: "", description: "", team_id: "" });
  const { error, busy, run } = useAction();

  async function create(event: FormEvent) {
    event.preventDefault();
    const body = { ...form, team_id: form.team_id ? Number(form.team_id) : null };
    if (await run(() => api(`/orgs/${org.id}/projects`, { method: "POST", body }))) {
      setForm({ name: "", description: "", team_id: "" });
      setPage(1);
      projects.reload();
    }
  }

  const teamOptions = teams.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>);

  return (
    <>
      <PageHeader title="Projects" subtitle="Everything your teams are working on." />
      {canManage && (
        <form className="card row toolbar" onSubmit={create}>
          <input aria-label="Project name" placeholder="Project name" required maxLength={150} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="grow" aria-label="Description" placeholder="Description (optional)" maxLength={10000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <select aria-label="Team for new project" value={form.team_id} onChange={(e) => setForm({ ...form, team_id: e.target.value })}>
            <option value="">No team</option>
            {teamOptions}
          </select>
          <button disabled={busy}>
            <Icon name="plus" /> Create project
          </button>
        </form>
      )}
      <ErrorText message={error} />
      <div className="row filters">
        <input type="search" aria-label="Search projects" placeholder="Search projects…" maxLength={100} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select aria-label="Filter by team" value={teamId} onChange={(e) => { setTeamId(e.target.value); setPage(1); }}>
          <option value="">All teams</option>
          {teamOptions}
        </select>
      </div>
      {!projects.data ? (
        <Loading error={projects.error} />
      ) : (
        <>
          {projects.data.items.length === 0 && (
            <EmptyState icon="folder" title="No projects found">
              {canManage ? "Create your first project above." : "A manager can create one."}
            </EmptyState>
          )}
          <div className="grid">
            {projects.data.items.map((p) => (
              <Link key={p.id} to={String(p.id)} className="card project">
                <div className="row center-items">
                  <Avatar name={p.name} />
                  <h3>{p.name}</h3>
                </div>
                <p className="muted clamp">{p.description || "No description"}</p>
                <div className="row between">
                  <span className="badge">
                    {teams.data?.find((t) => t.id === p.team_id)?.name ?? "No team"}
                  </span>
                  <span className="open-link">
                    Open board <Icon name="arrow" size={15} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <Pager data={projects.data} onPage={setPage} />
        </>
      )}
    </>
  );
}
