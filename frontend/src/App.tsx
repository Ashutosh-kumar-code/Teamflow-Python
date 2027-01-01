import { FormEvent, useState } from "react";
import { Navigate, Route, Routes, useLocation, useMatch, useNavigate } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import { Icon } from "./components/visuals";
import ActivityPage from "./pages/ActivityPage";
import Board from "./pages/Board";
import Dashboard from "./pages/Dashboard";
import Members from "./pages/Members";
import OrgLayout from "./pages/OrgLayout";
import OrgsPage from "./pages/OrgsPage";
import Projects from "./pages/Projects";
import Tasks from "./pages/Tasks";
import Teams from "./pages/Teams";

export default function App() {
  const orgId = useMatch("/orgs/:orgId/*")?.params.orgId;

  return (
    <div className="shell">
      <Sidebar orgId={orgId} />
      <div className="workspace">
        {orgId && <TopSearch key={orgId} orgId={orgId} />}
        <main className="content">
          <Routes>
            <Route path="/" element={<OrgsPage />} />
            <Route path="/orgs/:orgId" element={<OrgLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="tasks" element={<Tasks />} />
              <Route path="projects" element={<Projects />} />
              <Route path="projects/:projectId" element={<Board />} />
              <Route path="teams" element={<Teams />} />
              <Route path="members" element={<Members />} />
              <Route path="activity" element={<ActivityPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function TopSearch({ orgId }: { orgId: string }) {
  const [text, setText] = useState("");
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const onTasks = pathname.endsWith("/tasks");

  function submit(event: FormEvent) {
    event.preventDefault();
    navigate(`/orgs/${orgId}/tasks?q=${encodeURIComponent(text.trim())}`);
    setText("");
  }

  return (
    <div className="topbar">
      {!onTasks && (
        <form className="search" role="search" onSubmit={submit}>
          <Icon name="search" size={16} />
          <input
            aria-label="Search all tasks"
            placeholder="Search all tasks and press Enter…"
            maxLength={100}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </form>
      )}
    </div>
  );
}
