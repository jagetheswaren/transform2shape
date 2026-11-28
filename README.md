# Transform2Shape — Photo to Print Studio

Transform2Shape turns a single object photograph into a cleaned, real-size 3D mesh (`GLB`, `OBJ`, `STL`) ready to inspect in the browser or slice for 3D printing. It combines a 4-stage pipeline (**Photo Coach -> Generate -> Mesh Doctor -> Output**) on FastAPI with a **Digital Turntable Studio** frontend in React and Three.js.

## Sample 3D Outputs (Rendered in Blender 5.3)

| Chair (`Balanced` 192, 46,612 faces) | Teapot (`Fast` 128, 19,896 faces) | Robot (`Fast` 128, 37,936 faces) |
|---|---|---|
| ![Chair 3D](docs/screenshots/chair_3d.png) | ![Teapot 3D](docs/screenshots/teapot_3d.png) | ![Robot 3D](docs/screenshots/robot_3d.png) |

`[ADD MY DATA: Record a 20-second demo GIF of uploading a photo, checking Photo Coach, watching the 3D reveal, and downloading GLB/OBJ/STL]`

```bash
ffmpeg -i demo.mp4 -vf "fps=12,scale=1024:-1:flags=lanczos" docs/screenshots/demo.gif
```

## Features

- **Photo Coach (`POST /api/precheck`):** Checks resolution (`>=512 px`), blur (Laplacian variance), brightness/contrast, background separation, border cropping, and clutter in ~`0.03s–1.5s` before starting GPU work.
- **VRAM-Aware Generation Presets:** `Auto` (reads free VRAM via `torch.cuda.mem_get_info()`), `Fast` (`128`), `Balanced` (`192`), and `High` (`256`), plus automatic lower-resolution CUDA OOM retry.
- **Mesh Doctor (`GET /api/jobs/{id}/report`):** Keeps the largest component by surface area, drops degenerate/duplicate faces, repairs normals, fills holes, optionally simplifies (`fast-simplification`), aligns Y-up on floor `y=0`, computes `>45 deg` overhang area (`overhang.glb`), and writes a before/after quality report.
- **Real-Size Exports & Print Estimates:** Exports unit-scale `GLB` for the web turntable and millimeter-scaled `OBJ` and `STL` (`100 mm` height default, configurable `5–2000 mm`), plus rough PLA weight/cost estimates on watertight meshes.
- **Digital Turntable Studio UI:** Sample turntable chair on load, 1.5s reconstruction reveal (point cloud -> wireframe -> solid), CAD camera views (`3D`, `Front`, `Side`, `Top`, `Reset`), 5 material modes (`Textured`, `Clay`, `Wire`, `Normals`, `Overhangs`), photo-vs-3D compare slider, PNG screenshot, 4s WebM turntable video capture, last-10 browser history, and WebGL static fallback.
- **Live SSE + Polling Fallback:** `GET /api/jobs/{id}/events` streams stage updates with automatic 1s polling fallback; `DELETE /api/jobs/{id}` cancels queued or in-between-stage jobs.
- **Brand, SEO & Privacy:** Custom isometric cube logo + favicons (`scripts/make_brand_assets.py`), `og-image.png`, `site.webmanifest`, `robots.txt`, `sitemap.xml`, `vercel.json` security headers, Privacy/Terms/Failure Museum pages, and consent-gated optional AdSense (`AdSlot`).

## How It Works

```text
Input Photo -> Photo Coach (blur/light/fill/crop/clutter)
  -> rembg (u2netp) + 85% Gray Composite -> Pretrained TripoSR + VRAM Guard
  -> Mesh Doctor (repair, Y-up, floor y=0, overhangs)
  -> GLB (unit) + OBJ/STL (mm) + Turntable Studio Viewer
```

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Three.js, `@react-three/fiber`, `@react-three/drei`, Vitest
- **Backend:** Python 3.11, FastAPI, Uvicorn, Pydantic Settings, Pillow, SciPy
- **AI & 3D:** `rembg` (`u2netp`), `stabilityai/TripoSR` (`third_party/TripoSR`, commit `107cefd`), PyTorch 2.6 + CUDA 12.4, `trimesh`, `fast-simplification`, `scikit-image` (marching cubes fallback when `torchmcubes` is not compiled)
- **Deploy:** Vercel (frontend), Docker on Hugging Face Spaces (backend)

## Quick Start (Local Development)

### Prerequisites
- Python 3.11 (`py -3.11` on Windows)
- Node.js 20+ and npm
- Git
- Optional: NVIDIA GPU with CUDA drivers (CPU fallback works, slower)

### 1. Clone (including TripoSR)

```bash
git clone <your-repo-url> transform2shape
cd transform2shape
git clone --depth 1 https://github.com/VAST-AI-Research/TripoSR.git third_party/TripoSR
```

### 2. Backend Setup

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 3. Frontend Setup

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://127.0.0.1:5173`.

### 4. Standalone Pipeline CLI

```powershell
backend\.venv\Scripts\python.exe scripts\run_pipeline.py samples\chair.png --out samples\out --mc-resolution 128 --chunk-size 4096 --height-mm 100
```

## API Reference

- `GET /api/health` -> `{status, version, model_loaded, device}`
- `POST /api/precheck` -> Photo Coach score (`0–100`), verdict, checks, `duration_ms`
- `POST /api/jobs` -> multipart `file`, `preset` (`auto|fast|balanced|high`), `height_mm`, `simplify_faces` -> `202` `{job_id, status}`
- `GET /api/jobs/{id}` -> status, stage, progress, `queue_position`, `has_preview`, `preset_used`, `notes`, `error`, `stats`, `files`, `report`
- `GET /api/jobs/{id}/events` -> Server-Sent Events stream
- `GET /api/jobs/{id}/preview` -> cleaned background-removed PNG
- `GET /api/jobs/{id}/report` -> Mesh Doctor quality report JSON
- `GET /api/jobs/{id}/model?format=glb|obj|stl|overhang` -> downloadable mesh
- `DELETE /api/jobs/{id}` -> cancel queued/processing job

## Tests

```powershell
# Backend (28 tests)
backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend (12 tests + production build)
cd frontend && npm test && npm run build
```

## Deployment & Credits

- See [`docs/deployment.md`](docs/deployment.md) for Hugging Face Spaces + Vercel steps and [`docs/publishing.md`](docs/publishing.md) for the release checklist and demo script.
- Project code: [MIT License](LICENSE). Uses pretrained **TripoSR** (MIT), **rembg** (MIT), **trimesh** (MIT), **fast-simplification** (MIT), and **Three.js / react-three-fiber / drei** (MIT).
