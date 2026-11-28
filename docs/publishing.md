# Publishing Material & Demo Script

## 1. Two-Minute Demo Video Script

- **0:00 – 0:15 | Problem & Intro**
  - Show the empty Transform2Shape workbench (`http://localhost:5173` or live URL).
  - Voiceover: *"Creating 3D assets from a single photo usually takes manual modeling or multi-view capture. Transform2Shape turns one object photograph into a cleaned, browser-viewable 3D mesh in GLB, OBJ, and STL formats."*
- **0:15 – 0:40 | Upload & Validation**
  - Drop a bad file (or show the 10 MB / JPG-PNG-WEBP check), then drop `samples/chair.png` and click **Generate 3D Model**.
  - Voiceover: *"Uploads are validated on the client and again on the FastAPI backend using real image headers and dimension limits."*
- **0:40 – 1:10 | Background Removal & Reconstruction**
  - Point out the stage list (`Validating -> Removing background -> Building 3D shape -> Cleaning mesh -> Exporting`) and the neutral-gray cleaned preview.
  - Voiceover: *"First, `rembg` isolates the object and frames it on neutral gray. Then the pretrained TripoSR transformer predicts a 3D triplane and extracts a mesh, followed by `trimesh` cleanup and Y-up normalization."*
- **1:10 – 1:40 | Interactive 3D Viewer & Exports**
  - Orbit/zoom the generated chair in the dark viewer, toggle **Wireframe**, **Grid**, and **Lighting**, point out the vertex/face counter, and download **GLB** / **OBJ** / **STL**.
  - `[ADD MY DATA: Optionally open the downloaded model.glb in Blender to confirm scale and vertex colors]`
- **1:40 – 2:00 | How It Works, Limits & Closing**
  - Click **How it works** to show the pipeline summary, open-source credits, and honest limitations (single-view ambiguity, blurry/cluttered scenes).

## 2. LinkedIn Post Draft

> I built **Transform2Shape**, an open-source web app that turns a single object photo into an interactive, downloadable 3D mesh (GLB, OBJ, STL).
>
> Instead of training a model from scratch, this project integrates the pretrained **TripoSR** model into a complete engineering pipeline:
> - **Validation & Queueing:** FastAPI backend checking real image bytes/dimensions, single-GPU worker queue with cancellation, timeout, and IP rate limiting.
> - **Preprocessing & Mesh Cleanup:** `rembg` background segmentation with 85% framing, automatic CUDA OOM lower-resolution fallback (tested within 4 GB VRAM on an RTX 3050 Laptop GPU), and `trimesh` component filtering + Y-up normalization.
> - **Interactive Workbench:** React + TypeScript + Three.js (`@react-three/fiber` / `drei`) viewer with wireframe, grid, lighting, screenshot capture, and recent history.
>
> Code and benchmarks are on GitHub: `[ADD MY DATA: GitHub repo URL]`
> Live demo: `[ADD MY DATA: Vercel URL]`

## 3. Hackathon / College Portal Submission Description

Transform2Shape is an end-to-end single-image-to-3D web application built with React, TypeScript, Three.js, FastAPI, `rembg`, pretrained `TripoSR`, and `trimesh`. A user uploads one JPG, PNG, or WEBP photo; the backend validates the image, removes the background, reconstructs a 3D mesh on GPU/CPU, cleans disconnected fragments, normalizes coordinates to unit Y-up space, and serves interactive GLB previews alongside downloadable GLB, OBJ, and STL exports.

## 4. Release Checklist (`v1.0.0`)

1. Configure your Git identity if not already set:
   ```bash
   git config --global user.name "Your Name"
   git config --global user.email "you@example.com"
   ```
2. Add screenshots/GIF to `docs/screenshots/` and fill in `[ADD MY DATA]` placeholders in `README.md` and `docs/report.md`.
3. Create your initial commit and release tag:
   ```bash
   git add .
   git commit -m "build transform2shape backend, pipeline, frontend, and docs"
   git tag -a v1.0.0 -m "Transform2Shape v1.0.0"
   ```
4. Push to GitHub (`git push -u origin main --tags`) and create a GitHub Release for `v1.0.0` (suggested topics: `3d-reconstruction`, `triposr`, `fastapi`, `react-three-fiber`, `computer-vision`).
