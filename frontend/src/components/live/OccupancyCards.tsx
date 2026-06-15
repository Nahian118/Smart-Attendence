"use client";
import { useEffect, useState } from "react";
import { Building2, MapPin } from "lucide-react";
import { api } from "@/lib/api";

interface OccupancyData { building: number; zones: Record<string, number> }

export default function OccupancyCards() {
  const [data, setData] = useState<OccupancyData>({ building: 0, zones: {} });

  useEffect(() => {
    const fetch = () => api.occupancy().then(setData).catch(() => {});
    fetch();
    const t = setInterval(fetch, 10_000); // refresh every 10s
    return () => clearInterval(t);
  }, []);

  return (
    <div className="space-y-2">
      {/* Building-wide total (PRD §5.4) */}
      <div className="bg-white rounded-xl border p-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Building2 size={16} /> Building occupancy
        </div>
        <span className="text-2xl font-medium text-green-600">{data.building}</span>
      </div>
      {/* Per-zone cards (PRD §5.4 meeting rooms, reception, etc.) */}
      {Object.entries(data.zones).map(([zone, count]) => (
        <div key={zone} className="bg-white rounded-xl border px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <MapPin size={13} /> {zone.replace(/_/g, " ")}
          </div>
          <span className="text-lg font-medium">{count}</span>
        </div>
      ))}
    </div>
  );
}
