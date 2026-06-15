import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AttendAI — Smart Attendance",
  description: "AI-based camera attendance system",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
