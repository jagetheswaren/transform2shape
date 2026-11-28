# Deployment Guide (Hugging Face Spaces + Vercel)

## 1. Security & Pre-Deploy Checklist

- **Secrets:** Verify `.env` is ignored by `.gitignore` and never committed. Only `.env.example` files belong in Git.
- **Upload isolation:** Uploaded images and generated meshes live inside `STORAGE_DIR` (`./storage/jobs/<uuid>/`), are never served as a directory listing, and are deleted automatically after `JOB_TTL_SECONDS` (`3600` seconds).
- **Input limits:** Max upload size (`10 MB`), dimension bounds (`64x64` to `8000x8000`), per-IP hourly rate limiting (`RATE_LIMIT_PER_HOUR=10`, `X-Forwarded-For` aware), and queue cap (`MAX_QUEUE_SIZE=20`) are enforced on the backend.

## 2. Backend on Hugging Face Spaces (Docker)

### Hardware Tiers & Behavior
- **CPU Basic (Free):** 2 vCPU, 16 GB RAM, no GPU. Sleeps after ~48 hours of inactivity; cold start takes ~30–60 seconds, and each TripoSR inference takes ~60–180+ seconds. Suitable only for low-traffic demos.
- **Nvidia T4 Small (Paid, ~$0.40/hr at standard HF rates — check current HF Spaces pricing):** 16 GB VRAM, runs `mc_resolution=128` or `256` in a few seconds per job.

### Build-Time vs First-Start Model Weights
- [`backend/Dockerfile`](../backend/Dockerfile) downloads `stabilityai/TripoSR` (`model.ckpt`, ~1.6 GB) on first startup by default to keep Docker image pushes fast and stay under build layer limits.
- If you want faster cold starts on a paid GPU Space, uncomment the `hf_hub_download` line in `backend/Dockerfile` so weights are baked into the image.

### Steps on Hugging Face
1. Create a new Space at `https://huggingface.co/new-space`:
   - **SDK:** Docker (Blank)
   - **Hardware:** `T4 small` (recommended) or `CPU basic` (testing)
2. Add a `README.md` frontmatter header at the root of the Space repo (or push `backend/` + `backend/Dockerfile` as the Space root) with:
   ```yaml
   ---
   title: Transform2Shape API
   sdk: docker
   app_port: 7860
   ---
   ```
3. In **Space Settings -> Variables**, add:
   - `ALLOWED_ORIGINS=https://<your-vercel-app>.vercel.app`
   - `MC_RESOLUTION=128` (or `256` on 16 GB T4)
   - `CHUNK_SIZE=4096` (or `8192` on 16 GB T4)
   - `RATE_LIMIT_PER_HOUR=10`
4. Wait for the Space build to reach **Running**, then verify:
   ```bash
   curl https://<your-hf-user>-<your-space>.hf.space/api/health
   ```

## 3. Frontend on Vercel

1. Push the `transform2shape` repository to GitHub.
2. In Vercel, click **Add New -> Project** and import your GitHub repo.
3. Configure build settings:
   - **Root Directory:** `frontend`
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Under **Environment Variables**, add:
   - `VITE_API_URL=https://<your-hf-user>-<your-space>.hf.space`
5. Deploy. `frontend/vercel.json` handles SPA rewrites to `index.html`.
6. Copy your final Vercel URL (`https://<project>.vercel.app`) back into `ALLOWED_ORIGINS` on your Hugging Face Space and restart the Space.

## 4. Live Verification After Deploy

1. Open your Vercel URL and confirm there is no `"Backend server is offline"` banner.
2. Upload `samples/chair.png` and verify:
   - If the Space just woke up, the UI displays the cold-start notice after 6 seconds.
   - Background-removed preview appears during processing.
   - The 3D viewer renders the normalized chair mesh and GLB/OBJ/STL downloads work.
