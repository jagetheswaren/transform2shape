import { AdSlot } from "../components/AdSlot";

interface TipsPageProps {
  consented?: boolean;
}

export function TipsPage({ consented = false }: TipsPageProps) {
  return (
    <main className="content-page">
      <section className="panel">
        <h1 style={{ margin: "0 0 8px", fontSize: "22px" }}>Photo Tips for Better 3D Models</h1>
        <p style={{ margin: 0, color: "var(--text-secondary)" }}>
          Single-image reconstruction works best when the subject is sharp, centered, and easy to
          separate from the background.
        </p>
      </section>

      <div className="tips-grid">
        <section className="panel">
          <h2 className="panel-title">Do (Works Well)</h2>
          <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "8px" }}>
            <li>Photograph one matte or painted object at a time.</li>
            <li>Use a 3/4 angle slightly above eye level so width, height, and depth are visible.</li>
            <li>Shoot against a plain, contrasting table or wall with soft, even light.</li>
            <li>Keep the entire object inside the frame without cropping edges.</li>
          </ul>
        </section>

        <section className="panel">
          <h2 className="panel-title">Don&apos;t (Common Failures)</h2>
          <ul style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "8px" }}>
            <li>Avoid straight front-on or flat top-down views (causes flattened depth).</li>
            <li>Avoid cluttered rooms or multiple overlapping objects (<code>rembg</code> may merge them).</li>
            <li>Avoid glass, mirrors, chrome, or thin wires/spokes.</li>
            <li>Avoid motion blur or harsh dark shadows that clip parts of the silhouette.</li>
          </ul>
        </section>
      </div>

      <section className="panel">
        <h2 className="panel-title">Checking Your Result</h2>
        <p style={{ margin: 0, color: "var(--text-secondary)" }}>
          Inspect the Photo Coach score first, then use <strong>Clay</strong> and{" "}
          <strong>Overhangs</strong> (shown after a model finishes generating) in the 3D viewer to
          check geometry and support angles before slicing your STL.
        </p>
      </section>

      <AdSlot slotId={import.meta.env.VITE_ADSENSE_SLOT || ""} consented={consented} />
    </main>
  );
}
