"use client";
import { useState } from "react";
import { api } from "@/lib/api";

export default function EmployeeEnrollment({ employeeId, onEnrolled }: { employeeId: string; onEnrolled: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      await api.enrollFace(employeeId, file);
      alert("Face enrolled successfully! The Edge AI nodes will now recognize this person.");
      onEnrolled();
    } catch (err: any) {
      setError(err.message || "Failed to enroll face.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 border rounded-md bg-white shadow-sm">
      <h3 className="text-lg font-semibold mb-2">Enroll Face for Smart AI</h3>
      <p className="text-sm text-gray-500 mb-4">
        Upload a clear, front-facing image of the employee. Our ArcFace AI will extract their unique facial embedding and sync it to the cameras.
      </p>
      <div className="flex flex-col sm:flex-row gap-4 items-center">
        <input 
          type="file" 
          accept="image/jpeg, image/png" 
          onChange={(e) => setFile(e.target.files?.[0] || null)} 
          className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
        />
        <button 
          onClick={handleUpload} 
          disabled={!file || loading}
          className="px-6 py-2 bg-blue-600 text-white font-medium rounded-md disabled:opacity-50 hover:bg-blue-700 transition-colors shrink-0"
        >
          {loading ? "Enrolling..." : "Upload & Enroll"}
        </button>
      </div>
      {error && <p className="text-red-500 text-sm mt-3">{error}</p>}
    </div>
  );
}