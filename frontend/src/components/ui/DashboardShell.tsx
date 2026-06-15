"use client";
import { useRouter } from "next/navigation";
import { ScanEye, BarChart3, Users, Video, ShieldAlert, LogOut } from "lucide-react";
import { clearSession } from "@/lib/auth";

const NAV = [
  { label: "Overview",  icon: BarChart3,  href: "/dashboard" },
  { label: "Employees", icon: Users,      href: "/dashboard/employees" },
  { label: "Cameras",   icon: Video,      href: "/dashboard/cameras" },
  { label: "Alerts",    icon: ShieldAlert,href: "/dashboard/alerts" },
  { label: "Reports",   icon: BarChart3,  href: "/dashboard/reports" },
];

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="flex min-h-screen">
      <aside className="w-52 bg-white border-r p-3 flex flex-col gap-1 flex-shrink-0">
        <div className="flex items-center gap-2 px-2 py-3 font-medium">
          <ScanEye className="text-brand" size={20} /> AttendAI
        </div>
        {NAV.map((n) => (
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
      <main className="flex-1 p-6 overflow-y-auto bg-gray-50">{children}</main>
    </div>
  );
}
