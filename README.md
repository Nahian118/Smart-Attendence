# Smart AI Attendance System

Contactless, camera-based employee attendance using **YOLOv11 + ByteTrack + InsightFace (ArcFace R100)**,
a **FastAPI** backend, **Next.js 15** dashboard, **PostgreSQL + pgvector**, and **Docker**.

## How it works

```
Camera (RTSP / IP / USB)
  → edge node: YOLO person detect → ByteTrack → face crop → anti-spoof → ArcFace embed → FAISS match
  → POST /api/v1/attendance/event
  → backend: confidence gate, cooldown, shift check, late/early calc → Postgres
  → Redis pub/sub → WebSocket → live dashboard
```

## Quick start

```bash
# 1. Create env file
cp .env.example .env          # fill SECRET_KEY and FACE_ENCRYPTION_KEY (see .env.example comments)

# 2. Start all services
docker compose up -d --build  # postgres, redis, backend, celery, frontend, nginx, edge_node

# 3. Seed the database (first run only)
docker compose exec backend python seed.py
```

Dashboard → http://localhost:3000  
API docs → http://localhost:8000/api/docs  
Login → `admin@demo.com` / `admin123`

> **No demo employees are created.** Add real employees via the dashboard Employees page.

## Adding employees & enrolling faces

1. Go to **Employees** in the dashboard.
2. Click **Add Employee** — fill in name, code, department, etc.
3. Click the **face icon** (enroll) on any employee row.
4. Drag-and-drop or browse a clear front-facing photo. The backend runs ArcFace, stores the 512-d embedding, and marks the employee as enrolled.
5. Repeat with up to 10 photos per employee for better accuracy (different lighting, angles).

Once enrolled, the edge node will recognise that person on camera automatically. No restart needed — the edge re-syncs embeddings from the backend at startup.

## Camera setup

Edit `edge/config/camera_config.yaml`:

```yaml
cameras:
  - id: cam-main
    rtsp_url: "rtsp://user:pass@192.168.1.10:554/stream"   # IP camera
    direction: entrance   # or "exit"
    fps_target: 5         # keep low on CPU
```

Supported sources:

| Source | `rtsp_url` value |
|---|---|
| IP camera (RTSP) | `rtsp://user:pass@192.168.1.x:554/...` |
| HTTP video stream | `http://192.168.x.x:8080/video` |
| USB webcam (Linux/macOS) | `"0"` or `"1"` |
| USB webcam (Windows host) | use `edge_standalone.py` — see below |

After changing the config, restart the edge node:
```bash
docker compose restart edge_node
```

### Windows + USB webcam

Docker Desktop on Windows cannot pass USB devices into Linux containers. Use the standalone script instead:

```powershell
# One-time setup (requires uv — https://docs.astral.sh/uv/)
uv python install 3.11
uv venv --python 3.11 .edge_venv
uv pip install --python .edge_venv\Scripts\python.exe insightface onnxruntime opencv-python numpy httpx

# Run (set CAMERA_SRC=0 for first webcam, 1 for second, or an RTSP URL)
$env:CAMERA_SRC = "0"; $env:BACKEND_URL = "http://localhost:8000"
.edge_venv\Scripts\python.exe edge_standalone.py
```

The standalone script connects to the backend, syncs the FAISS index, opens the camera, and sends attendance events exactly like the Docker edge node.

## Project layout

```
backend/        FastAPI app — models, services, API routes, Celery tasks
  app/
    api/v1/     REST endpoints (auth, employees, enrollment, attendance, cameras, reports)
    core/       ai.py (InsightFace embedder), config, security
    models/     SQLAlchemy ORM (Employee, FaceEmbedding, AttendanceLog, Camera, …)
    services/   FaceEnrollmentService, attendance logic
edge/           AI pipeline — runs on any machine with a camera
  src/
    camera/     RTSPReader (OpenCV, supports RTSP + HTTP + device index)
    pipeline/   FrameProcessor (YOLO → ByteTrack → crop → ArcFace → FAISS)
    recognition/ ArcFaceEmbedder, AntiSpoofChecker
  config/       camera_config.yaml
  Dockerfile.edge.cpu   CPU build (no CUDA required)
frontend/       Next.js 15 + TypeScript dashboard
infra/          nginx config, Kubernetes manifests
docs/           API reference, deployment guide
edge_standalone.py  Windows-host standalone edge runner (no Docker)
```

## Services (docker-compose)

| Service | Port | Notes |
|---|---|---|
| nginx | 80 | Reverse proxy — all traffic goes through here |
| backend | 8000 (direct) | FastAPI, also proxied via nginx |
| frontend | — | Next.js, served via nginx at / |
| postgres | 5432 | pgvector extension for 512-d face embeddings |
| redis | 6379 | Celery broker + WebSocket pub/sub |
| celery_worker | — | Async tasks (reports, cleanup) |
| celery_beat | — | Scheduled jobs |
| edge_node | — | AI pipeline; uses `Dockerfile.edge.cpu` |

## Thresholds (tunable)

All in `edge/config/camera_config.yaml`:

| Setting | Default | Notes |
|---|---|---|
| `recognition_threshold` | `0.50` | Cosine similarity — raise to `0.80`+ for production |
| `liveness_threshold` | `0.80` | Anti-spoof score — only used if model file present |
| `cooldown_seconds` | `10` | Min gap between events for same person — raise to `300` in production |

## Development

```bash
# Backend only
cd backend && uvicorn app.main:app --reload

# Frontend only
cd frontend && npm run dev

# Run backend tests
cd backend && pytest

# Rebuild edge node after config changes
docker compose build edge_node && docker compose up -d edge_node
```

See [docs/API.md](docs/API.md) for the full endpoint reference and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for production / Kubernetes notes.
