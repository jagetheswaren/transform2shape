# Transform2Shape Architecture (Photo to Print Studio)

## Overview

Transform2Shape turns a single object photograph into a cleaned, real-size 3D mesh (`GLB`, `OBJ`, `STL`) in four stages:
1. **Photo Coach (`precheck.py`):** Scores resolution, blur, brightness/contrast, background separation, border cropping, and clutter in ~1s before queueing GPU work.
2. **Generate (`background.py`, `reconstruct.py`):** Removes background with `rembg` (`u2netp`, preserving existing alpha), picks resolution via the VRAM guard (`128` / `192` / `256` with `torch.cuda.mem_get_info()`), and runs pretrained `TripoSR` with automatic CUDA OOM retry.
3. **Mesh Doctor (`mesh_doctor.py`, `print_analysis.py`):** Filters to the largest component, removes degenerate/duplicate faces, fixes normals, fills holes, optionally simplifies, aligns Y-up on floor `y=0`, detects `>45 deg` overhangs (`overhang.glb`), and writes a quality report.
4. **Output (`mesh_export.py`):** Exports unit-scale `GLB` for the browser turntable and millimeter-scaled `OBJ` / `STL` (default `100 mm` height) for 3D printing.

## API Endpoints

- `GET /api/health` -> `{status, version, model_loaded, device}`
- `POST /api/precheck` -> Photo Coach score (`0–100`), verdict (`good|warn|fail`), check items, duration
- `POST /api/jobs` -> multipart `file` + `preset` (`auto|fast|balanced|high`) + `height_mm` + `simplify_faces` -> `202` `{job_id, status}`
- `GET /api/jobs/{id}` -> status, stage, progress, `queue_position`, `has_preview`, `preset_used`, `notes`, `error`, `stats`, `files`, `report`
- `GET /api/jobs/{id}/events` -> Server-Sent Events stream (frontend falls back to 1s polling if unavailable)
- `GET /api/jobs/{id}/preview` -> cleaned neutral-gray preview PNG
- `GET /api/jobs/{id}/report` -> Mesh Doctor quality report JSON
- `GET /api/jobs/{id}/model?format=glb|obj|stl|overhang` -> downloadable mesh or overhang heatmap GLB
- `DELETE /api/jobs/{id}` -> cancels queued or stage-between job
