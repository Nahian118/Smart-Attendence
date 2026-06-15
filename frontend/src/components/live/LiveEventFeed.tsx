"use client";
import { useEffect, useState } from "react";
import { connectAttendanceWS } from "@/lib/websocket";
import { getSession } from "@/lib/auth";
import { api } from "@/lib/api";
import type { LiveEvent } from "@/types";

export default function LiveEventFeed() {
  const [events, setEvents] = useState<LiveEvent[]>([]);

  useEffect(() => {
    const s = getSession();
    if (!s) return;
    api.liveFeed().then(setEvents).catch(() => {});
    const ws = connectAttendanceWS(s.tenantId, s.token, (e) => {
      setEvents((prev) => [e, ...prev].slice(0, 50));
    });
    return () => ws.close();
  }, []);

  return (
    <div className="bg-white rounded-xl border border-gray-200">
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <span className="text-sm font-medium">Live feed</span>
        <span className="flex items-center gap-1.5 text-xs text-brand">
          <span className="w-1.5 h-1.5 rounded-full bg-brand animate-pulse" /> real-time
        </span>
      </div>
      <div className="max-h-96 overflow-y-auto">
        {events.length === 0 && (
          <p className="text-xs text-gray-400 p-4">Waiting for events…</p>
        )}
        {events.map((e, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-2.5 border-b last:border-0 hover:bg-gray-50">
            <div className="w-8 h-8 rounded-full bg-green-50 text-green-700 flex items-center justify-center text-xs font-medium">
              {e.employee_name.split(" ").map((p) => p[0]).join("")}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{e.employee_name}</p>
              <p className="text-xs text-gray-500">
                {e.action === "check_in" ? "Checked in" : "Checked out"}
                {e.is_late ? " — late" : ""} · {Math.round(e.confidence * 100)}%
              </p>
            </div>
            <span className="text-xs text-gray-400">
              {new Date(e.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
