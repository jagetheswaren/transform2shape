# Transform2Shape — Project Report

## 1. Abstract

Transform2Shape ("Photo to Print Studio") is an end-to-end web application that turns a single RGB object photograph into a repaired, millimeter-scaled 3D mesh (`GLB`, `OBJ`, `STL`). Rather than training a new neural network, this project wraps the pretrained **TripoSR** reconstruction model (`stabilityai/TripoSR`) with **Photo Coach** pre-upload quality scoring, **VRAM-guarded presets**, **Mesh Doctor** geometry repair and overhang analysis, a queued FastAPI backend, and an interactive Three.js turntable studio.

## 2. Introduction & Problem Statement

Single-image 3D neural reconstruction makes 3D asset creation accessible from one photo, yet raw outputs frequently suffer from three engineering gaps: (1) poor input photos (blur, cropping, clutter) produce distorted shapes, (2) consumer 4 GB GPUs risk CUDA out-of-memory failures at high marching cubes resolutions, and (3) raw meshes contain disconnected floating components, arbitrary coordinates, and uncalibrated scale unsuitable for 3D printing or web viewers. Transform2Shape addresses all three stages explicitly and exposes measurable before/after metrics to the user.

## 3. Literature Review (Single-Image 3D Reconstruction)

- **NeRF (Mildenhall et al., 2020):** Optimizes a continuous 5D radiance field MLP per scene from calibrated multi-view images; high quality but slow per-scene optimization requiring many views.
- **Zero-1-to-3 / Zero123 (Liu et al., 2023):** Conditions a 2D latent diffusion model on relative camera pose for single-image novel view synthesis paired with 3D distillation; takes minutes per object and can show multi-view inconsistency.
- **TripoSR (Tochilkin et al., 2024):** Feed-forward Large Reconstruction Model (LRM) using a DINOv1 (`ViT-B/16`) encoder, transformer triplane decoder, and NeRF MLP queried on a 3D grid for marching cubes in seconds.
- **InstantMesh (Xu et al., 2024):** Combines multi-view diffusion (Zero123++) with sparse-view LRM reconstruction and FlexiCubes isosurface extraction for sharper multi-view geometry at higher compute cost.

**Project Scope & Contribution:** TripoSR's pretrained weights are used directly without retraining. Our engineering contribution is the surrounding Photo Coach precheck, `rembg` preprocessing, VRAM-aware preset selection and OOM fallback, Mesh Doctor repair and overhang analysis, queued FastAPI + SSE backend, automated tests, and the Digital Turntable Studio web app.

## 4. Experimental Results (RTX 3050 Laptop GPU, 4 GB VRAM)

All measurements below were recorded locally on Windows 11 (`Python 3.11.9`, `PyTorch 2.6.0+cu124`, `NVIDIA GeForce RTX 3050 Laptop GPU`, `4096 MiB` VRAM, `scikit-image` CPU marching cubes fallback).

### 4.1 Photo Coach Precheck Results

| Sample Image | Resolution | Laplacian Blur Var | Brightness (Luma) | Object Fill | Score / Verdict | Time |
|---|---|---|---|---|---|---|
| `chair.png` | `512 px` | `93.2` (ok) | `129.3` (ok) | `0.237` (ok) | `100` (`good`) | `25.5 ms` |
| `teapot.png` | `874 px` | `101.9` (ok) | `118.8` (ok) | `0.258` (ok) | `100` (`good`) | `544.3 ms` |
| `robot.png` | `512 px` | `363.2` (ok) | `144.2` (ok) | `0.283` (ok) | `100` (`good`) | `26.7 ms` |
| `hamburger.png` | `614 px` | `258.1` (ok) | `122.8` (ok) | `0.152` (ok) | `100` (`good`) | `37.1 ms` |
| `cluttered_blur.jpg` | `3024 px` | `4.1` (`warn`) | `91.4` (ok) | `0.168` (ok) | `75` (`warn`) | `1439.8 ms` |

### 4.2 TripoSR & Mesh Doctor Results (`mc_resolution=128`, `chunk_size=4096`, `height_mm=100`)

| Sample | Peak VRAM | Components (`Before -> After`) | Faces (`Before -> After`) | Watertight | Size (`mm`) | Volume (`cm3`) | Overhangs (`>45 deg`) |
|---|---|---|---|---|---|---|---|
| `chair.png` | `1866.5 MB` | `1 -> 1` | `20,136 -> 20,136` | `Yes -> Yes` | `53.4 x 100.0 x 55.9` | `52.91` | `14.8%` |
| `teapot.png` | `1866.5 MB` | `2 -> 1` | `19,904 -> 19,896` | `Yes -> Yes` | `150.9 x 100.0 x 88.6` | `386.21` | `12.2%` |
| `robot.png` | `1866.5 MB` | `7 -> 1` | `39,284 -> 37,936` | `Yes -> Yes` | `96.5 x 100.0 x 76.5` | `254.62` | `18.9%` |
| `hamburger.png` | `1866.5 MB` | `3 -> 1` | `26,614 -> 26,502` | `Yes -> Yes` | `224.0 x 100.0 x 221.9` | `1256.46` | `29.2%` |
| `cluttered_blur.jpg` | `1866.5 MB` | `1 -> 1` | `21,056 -> 21,056` | `Yes -> Yes` | `62.8 x 100.0 x 60.8` | `77.99` | `8.5%` |

Preset comparison on `chair.png`:
- `fast` (`128` grid): `5.20s`, `1866.5 MB` peak VRAM, `20,136` faces.
- `balanced` (`192` grid, selected automatically by `auto` VRAM guard when `~2.8 GB` free): `8.33s`, `1937.5 MB` peak VRAM, `46,612` faces (`63.8 x 120.0 x 66.8 mm` when scaled to `height_mm=120`).

### 4.3 Automated Verification & Blender 5.3.0 Check
- **Backend (`pytest`):** `31 passed` (`test_api.py`, `test_mesh_export.py`, `test_pipeline_units.py`, `test_photo_coach_and_doctor.py`, `test_worker_pipeline.py`), **87% total statement coverage** (`worker.py` 90%, `routes.py` 87%, `precheck.py` 88%, `background.py` 96%, `mesh_export.py` 97%, `validation.py` 98%).
- **Frontend (`vitest` + `tsc` + `vite build`):** `12 passed`, zero TypeScript errors, lazy code-split Three.js bundle (`262.12 kB` shell / `998.61 kB` viewer chunk), `npm audit --omit=dev` `0 vulnerabilities`.
- **Blender 5.3.0:** Headless import of all 20 exported files (`model.glb`, `overhang.glb`, `model.obj`, `model.stl` across all 5 samples) succeeded with zero errors, `1.0`-unit glTF scale, `100.0 mm` OBJ/STL height, and preserved vertex/face color attributes. Front-facing renders saved in `docs/screenshots/chair_3d.png`, `teapot_3d.png`, and `robot_3d.png`.
- **Browser Lighthouse Score:** `[ADD MY DATA: Run Lighthouse in Chrome DevTools against the live URL]`

## 5. Limitations & Future Work

- Single-view reconstruction infers unseen rear geometry; shiny, transparent, or thin objects remain weak cases.
- `u2netp` is fast and lightweight (`4.57 MB`) but less accurate on complex hair or cluttered backgrounds than larger segmentation models.
- Future work: UV texture baking (`xatlas`), native CUDA `torchmcubes` inside Linux Docker deployments, and reference-coin automatic scale calibration.

## 6. References

1. Mildenhall, B., et al. (2020). *NeRF: Representing Scenes as Neural Radiance Fields for View Synthesis*. ECCV 2020.
2. Liu, R., et al. (2023). *Zero-1-to-3: Zero-shot One Image to 3D Object*. ICCV 2023.
3. Tochilkin, D., et al. (2024). *TripoSR: Fast 3D Object Reconstruction from a Single Image*. arXiv:2403.02151.
4. Xu, J., et al. (2024). *InstantMesh: Efficient 3D Mesh Generation from a Single Image with Sparse-view Large Reconstruction Models*. arXiv:2404.07191.
5. `rembg` (Daniel Gatis) — https://github.com/danielgatis/rembg
6. `trimesh` (Michael Dawson-Haggerty) — https://trimesh.org/
