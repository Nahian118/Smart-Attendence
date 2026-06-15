"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, ShieldAlert, Eye, Clock, UserX } from "lucide-react";
import { api } from "@/lib/api";
import { connectAttendanceWS } from "@/lib/websocket";
import { getSession } from "@/lib/auth";
import type { AlertItem } from "@/types";

const ICONS: Record<string, React.ElementType> = {
  intruder: ShieldAlert, blacklist: UserX, after_hours: Clock,
  restricted_area: Eye, default: AlertTriangle,
};

const SEV_COLOR: Record<string, string> = {
  high: "bg-red-50 border-red-200 text-red-700",
  medium: "bg-amber-50 border-amber-200 text-amber-700",
  low: "bg-blue-50 border-blue-200 text-blue-700",
};

export default function AlertsFeed({ limit = 8 }: { limit?: number }) {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);

  useEffect(() => {
    api.recentAlerts().then(setAlerts).catch(() => {});

    const s = getSession();
    if (!s) return;
    // Reuse the same WS connection — filter "alert" type messages
    const ws = connectAttendanceWS(s.tenantId, s.token, (msg: any) => {
      if (msg.type === "alert") {
        setAlerts((prev) => [msg as unknown as AlertItem, ...prev].slice(0, 50));
      }
    });
    return () => ws.close();
  }, []);

  const top = alerts.slice(0, limit);

  return (
    <div className="bg-white rounded-xl border">
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <span className="text-sm font-medium flex items-center gap-1.5">
          <AlertTriangle size={14} className="text-red-500" /> Security alerts
        </span>
        {alerts.filter((a) => !a.is_acknowledged).length > 0 && (
          <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
            {alerts.filter((a) => !a.is_acknowledged).length} unacked
          </span>
        )}
      </div>
      {top.length === 0 && (
        <p className="text-xs text-gray-400 p-4 text-center">No alerts</p>
      )}
      {top.map((a, i) => {
        const Icon = ICONS[a.type] || ICONS.default;
        const color = SEV_COLOR[a.severity] || SEV_COLOR.low;
        return (
          <div key={a.id || i}
               className={`flex gap-3 px-4 py-3 border-b last:border-0 border ${color} ${i === 0 ? "rounded-t-none" : ""}`}>
            <Icon size={15} className="mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium capitalize">{a.type?.replace(/_/g, " ")}</p>
              <p className="text-xs opacity-80 truncate">{a.message}</p>
            </div>
            <span className="text-xs opacity-60 whitespace-nowrap">
              {a.created_at ? new Date(a.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "now"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
