"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { saveSession } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@demo.com");
  const [password, setPassword] = useState("admin123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    setLoading(true);
    setError("");
    try {
      const res = await api.login(email, password);
      saveSession(res.access_token, res.tenant_id, res.role);
      router.push("/dashboard");
    } catch {
      setError("Invalid credentials");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="bg-white rounded-xl border border-gray-200 p-8 w-96 shadow-sm">
        <h1 className="text-xl font-medium mb-1">AttendAI</h1>
        <p className="text-sm text-gray-500 mb-6">Sign in to your dashboard</p>
        <input className="w-full border rounded-lg px-3 py-2 mb-3 text-sm"
               value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
        <input className="w-full border rounded-lg px-3 py-2 mb-4 text-sm" type="password"
               value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
        {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
        <button onClick={submit} disabled={loading}
                className="w-full bg-brand text-white rounded-lg py-2 text-sm font-medium hover:bg-brand-dark disabled:opacity-50">
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </div>
    </div>
  );
}
