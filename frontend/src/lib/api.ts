declare const process: { env: Record<string, string | undefined> };
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function authHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(opts.headers || {}),
    },
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.json() as Promise<T>;
}

async function requestBlob(path: string): Promise<Blob> {
  const res = await fetch(`${API}${path}`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.blob();
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    request<{ access_token: string; role: string; tenant_id: string }>(
      "/api/v1/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) }
    ),

  // Attendance
  summary: (date?: string) =>
    request<import("@/types").AttendanceSummary>(
      `/api/v1/attendance/summary${date ? `?date=${date}` : ""}`
    ),
  logs: (params = "") =>
    request<import("@/types").AttendanceLog[]>(`/api/v1/attendance/logs?${params}`),
  updateLog: (id: string, payload: { attendance_date?: string; check_in_at?: string | null; check_out_at?: string | null; status?: string; notes?: string }) =>
    request<import("@/types").AttendanceLog>(`/api/v1/attendance/logs/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteLog: (id: string) =>
    request(`/api/v1/attendance/logs/${id}`, { method: "DELETE" }),
  resetLogs: (date: string) =>
    request(`/api/v1/attendance/logs?reset_date=${date}`, { method: "DELETE" }),
  liveFeed: () =>
    request<import("@/types").LiveEvent[]>("/api/v1/attendance/live"),
  visitors: () =>
    request<{ unknown_detections: number }>("/api/v1/analytics/visitors"),

  // Weekly attendance rate (last 7 days)
  weekly: async (): Promise<{ date: string; rate: number }[]> => {
    const today = new Date();
    const dates = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() - (6 - i));
      return d.toISOString().slice(0, 10);
    });
    return Promise.all(
      dates.map(date =>
        request<import("@/types").AttendanceSummary>(`/api/v1/attendance/summary?date=${date}`)
          .then(s => ({ date, rate: Math.round(s.attendance_rate) }))
          .catch(() => ({ date, rate: 0 }))
      )
    );
  },

  // Employees
  employees: () => request<import("@/types").Employee[]>("/api/v1/employees"),
  createEmployee: (payload: Partial<import("@/types").Employee>) =>
    request<import("@/types").Employee>("/api/v1/employees", { method: "POST", body: JSON.stringify(payload) }),
  updateEmployee: (id: string, payload: Partial<import("@/types").Employee>) =>
    request<import("@/types").Employee>(`/api/v1/employees/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  enrollFace: async (id: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const res = await fetch(`${API}/api/v1/employees/${id}/enroll`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
    return res.json();
  },
  deleteEmployee: (id: string) =>
    request(`/api/v1/employees/${id}`, { method: "DELETE" }),
  setBlacklist: (id: string, flagged: boolean) =>
    request(`/api/v1/employees/${id}/blacklist?flagged=${flagged}`, { method: "PATCH" }),
  setVip: (id: string, flagged: boolean) =>
    request(`/api/v1/employees/${id}/vip?flagged=${flagged}`, { method: "PATCH" }),

  // Cameras
  cameras: () => request<import("@/types").Camera[]>("/api/v1/cameras"),
  addCamera: (payload: object) =>
    request("/api/v1/cameras", { method: "POST", body: JSON.stringify(payload) }),
  updateCamera: (id: string, payload: object) =>
    request(`/api/v1/cameras/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteCamera: (id: string) =>
    request(`/api/v1/cameras/${id}`, { method: "DELETE" }),
  cameraPreview: (id: string) =>
    requestBlob(`/api/v1/cameras/${id}/preview`),
  // Helper to get an authenticated stream URL for live viewing
  cameraStreamUrl: (id: string) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    return `${API}/api/v1/cameras/${id}/preview${token ? `?token=${token}` : ""}`;
  },

  // Alerts (PRD §5.3)
  alerts: (unackedOnly = false) =>
    request<import("@/types").AlertItem[]>(
      `/api/v1/alerts?unacked_only=${unackedOnly}&page_size=50`
    ),
  recentAlerts: () =>
    request<import("@/types").AlertItem[]>("/api/v1/alerts/recent"),
  acknowledgeAlert: (id: string) =>
    request(`/api/v1/alerts/${id}/acknowledge`, { method: "POST" }),

  // Analytics (PRD §5.2, §5.4)
  occupancy: () =>
    request<{ building: number; zones: Record<string, number> }>("/api/v1/analytics/occupancy"),
  hourly: (date?: string) =>
    request<{ hour: number; entries: number; exits: number }[]>(
      `/api/v1/analytics/hourly${date ? `?day=${date}` : ""}`
    ),
  shiftCompliance: (weekStart: string) =>
    request<import("@/types").ComplianceRow[]>(
      `/api/v1/analytics/shift-compliance?week_start=${weekStart}`
    ),
  monthlyCsvUrl: (year: number, month: number) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    return `${API}/api/v1/reports/monthly.csv?year=${year}&month=${month}${token ? `&token=${token}` : ""}`;
  },
};