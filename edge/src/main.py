"""Edge node entrypoint: load config, models, embeddings; run all cameras."""
import asyncio
import os
import yaml
import numpy as np
import httpx

from .detection.yolo_detector import YOLODetector
from .recognition.arcface import ArcFaceRecognizer
from .recognition.anti_spoof import AntiSpoofChecker
from .recognition.faiss_search import FaissSearch
from .camera.rtsp_reader import RTSPReader
from .camera.mjpeg_server import MJPEGServer
from .pipeline.frame_processor import FrameProcessor
from .pipeline.event_publisher import EventPublisher
from .utils.logger import get_logger

log = get_logger("edge")


def load_config(path="config/camera_config.yaml") -> dict:
    with open(path) as f:
        return yaml.safe_load(f)


async def get_token(backend_url: str) -> str:
    static_token = os.getenv("EDGE_TOKEN", "")
    if static_token:
        return static_token
    email = os.getenv("EDGE_USER", os.getenv("ADMIN_EMAIL", "admin@demo.com"))
    password = os.getenv("EDGE_PASS", os.getenv("ADMIN_PASSWORD", "admin123"))
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.post(f"{backend_url}/api/v1/auth/login",
                             json={"email": email, "password": password})
            r.raise_for_status()
            token = r.json()["access_token"]
            log.info("Edge authenticated successfully.")
            return token
    except Exception as e:
        log.warning(f"Edge login failed ({e}); embedding sync will be skipped.")
        return ""


async def load_cameras(backend_url: str, token: str, fallback: list) -> list:
    if not token:
        log.warning("No auth token; using cameras from config file.")
        return fallback
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.get(f"{backend_url}/api/v1/cameras",
                            headers={"Authorization": f"Bearer {token}"})
            r.raise_for_status()
            cameras = [cam for cam in r.json() if cam.get("rtsp_url")]
        if cameras:
            log.info(f"Loaded {len(cameras)} camera(s) from backend.")
            return cameras
        log.warning("No cameras registered in backend; using config file cameras as fallback.")
        return fallback
    except Exception as e:
        log.warning(f"Could not load cameras from backend ({e}); using config file cameras.")
        return fallback


async def load_embeddings(backend_url: str, tenant_id: str, token: str) -> tuple[np.ndarray, list[str], dict[str, str]]:
    if not token:
        log.warning("No auth token; starting with empty FAISS index.")
        return np.zeros((0, 512), dtype=np.float32), [], {}
    try:
        async with httpx.AsyncClient(timeout=15) as c:
            r = await c.get(f"{backend_url}/api/v1/enrollment/export",
                            headers={"Authorization": f"Bearer {token}"})
            r.raise_for_status()
            data = r.json()
            if not data:
                log.info("No enrolled faces yet; FAISS index will be empty.")
                return np.zeros((0, 512), dtype=np.float32), [], {}
            embs = np.array([d["embedding"] for d in data], dtype=np.float32)
            ids = [d["employee_id"] for d in data]
            id_to_name = {d["employee_id"]: d.get("employee_name", d["employee_id"][:8]) for d in data}
            return embs, ids, id_to_name
    except Exception as e:
        log.warning(f"Embedding sync failed ({e}); starting with empty index.")
        return np.zeros((0, 512), dtype=np.float32), [], {}


async def heartbeat_loop(backend_url: str, token: str, camera_ids: list[str],
                          interval: int = 30) -> None:
    """Ping the backend heartbeat endpoint every `interval` seconds for all cameras."""
    while True:
        await asyncio.sleep(interval)
        for cam_id in camera_ids:
            try:
                async with httpx.AsyncClient(timeout=5) as c:
                    await c.post(
                        f"{backend_url}/api/v1/cameras/{cam_id}/heartbeat",
                        params={"status": "online"},
                        headers={"Authorization": f"Bearer {token}"},
                    )
            except Exception:
                pass


def _start_reader(cam: dict, processor: FrameProcessor, cfg: dict,
                  loop: asyncio.AbstractEventLoop) -> RTSPReader:
    def make_cb(proc):
        def cb(frame, ts):
            asyncio.run_coroutine_threadsafe(proc.process(frame, ts), loop)
        return cb

    reader = RTSPReader(
        cam["id"], cam["rtsp_url"],
        fps_target=cam.get("fps_target", 10),
        use_gstreamer=cfg.get("use_gstreamer", False),
    )
    reader.start(make_cb(processor))
    log.info(f"Started camera {cam['id']} ({cam.get('direction')})")
    return reader


async def camera_watch_loop(backend_url: str, token: str, fallback: list,
                             readers: dict, processors: dict,
                             cfg: dict, mjpeg: MJPEGServer,
                             publisher: EventPublisher,
                             detector: YOLODetector, recognizer: ArcFaceRecognizer,
                             anti_spoof: AntiSpoofChecker, face_search: FaissSearch,
                             id_to_name: dict, snapshot_dir: str,
                             loop: asyncio.AbstractEventLoop,
                             interval: int = 60) -> None:
    """Reload camera list from backend every `interval` seconds.
    Starts new cameras and restarts ones whose URL changed."""
    while True:
        await asyncio.sleep(interval)
        try:
            cameras = await load_cameras(backend_url, token, fallback)
            new_map = {c["id"]: c for c in cameras}

            # Restart cameras whose URL changed
            for cam_id, reader in list(readers.items()):
                new_cam = new_map.get(cam_id)
                if new_cam and new_cam.get("rtsp_url") != reader.rtsp_url:
                    log.info(f"Camera {cam_id} URL changed — restarting reader.")
                    reader.stop()
                    proc = processors[cam_id]
                    readers[cam_id] = _start_reader(new_cam, proc, cfg, loop)

            # Start brand-new cameras
            for cam_id, cam in new_map.items():
                if cam_id not in readers:
                    log.info(f"New camera detected: {cam_id}")
                    proc = FrameProcessor(
                        camera_id=cam_id, direction=cam.get("direction", "entrance"),
                        config=cfg, detector=detector, recognizer=recognizer,
                        anti_spoof=anti_spoof, face_search=face_search, publisher=publisher,
                        snapshot_dir=snapshot_dir, mjpeg_server=mjpeg, id_to_name=id_to_name,
                    )
                    processors[cam_id] = proc
                    readers[cam_id] = _start_reader(cam, proc, cfg, loop)

        except Exception as e:
            log.warning(f"Camera watch error: {e}")


async def main():
    cfg = load_config(os.getenv("CAMERA_CONFIG", "config/camera_config.yaml"))
    redis_url = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    backend_url = os.getenv("BACKEND_URL", "http://localhost:8000")
    tenant_id = os.getenv("TENANT_ID", cfg.get("tenant_id", "demo"))
    device = os.getenv("DEVICE", "cuda")
    snapshot_dir = os.getenv("SNAPSHOT_DIR", "/app/snapshots")

    log.info("Loading models...")
    detector = YOLODetector(cfg.get("yolo_model", "yolo11s.pt"), device=device,
                            tracker_cfg=cfg.get("tracker", "bytetrack.yaml"))
    recognizer = ArcFaceRecognizer(device=device)
    anti_spoof = AntiSpoofChecker(cfg.get("antispoof_model"))

    token = await get_token(backend_url)
    cameras = await load_cameras(backend_url, token, cfg.get("cameras", []))
    embs, ids, id_to_name = await load_embeddings(backend_url, tenant_id, token)
    face_search = FaissSearch(threshold=cfg.get("recognition_threshold", 0.82))
    if len(ids):
        face_search.build(embs, ids)

    if len(ids) == 0:
        log.warning(
            "FAISS index is EMPTY — no enrolled faces loaded. "
            "Enroll employees via the dashboard, then restart the edge node."
        )
    else:
        log.info(f"FAISS index ready: {len(ids)} face embedding(s) for recognition.")

    if not cameras:
        log.error("No cameras configured. Exiting.")
        return

    mjpeg = MJPEGServer(port=int(os.getenv("MJPEG_PORT", "8001")))
    await mjpeg.start()

    publisher = EventPublisher(redis_url, backend_url, tenant_id)
    loop = asyncio.get_event_loop()

    readers: dict[str, RTSPReader] = {}
    processors: dict[str, FrameProcessor] = {}

    for cam in cameras:
        proc = FrameProcessor(
            camera_id=cam["id"], direction=cam.get("direction", "entrance"),
            config=cfg, detector=detector, recognizer=recognizer,
            anti_spoof=anti_spoof, face_search=face_search, publisher=publisher,
            snapshot_dir=snapshot_dir, mjpeg_server=mjpeg, id_to_name=id_to_name,
        )
        processors[cam["id"]] = proc
        readers[cam["id"]] = _start_reader(cam, proc, cfg, loop)

    camera_ids = list(readers.keys())

    try:
        await asyncio.gather(
            heartbeat_loop(backend_url, token, camera_ids),
            camera_watch_loop(
                backend_url, token, cfg.get("cameras", []),
                readers, processors, cfg, mjpeg, publisher,
                detector, recognizer, anti_spoof, face_search,
                id_to_name, snapshot_dir, loop,
            ),
        )
    finally:
        for r in readers.values():
            r.stop()
        await publisher.close()


if __name__ == "__main__":
    asyncio.run(main())
