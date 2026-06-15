"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  UserCheck, UserX, Clock, ScanEye, Video, Users, BarChart3,
  LogOut, ShieldAlert, AlertTriangle, Pencil, Trash2, RotateCcw, X
} from "lucide-react";
import { api } from "@/lib/api";
import { getSession, clearSession } from "@/lib/auth";
import type { AttendanceSummary, AttendanceLog, Employee } from "@/types";
import LiveEventFeed from "@/components/live/LiveEventFeed";
import AlertsFeed from "@/components/live/AlertsFeed";
import OccupancyCards from "@/components/live/OccupancyCards";
import WeeklyChart from "@/components/charts/WeeklyChart";
import HourlyChart from "@/components/charts/HourlyChart";

// ── Layout shell shared across all dashboard pages ──────────────────────────
function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const nav = [
    { label: "Overview",  icon: BarChart3,   href: "/dashboard" },
    { label: "Employees", icon: Users,        href: "/dashboard/employees" },
    { label: "Cameras",   icon: Video,        href: "/dashboard/cameras" },
    { label: "Alerts",    icon: ShieldAlert,  href: "/dashboard/alerts" },
    { label: "Reports",   icon: BarChart3,    href: "/dashboard/reports" },
  ];
  return (
    <div className="flex min-h-screen">
      <aside className="w-52 bg-white border-r p-3 flex flex-col gap-1 flex-shrink-0">
        <div className="flex items-center gap-2 px-2 py-3 font-medium">
          <ScanEye className="text-brand" size={20} /> AttendAI
        </div>
        {nav.map((n) => (
          <div key={n.label} onClick={() => router.push(n.href)}
               className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm cursor-pointer text-gray-500 hover:bg-gray-50 hover:text-gray-900">
            <n.icon size={16} /> {n.label}
          </div>
        ))}
        <button onClick={() => { clearSession(); router.push("/login"); }}
                className="mt-auto flex items-center gap-2 px-3 py-2 text-sm text-gray-500 hover:bg-gray-50 rounded-lg">
          <LogOut size={16} /> Sign out
        </button>
      </aside>
      <main className="flex-1 p-6 space-y-4 overflow-y-auto bg-gray-50">{children}</main>
    </div>
  );
}

// ── Edit modal ───────────────────────────────────────────────────────────────
type EditState = {
  id: string;
  attendance_date: string;
  check_in_at: string;
  check_out_at: string;
  status: string;
};

function toLocalDatetime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function EditLogModal({ log, onClose, onSaved }: { log: EditState; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(log);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  async function save() {
    setSaving(true); setErr("");
    try {
      await api.updateLog(form.id, {
        attendance_date: form.attendance_date || undefined,
        check_in_at: form.check_in_at ? new Date(form.check_in_at).toISOString() : null,
        check_out_at: form.check_out_at ? new Date(form.check_out_at).toISOString() : null,
        status: form.status,
      });
      onSaved();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl p-5 w-80 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-medium text-sm">Edit Attendance</span>
          <button onClick={onClose}><X size={16} /></button>
        </div>
        <label className="block text-xs text-gray-500">Date
          <input type="date" className="mt-0.5 w-full border rounded px-2 py-1.5 text-sm"
            value={form.attendance_date}
            onChange={e => setForm(f => ({ ...f, attendance_date: e.target.value }))} />
        </label>
        <label className="block text-xs text-gray-500">Check-in
          <input type="datetime-local" className="mt-0.5 w-full border rounded px-2 py-1.5 text-sm"
            value={form.check_in_at}
            onChange={e => setForm(f => ({ ...f, check_in_at: e.target.value }))} />
        </label>
        <label className="block text-xs text-gray-500">Check-out
          <input type="datetime-local" className="mt-0.5 w-full border rounded px-2 py-1.5 text-sm"
            value={form.check_out_at}
            onChange={e => setForm(f => ({ ...f, check_out_at: e.target.value }))} />
        </label>
        <label className="block text-xs text-gray-500">Status
          <select className="mt-0.5 w-full border rounded px-2 py-1.5 text-sm"
            value={form.status}
            onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
            {["present","late","absent","half_day","holiday"].map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        {err && <p className="text-xs text-red-600">{err}</p>}
        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="flex-1 border rounded py-1.5 text-xs text-gray-600 hover:bg-gray-50">Cancel</button>
          <button onClick={save} disabled={saving}
            className="flex-1 bg-blue-600 text-white rounded py-1.5 text-xs hover:bg-blue-700 disabled:opacity-50">
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Overview page ────────────────────────────────────────────────────────────
export default function Dashboard() {
  const router = useRouter();
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [visitors, setVisitors] = useState(0);
  const [editLog, setEditLog] = useState<EditState | null>(null);
  const [resetting, setResetting] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);

  function fetchLogs() {
    api.logs("page=1&page_size=10").then(setLogs).catch(() => {});
  }

  useEffect(() => {
    if (!getSession()) { router.push("/login"); return; }
    api.summary().then(setSummary).catch(() => {});
    fetchLogs();
    api.employees().then(setEmployees).catch(() => {});
    api.visitors().then((r) => setVisitors(r.unknown_detections)).catch(() => {});
  }, [router]);

  async function handleDelete(id: string) {
    if (!confirm("Delete this attendance record?")) return;
    await api.deleteLog(id).catch(() => {});
    fetchLogs();
  }

  async function handleReset() {
    if (!confirm(`Reset ALL attendance records for today (${todayStr})?`)) return;
    setResetting(true);
    await api.resetLogs(todayStr).catch(() => {});
    setResetting(false);
    fetchLogs();
    api.summary().then(setSummary).catch(() => {});
  }

  function openEdit(l: AttendanceLog) {
    setEditLog({
      id: l.id,
      attendance_date: l.attendance_date,
      check_in_at: toLocalDatetime(l.check_in_at),
      check_out_at: toLocalDatetime(l.check_out_at),
      status: l.status,
    });
  }

  const empName = (id: string) => employees.find((e) => e.id === id)?.full_name || id.slice(0, 8);

  const stats = [
    { label: "Present today", value: summary?.present ?? "—", icon: UserCheck, color: "text-green-600" },
    { label: "Absent",        value: summary?.absent  ?? "—", icon: UserX,    color: "text-red-600" },
    { label: "Late arrivals", value: summary?.late    ?? "—", icon: Clock,    color: "text-amber-600" },
    { label: "Visitors today",value: visitors,                icon: Users,    color: "text-blue-600" },
    { label: "Attendance %",  value: summary ? `${summary.attendance_rate}%` : "—", icon: ScanEye, color: "text-green-600" },
  ];

  return (
    <DashboardShell>
      <h1 className="text-lg font-medium">Overview</h1>

      {/* Stat cards */}
      <div className="grid grid-cols-5 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-xl border p-3">
            <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-1.5">
              <s.icon size={13} /> {s.label}
            </div>
            <div className={`text-xl font-medium ${s.color}`}>{String(s.value)}</div>
          </div>
        ))}
      </div>

      {/* Occupancy + weekly */}
      <div className="grid grid-cols-[240px_1fr] gap-4">
        <OccupancyCards />
        <WeeklyChart />
      </div>

      {/* Hourly chart */}
      <HourlyChart />

      {/* Edit modal */}
      {editLog && (
        <EditLogModal
          log={editLog}
          onClose={() => setEditLog(null)}
          onSaved={() => { setEditLog(null); fetchLogs(); api.summary().then(setSummary).catch(() => {}); }}
        />
      )}

      {/* 3-col live area */}
      <div className="grid grid-cols-[1fr_280px_280px] gap-4">
        {/* Recent check-ins table */}
        <div className="bg-white rounded-xl border">
          <div className="px-4 py-3 border-b text-sm font-medium flex items-center justify-between">
            <span>Recent check-ins</span>
            <button onClick={handleReset} disabled={resetting}
              className="flex items-center gap-1 text-xs text-red-600 hover:text-red-800 disabled:opacity-50">
              <RotateCcw size={12} /> {resetting ? "Resetting…" : "Reset today"}
            </button>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-400 border-b">
                <th className="text-left px-4 py-2">Employee</th>
                <th className="text-left px-4 py-2">In</th>
                <th className="text-left px-4 py-2">Out</th>
                <th className="text-left px-4 py-2">OT (sec)</th>
                <th className="text-left px-4 py-2">Status</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-2">{empName(l.employee_id)}</td>
                  <td className="px-4 py-2 font-mono text-xs">
                    {l.check_in_at ? new Date(l.check_in_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                  </td>
                  <td className="px-4 py-2 font-mono text-xs">
                    {l.check_out_at ? new Date(l.check_out_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                  </td>
                  <td className="px-4 py-2 text-xs text-amber-700">
                    {l.overtime_seconds > 0 ? `+${l.overtime_seconds}s` : "—"}
                  </td>
                  <td className="px-4 py-2">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${
                      l.status === "late" ? "bg-amber-50 text-amber-700"
                      : l.status === "absent" ? "bg-red-50 text-red-700"
                      : "bg-green-50 text-green-700"}`}>
                      {l.status}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => openEdit(l)} className="text-gray-400 hover:text-blue-600">
                        <Pencil size={13} />
                      </button>
                      <button onClick={() => handleDelete(l.id)} className="text-gray-400 hover:text-red-600">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400 text-xs">No records yet</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <LiveEventFeed />
        <AlertsFeed limit={6} />
      </div>
    </DashboardShell>
  );
}
