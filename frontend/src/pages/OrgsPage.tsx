import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { ErrorText, Loading } from "../components/ui";
import { Avatar, EmptyState, Icon } from "../components/visuals";
import { useAction, useLoad } from "../hooks";
import type { Org } from "../types";

export default function OrgsPage() {
  const { user } = useAuth();
  const orgs = useLoad(() => api<Org[]>("/orgs"), []);
  const [name, setName] = useState("");
  const { error, busy, run } = useAction();

  async function create(event: FormEvent) {
    event.preventDefault();
    if (await run(() => api("/orgs", { method: "POST", body: { name } }))) {
      setName("");
      orgs.reload();
    }
  }

  return (
    <>
      <section className="welcome">
        <div>
          <h1>Hello, {user.full_name.split(" ")[0]} 👋</h1>
          <p>Choose a workspace, or create a new organization.</p>
        </div>
        <form className="row center-items" onSubmit={create}>
          <input aria-label="Organization name" placeholder="New organization name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="on-dark" disabled={busy}>
            <Icon name="plus" /> Create
          </button>
        </form>
      </section>
      <ErrorText message={error} />
      <h3 className="section-title">Your organizations</h3>
      {!orgs.data ? (
        <Loading error={orgs.error} />
      ) : orgs.data.length === 0 ? (
        <EmptyState icon="building" title="No organizations yet">
          Create one above, or ask an admin to add you by your email.
        </EmptyState>
      ) : (
        <div className="grid">
          {orgs.data.map((org) => (
            <Link key={org.id} to={`/orgs/${org.id}`} className="card tile">
              <Avatar name={org.name} size="lg" />
              <div className="grow">
                <h3>{org.name}</h3>
                <span className={`badge role-${org.role}`}>{org.role}</span>
              </div>
              <Icon name="arrow" />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
