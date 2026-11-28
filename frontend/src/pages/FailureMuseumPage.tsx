export function FailureMuseumPage() {
  const cases = [
    {
      title: "Blurry & compressed handheld photo (cluttered_blur.jpg)",
      cause: "Motion/focus blur softens object boundaries before TripoSR encodes features.",
      result: "Output mesh stays watertight (21,056 faces), but surface edges melt and fine geometry is lost.",
      fix: "Photo Coach warns when Laplacian sharpness drops; retake with steady focus.",
    },
    {
      title: "Thin protruding parts & noise islands (robot.png)",
      cause: "Marching cubes around thin limbs or antenna fragments leaves disconnected floating polygons.",
      result: "Raw mesh had 39,284 faces with floating artifacts; Mesh Doctor stripped 1,348 noise faces down to 37,936.",
      fix: "Largest-component filtering removes specks while preserving the main figure.",
    },
    {
      title: "Transparent glass or chrome",
      cause: "Background segmentation and monocular depth treat specular highlights or see-through glass as background.",
      result: "Holes or collapsed regions appear in the reconstructed volume.",
      fix: "Use matte objects against a solid contrasting surface.",
    },
    {
      title: "Unseen rear geometry",
      cause: "Single-image reconstruction only observes the front view.",
      result: "The back surface is inferred by TripoSR and tends to look smoother or generic.",
      fix: "Pick a 3/4 view slightly above eye level so more sides are visible.",
    },
  ];

  return (
    <main className="content-page">
      <section className="panel">
        <h1 style={{ margin: "0 0 8px", fontSize: "22px" }}>Failure Museum (Honest Limits)</h1>
        <p style={{ margin: 0, color: "var(--text-secondary)" }}>
          Single-image 3D AI fails in predictable ways. Rather than hiding weak cases, these real
          failure patterns explain why Photo Coach and Mesh Doctor exist.
        </p>
      </section>

      <div className="tips-grid">
        {cases.map((item) => (
          <article key={item.title} className="panel" style={{ display: "grid", gap: "8px" }}>
            <h2 style={{ margin: 0, fontSize: "15px" }}>{item.title}</h2>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)" }}>
              <strong>Cause:</strong> {item.cause}
            </p>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)" }}>
              <strong>Observed result:</strong> {item.result}
            </p>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--accent)" }}>
              <strong>How the studio handles it:</strong> {item.fix}
            </p>
          </article>
        ))}
      </div>
    </main>
  );
}
