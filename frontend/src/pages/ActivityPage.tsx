import { useState } from "react";
import { api, query } from "../api";
import { ActivityList, Loading, Pager } from "../components/ui";
import { useLoad } from "../hooks";
import { PageHeader } from "../components/visuals";
import type { Activity, Page } from "../types";
import { useOrg } from "./OrgLayout";

export default function ActivityPage() {
  const { org } = useOrg();
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(
    () => api<Page<Activity>>(`/orgs/${org.id}/activity${query({ page })}`),
    [org.id, page],
  );
  if (!data) return <Loading error={error} />;
  return (
    <>
      <PageHeader title="Activity" subtitle="Who changed what, newest first." />
      <div className="card">
        <ActivityList items={data.items} />
        <Pager data={data} onPage={setPage} />
      </div>
    </>
  );
}
