import { Outlet, useOutletContext, useParams } from "react-router-dom";
import { api } from "../api";
import { Loading } from "../components/ui";
import { useLoad } from "../hooks";
import type { Org } from "../types";

export interface OrgContext {
  org: Org;
  canManage: boolean; // admin or manager
}

export const useOrg = () => useOutletContext<OrgContext>();

export default function OrgLayout() {
  const { orgId } = useParams();
  const { data: org, error } = useLoad(() => api<Org>(`/orgs/${orgId}`), [orgId]);
  if (!org || org.id !== Number(orgId)) return <Loading error={error} />;

  const context: OrgContext = { org, canManage: org.role !== "member" };
  return <Outlet context={context} />;
}
