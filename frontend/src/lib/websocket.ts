import type { LiveEvent } from "@/types";

const WS = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";

export function connectAttendanceWS(
  tenantId: string,
  token: string,
  onEvent: (e: LiveEvent) => void
): WebSocket {
  const ws = new WebSocket(`${WS}/ws/attendance/${tenantId}?token=${token}`);
  ws.onmessage = (msg) => {
    try {
      onEvent(JSON.parse(msg.data) as LiveEvent);
    } catch {
      /* ignore malformed */
    }
  };
  ws.onclose = () => {
    setTimeout(() => connectAttendanceWS(tenantId, token, onEvent), 3000);
  };
  return ws;
}
