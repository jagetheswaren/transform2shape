import { AdSlot } from "../components/AdSlot";

interface AboutPageProps {
  consented?: boolean;
}

export function AboutPage({ consented = false }: AboutPageProps) {
  return (
    <main className="content-page">
      <section className="panel">
        <h1 style={{ margin: "0 0 8px", fontSize: "22px" }}>How Transform2Shape Works</h1>
        <p style={{ margin: 0, color: "var(--text-secondary)" }}>
          Transform2Shape is a Photo-to-Print studio combining Photo Coach pre-checks, pretrained
          TripoSR reconstruction with VRAM-aware presets, Mesh Doctor geometry repair, and real-size
          GLB/OBJ/STL exports. TripoSR weights are used directly without retraining; this project&apos;s
          contribution is the surrounding pipeline, mesh processing, API, and UI.
        </p>
      </section>

      <section className="panel">
        <h2 className="panel-title">Four-Stage Studio Pipeline</h2>
        <ol style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "10px" }}>
          <li>
            <strong>Photo Coach:</strong> Checks resolution, Laplacian blur variance, brightness,
            background separation, border cropping, and clutter in ~1 second before queueing GPU work.
          </li>
          <li>
            <strong>Generate (rembg + TripoSR):</strong> Isolates the subject, composites onto
            neutral gray at 85% framing, picks the best resolution (<code>128</code> /{" "}
            <code>192</code> / <code>256</code>) for free VRAM, and predicts a 3D triplane mesh.
          </li>
          <li>
            <strong>Mesh Doctor:</strong> Drops floating fragments, strips degenerate/duplicate
            faces, repairs normals, fills small holes, computes overhangs, and generates a quality report.
          </li>
          <li>
            <strong>Output:</strong> Scales <code>STL</code> and <code>OBJ</code> to your target print
            height in mm, normalizes <code>GLB</code> for the browser turntable, and serves
            downloadable files.
          </li>
        </ol>
      </section>

      <section className="panel">
        <h2 className="panel-title">Models &amp; Open-Source Credits</h2>
        <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "8px" }}>
          <li>
            <strong>TripoSR</strong> (VAST-AI-Research / Stability AI) — MIT License (pretrained).
          </li>
          <li>
            <strong>rembg</strong> — MIT License (<code>u2netp</code> segmentation).
          </li>
          <li>
            <strong>trimesh</strong> &amp; <strong>fast-simplification</strong> — MIT License.
          </li>
          <li>
            <strong>Three.js / react-three-fiber / drei</strong> — MIT License.
          </li>
        </ul>
      </section>

      <AdSlot slotId={import.meta.env.VITE_ADSENSE_SLOT || ""} consented={consented} />
    </main>
  );
}
