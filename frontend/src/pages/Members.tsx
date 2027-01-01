import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { ErrorText, Loading } from "../components/ui";
import { useAction, useLoad } from "../hooks";
import { Avatar, Icon, PageHeader } from "../components/visuals";
import { Member, Role, ROLES } from "../types";
import { useOrg } from "./OrgLayout";

export default function Members() {
  const { org } = useOrg();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = org.role === "admin";
  const members = useLoad(() => api<Member[]>(`/orgs/${org.id}/members`), [org.id]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("member");
  const { error, busy, run } = useAction();
  const base = `/orgs/${org.id}/members`;

  async function add(event: FormEvent) {
    event.preventDefault();
    if (await run(() => api(base, { method: "POST", body: { email, role } }))) {
      setEmail("");
      members.reload();
    }
  }

  async function changeRole(member: Member, next: Role) {
    if (await run(() => api(`${base}/${member.user.id}`, { method: "PATCH", body: { role: next } }))) {
      // Changing your own role changes what you can see, so reload everything.
      if (member.user.id === user.id) window.location.reload();
      else members.reload();
    }
  }

  async function remove(member: Member) {
    const self = member.user.id === user.id;
    if (!window.confirm(self ? `Leave ${org.name}?` : `Remove ${member.user.full_name}?`)) return;
    if (await run(() => api(`${base}/${member.user.id}`, { method: "DELETE" }))) {
      if (self) navigate("/");
      else members.reload();
    }
  }

  if (!members.data) return <Loading error={members.error} />;
  return (
    <>
      <PageHeader title="Members" subtitle={`${members.data.length} people in this organization.`} />
      {isAdmin && (
        <form className="card row toolbar" onSubmit={add}>
          <input className="grow" type="email" aria-label="Member email" placeholder="Email of a registered user" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
          <button disabled={busy}>
            <Icon name="plus" /> Add member
          </button>
        </form>
      )}
      <ErrorText message={error} />
      <div className="card table-card">
      <table>
        <thead>
          <tr><th>Name</th><th>Email</th><th>Role</th><th /></tr>
        </thead>
        <tbody>
          {members.data.map((m) => (
            <tr key={m.user.id}>
              <td>
                <span className="assignee">
                  <Avatar name={m.user.full_name} size="sm" /> {m.user.full_name}
                </span>
              </td>
              <td>{m.user.email}</td>
              <td>
                {isAdmin ? (
                  <select aria-label={`Role of ${m.user.full_name}`} value={m.role} onChange={(e) => changeRole(m, e.target.value as Role)}>
                    {ROLES.map((r) => <option key={r}>{r}</option>)}
                  </select>
                ) : (
                  <span className="badge">{m.role}</span>
                )}
              </td>
              <td>
                {(isAdmin || m.user.id === user.id) && (
                  <button className="link" onClick={() => remove(m)}>
                    {m.user.id === user.id ? "Leave" : "Remove"}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}
