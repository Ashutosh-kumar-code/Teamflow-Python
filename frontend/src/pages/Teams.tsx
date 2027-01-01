import { FormEvent, useState } from "react";
import { api } from "../api";
import { ErrorText, Loading } from "../components/ui";
import { useAction, useLoad } from "../hooks";
import { Avatar, EmptyState, Icon, PageHeader } from "../components/visuals";
import type { Member, Team } from "../types";
import { useOrg } from "./OrgLayout";

export default function Teams() {
  const { org, canManage } = useOrg();
  const teams = useLoad(() => api<Team[]>(`/orgs/${org.id}/teams`), [org.id]);
  const members = useLoad(() => api<Member[]>(`/orgs/${org.id}/members`), [org.id]);
  const [name, setName] = useState("");
  const { error, run } = useAction();
  const base = `/orgs/${org.id}/teams`;

  const act = async (action: () => Promise<unknown>) => {
    const ok = await run(action);
    if (ok) teams.reload();
    return ok;
  };

  async function create(event: FormEvent) {
    event.preventDefault();
    if (await act(() => api(base, { method: "POST", body: { name } }))) setName("");
  }

  if (!teams.data) return <Loading error={teams.error} />;
  return (
    <>
      <PageHeader title="Teams" subtitle="Group people who work together." />
      {canManage && (
        <form className="card row toolbar" onSubmit={create}>
          <input aria-label="Team name" placeholder="New team name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
          <button>
            <Icon name="plus" /> Create team
          </button>
        </form>
      )}
      <ErrorText message={error} />
      {teams.data.length === 0 && <EmptyState icon="users" title="No teams yet" />}
      <div className="grid">
        {teams.data.map((team) => (
          <section className="card" key={team.id}>
            <div className="row between">
              <div className="row center-items">
                <Avatar name={team.name} />
                <h3>{team.name}</h3>
              </div>
              {canManage && (
                <button className="link" onClick={() => window.confirm(`Delete team “${team.name}”?`) && act(() => api(`${base}/${team.id}`, { method: "DELETE" }))}>
                  Delete
                </button>
              )}
            </div>
            <ul className="list">
              {team.members.map((u) => (
                <li key={u.id}>
                  <span className="assignee">
                    <Avatar name={u.full_name} size="sm" /> {u.full_name}
                  </span>
                  {canManage && (
                    <button className="link" onClick={() => act(() => api(`${base}/${team.id}/members/${u.id}`, { method: "DELETE" }))}>
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {canManage && (
              <select
                aria-label={`Add member to ${team.name}`}
                value=""
                onChange={(e) => act(() => api(`${base}/${team.id}/members`, { method: "POST", body: { user_id: Number(e.target.value) } }))}
              >
                <option value="" disabled>Add member…</option>
                {members.data
                  ?.filter((m) => !team.members.some((u) => u.id === m.user.id))
                  .map((m) => <option key={m.user.id} value={m.user.id}>{m.user.full_name}</option>)}
              </select>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
