export type Role = "admin" | "manager" | "member";
export type TaskStatus = "todo" | "in_progress" | "completed";
export type TaskPriority = "low" | "medium" | "high";

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "Todo",
  in_progress: "In Progress",
  completed: "Completed",
};
export const STATUSES = Object.keys(STATUS_LABELS) as TaskStatus[];
export const PRIORITIES: TaskPriority[] = ["low", "medium", "high"];
export const ROLES: Role[] = ["admin", "manager", "member"];

export interface User {
  id: number;
  email: string;
  full_name: string;
}
export interface Org {
  id: number;
  name: string;
  role: Role;
}
export interface Member {
  user: User;
  role: Role;
}
export interface Team {
  id: number;
  name: string;
  members: User[];
}
export interface Project {
  id: number;
  org_id: number;
  team_id: number | null;
  name: string;
  description: string;
}
export interface Task {
  id: number;
  project_id: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: User | null;
  created_by_id: number | null;
  due_date: string | null;
}
export interface OrgTask extends Task {
  project_name: string;
}
export interface TrendPoint {
  day: string;
  created: number;
  completed: number;
}
export interface Comment {
  id: number;
  body: string;
  author: User | null;
  created_at: string;
}
export interface Activity {
  id: number;
  action: string;
  detail: {
    name?: string;
    title?: string;
    role?: string;
    changes?: Record<string, { from?: string | null; to?: string | null }>;
  };
  actor: User | null;
  created_at: string;
}
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}
export interface Analytics {
  projects: number;
  members: number;
  tasks: number;
  overdue: number;
  by_status: Record<TaskStatus, number>;
  by_priority: Record<TaskPriority, number>;
  trend: TrendPoint[];
  project_progress: { id: number; name: string; total: number; completed: number }[];
  workload: {
    user_id: number | null;
    full_name: string;
    open_tasks: number;
    completed_tasks: number;
  }[];
}
