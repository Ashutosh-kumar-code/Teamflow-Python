import { FormEvent, useState } from "react";
import { api, tokens } from "../api";
import { ErrorText } from "../components/ui";
import { Icon, IconName, Logo } from "../components/visuals";
import { useAction } from "../hooks";

const FEATURES: [IconName, string, string][] = [
  ["check", "Visual task boards", "Move work from Todo to Completed."],
  ["users", "Teams and roles", "Admins, managers and members."],
  ["dashboard", "Live analytics", "See progress and workload at a glance."],
];

export default function AuthPage({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const [registering, setRegistering] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", password: "" });
  const { error, busy, run } = useAction();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      if (registering) await api("/auth/register", { method: "POST", body: form });
      tokens.set(await api("/auth/login", { method: "POST", body: form }));
      await onSignedIn();
    });
  };

  const field = (name: keyof typeof form) => ({
    value: form[name],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }),
  });

  return (
    <div className="auth">
      <section className="auth-hero">
        <Logo />
        <h1>Plan projects. Ship together.</h1>
        <p>One workspace for your teams, projects and tasks.</p>
        <ul>
          {FEATURES.map(([icon, title, text]) => (
            <li key={title}>
              <span className="hero-icon">
                <Icon name={icon} size={20} />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{text}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <main className="auth-main">
        <div className="auth-box">
          <h2>{registering ? "Create your account" : "Welcome back"}</h2>
          <p className="muted">
            {registering ? "It takes less than a minute." : "Sign in to continue to your workspace."}
          </p>
          <form onSubmit={submit}>
            {registering && (
              <label>
                Full name
                <input required maxLength={100} autoComplete="name" placeholder="Your name" {...field("full_name")} />
              </label>
            )}
            <label>
              Email
              <input type="email" required autoComplete="email" placeholder="you@company.com" {...field("email")} />
            </label>
            <label>
              Password
              <input
                type="password"
                required
                minLength={registering ? 8 : 1}
                maxLength={128}
                placeholder={registering ? "At least 8 characters" : "Your password"}
                autoComplete={registering ? "new-password" : "current-password"}
                {...field("password")}
              />
            </label>
            <ErrorText message={error} />
            <button className="block" disabled={busy}>
              {registering ? "Create account" : "Sign in"}
            </button>
          </form>
          <button className="link" onClick={() => setRegistering(!registering)}>
            {registering ? "I already have an account" : "Create a new account"}
          </button>
        </div>
      </main>
    </div>
  );
}
