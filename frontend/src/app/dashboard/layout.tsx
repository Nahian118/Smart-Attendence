/**
 * Dashboard layout — sidebar shared by all /dashboard/* pages except the overview.
 * The overview (page.tsx) renders its own shell inline; sub-pages use this layout.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
