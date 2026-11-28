# Transform2Shape Launch, 24/7 Hosting & Monetization Guide

This guide explains how to deploy **Transform2Shape** online 24/7, connect a custom domain, verify Search Console & policies, enable Google AdSense, and monetize the studio.

---

## 1. Free & 24/7 Hosting Architecture

| Component | Recommended Host | Cost & Uptime | Notes |
|---|---|---|---|
| **Frontend** (`frontend/`) | **Vercel Hobby** or **Cloudflare Pages** | **Free, 24/7 always-on CDN** | `frontend/vercel.json` already configures SPA rewrites and security headers. |
| **Backend** (`backend/`) — Free CPU | **Hugging Face Spaces** (Docker SDK) | **Free**, sleeps after **48h** of zero traffic | `backend/Dockerfile` exposes port `7860` and clones `TripoSR`. CPU inference takes ~1–3 min/model. |
| **Backend** — Local GPU Beta | Your RTX 3050 PC + **Cloudflare Tunnel** | **Free**, fast (~15–40s) | Runs 24/7 only while your PC stays powered on. |
| **Backend** — Production 24/7 GPU | **Modal**, **RunPod Serverless**, or **Replicate** | **Pay-per-second GPU** (near $0 idle) | Ideal once user traffic grows beyond free CPU speed. |

### Deploy Frontend on Vercel
1. Connect GitHub repository `jagetheswaren/transform2shape` to Vercel.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variables:
   - `VITE_API_URL=https://<your-backend-space-or-api-domain>`
   - `VITE_SUPPORT_EMAIL=you@yourdomain.com`
   - `VITE_AD_DEBUG_PREVIEW=false`
4. Deploy.

### Deploy Backend on Hugging Face Spaces (Docker)
1. Create a new Space on `https://huggingface.co/spaces` with SDK **Docker** (Free `CPU basic · 2 vCPU · 16 GB RAM`).
2. Push this repository (or connect `backend/Dockerfile` from root/Space config; note `backend/Dockerfile` builds from repo root expecting `COPY backend /app/backend` or set Space `app_port: 7860`).
3. Set `ALLOWED_ORIGINS=["https://yourdomain.com","https://your-vercel-app.vercel.app"]` in Space Secrets/Variables.
4. Your API URL will be `https://<user>-<space>.hf.space` (`GET /api/health` confirms readiness).

---

## 2. Custom Domain & Search Console Setup

Google AdSense generally requires a **real top-level domain you own** (`.com`, `.in`, `.org`, `.dev`) with DNS access and root `/ads.txt`.

1. **Get a Domain:**
   - **Free (students):** GitHub Student Developer Pack (1-year `.me`, `.tech`, or `.live`).
   - **At-cost (~$10/yr):** Cloudflare Registrar or Porkbun.
2. **Connect Domain to Vercel:** Add your domain in Vercel → Project Settings → Domains and update DNS records (HTTPS SSL is automatic).
3. **Update Static SEO Files:** Update `frontend/public/sitemap.xml` `<loc>` entries to full `https://yourdomain.com/...` URLs and add `Sitemap: https://yourdomain.com/sitemap.xml` to `frontend/public/robots.txt`.
4. **Verify in Google Search Console:** Add `https://yourdomain.com`, verify via DNS TXT record, and submit `sitemap.xml`.

---

## 3. License, Privacy, Terms & Contact Compliance

- **Open-Source License:** Root `LICENSE` is **MIT License**, matching TripoSR, `rembg`, `trimesh`, and Three.js (all permissive MIT for commercial websites).
- **Required Trust Pages Already Built:**
  - `/about` (`AboutPage.tsx`) — Architecture & open-source model credits
  - `/privacy` (`PrivacyPage.tsx`) — 1-hour auto-deletion, localStorage disclosure, consent reset, Google Partner cookie policy link
  - `/terms` (`TermsPage.tsx`) — As-is AI mesh disclaimer and user content ownership
  - `/contact` (`ContactPage.tsx`) — Set `VITE_SUPPORT_EMAIL` before submitting to AdSense
  - `ConsentBanner.tsx` — Blocks ad scripts until user accepts

---

## 4. Connect Google AdSense & Pass Review

1. **Strengthen Content First:** AdSense rejects thin single-page utilities. Keep `/about`, `/tips`, `/failures`, and expand guides/examples so reviewers see clear educational value.
2. **Apply at `https://adsense.google.com`:** Add `https://yourdomain.com`.
3. **Enable Verification & `ads.txt`:**
   - Edit `frontend/public/ads.txt`:
     ```text
     google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
     ```
   - Set Vercel environment variables:
     - `VITE_ADSENSE_CLIENT=ca-pub-XXXXXXXXXXXXXXXX`
     - `VITE_ADSENSE_SLOT=1234567890`
     - `VITE_AD_DEBUG_PREVIEW=false`
   - Redeploy. `App.tsx` automatically injects `<meta name="google-adsense-account">` in `<head>` for site verification while `AdSlot.tsx` keeps ad scripts gated behind user consent.

---

## 5. Five Ways to Earn Money from Transform2Shape

1. **Google AdSense / EthicalAds (`AdSlot.tsx`):** Passive display revenue across Workbench bottom, `/about`, `/tips`, `/history`, `/privacy`, `/contact`.
2. **Print-on-Demand Referral (`VITE_PRINT_ORDER_URL`):** Set `VITE_PRINT_ORDER_URL` (e.g. Craftcloud, Treatstock, JLC3DP affiliate link) to enable the **"Order 3D Print"** button right inside `ExportBar.tsx` next to `Download STL`.
3. **3D Printer & Filament Affiliates:** Add Amazon Associates / Bambu Lab / Creality / Prusa affiliate links alongside the **Rough PLA estimate** in `QualityReport.tsx` and `/tips`.
4. **Freemium / Pro Credits (Razorpay or Stripe):** Keep `Fast (128)` ad-supported free, and link `VITE_SPONSOR_URL` (or a paid credit checkout) for ad-free mode, `High (256)` GPU priority queue, and multi-view exports.
5. **Maker Sponsorships & Custom B2B Pipelines:** Link GitHub Sponsors / Buy Me a Coffee via `VITE_SPONSOR_URL` and offer custom product-to-3D workflows for e-commerce teams.
