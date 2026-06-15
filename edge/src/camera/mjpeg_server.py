"""Zero-dependency asyncio MJPEG server.

Usage:
    server = MJPEGServer(port=8001)
    await server.start()          # call once from main asyncio event loop
    server.put_frame(cam_id, jpeg_bytes)  # call from any coroutine / thread
"""
import asyncio
from ..utils.logger import get_logger

log = get_logger("mjpeg")

_PREAMBLE = (
    b"HTTP/1.1 200 OK\r\n"
    b"Content-Type: multipart/x-mixed-replace; boundary=frame\r\n"
    b"Cache-Control: no-cache, no-store, must-revalidate\r\n"
    b"Pragma: no-cache\r\n"
    b"Access-Control-Allow-Origin: *\r\n"
    b"Connection: close\r\n\r\n"
)
_FRAME_HDR = b"--frame\r\nContent-Type: image/jpeg\r\n\r\n"
_FRAME_END = b"\r\n"


class MJPEGServer:
    def __init__(self, port: int = 8001):
        self.port = port
        self._frames: dict[str, bytes] = {}
        self._server: asyncio.Server | None = None

    def put_frame(self, camera_id: str, jpeg: bytes) -> None:
        self._frames[camera_id] = jpeg

    async def _serve(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            line = await asyncio.wait_for(reader.readline(), timeout=5)
            parts = line.decode(errors="replace").split()
            path = parts[1] if len(parts) > 1 else "/"
            while True:
                h = await reader.readline()
                if h in (b"\r\n", b"\n", b""):
                    break

            if not path.startswith("/stream/"):
                writer.write(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n")
                await writer.drain()
                return

            camera_id = path[len("/stream/"):]
            writer.write(_PREAMBLE)
            await writer.drain()

            prev: bytes = b""
            while True:
                frame = self._frames.get(camera_id, b"")
                if frame and frame is not prev:
                    writer.write(_FRAME_HDR + frame + _FRAME_END)
                    await writer.drain()
                    prev = frame
                else:
                    await asyncio.sleep(0.02)   # max 50 fps poll
        except (ConnectionResetError, BrokenPipeError, asyncio.CancelledError, OSError):
            pass
        except Exception as exc:
            log.debug(f"MJPEG client error: {exc}")
        finally:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass

    async def start(self) -> asyncio.Server:
        self._server = await asyncio.start_server(self._serve, "0.0.0.0", self.port)
        log.info(f"MJPEG stream server on :{self.port}  →  /stream/<camera_id>")
        return self._server
