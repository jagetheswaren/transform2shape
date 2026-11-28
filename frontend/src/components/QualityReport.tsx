import { useState } from "react";
import type { QualityReport as QualityReportData } from "../lib/api";

interface QualityReportProps {
  report: QualityReportData;
  presetUsed?: string | null;
}

const PLA_DENSITY = 1.24;

export function QualityReport({ report, presetUsed }: QualityReportProps) {
  const [pricePerKg, setPricePerKg] = useState(1000);

  // Rough print estimate assuming ~25% effective fill (shells + 15% infill)
  const weightG =
    report.volume_cm3 !== null ? Number((report.volume_cm3 * PLA_DENSITY * 0.25).toFixed(1)) : null;
  const estCost = weightG !== null ? ((weightG / 1000) * pricePerKg).toFixed(2) : null;

  return (
    <section className="panel" aria-label="Mesh Doctor quality report">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}>
        <h2 className="panel-title" style={{ margin: 0 }}>
          Mesh Doctor Report {presetUsed ? `· ${presetUsed}` : ""}
        </h2>
        <span
          className="mono"
          style={{
            fontSize: "12px",
            fontWeight: 600,
            padding: "2px 8px",
            borderRadius: "4px",
            background: report.print_ready ? "var(--success-soft)" : "var(--warning-soft)",
            color: report.print_ready ? "var(--success)" : "var(--warning)",
          }}
        >
          {report.print_ready ? "Looks printable (basic check)" : "Needs repair in slicer"}
        </span>
      </div>

      <div
        className="mono"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: "8px",
          fontSize: "12px",
        }}
      >
        <div style={{ padding: "8px", background: "var(--bg-page)", border: "1px solid var(--border-subtle)", borderRadius: "4px" }}>
          <div style={{ color: "var(--text-muted)" }}>Components</div>
          <div>
            {report.components_before} -&gt; {report.components_after}
          </div>
        </div>
        <div style={{ padding: "8px", background: "var(--bg-page)", border: "1px solid var(--border-subtle)", borderRadius: "4px" }}>
          <div style={{ color: "var(--text-muted)" }}>Watertight</div>
          <div>
            {report.watertight_before ? "Yes" : "No"} -&gt; {report.watertight_after ? "Yes" : "No"}
          </div>
        </div>
        <div style={{ padding: "8px", background: "var(--bg-page)", border: "1px solid var(--border-subtle)", borderRadius: "4px" }}>
          <div style={{ color: "var(--text-muted)" }}>Faces</div>
          <div>
            {report.faces_before.toLocaleString()} -&gt; {report.faces_after.toLocaleString()}
          </div>
        </div>
        <div style={{ padding: "8px", background: "var(--bg-page)", border: "1px solid var(--border-subtle)", borderRadius: "4px" }}>
          <div style={{ color: "var(--text-muted)" }}>Size (mm)</div>
          <div>{report.size_mm.join(" x ")}</div>
        </div>
        <div style={{ padding: "8px", background: "var(--bg-page)", border: "1px solid var(--border-subtle)", borderRadius: "4px" }}>
          <div style={{ color: "var(--text-muted)" }}>Overhangs (&gt;45 deg)</div>
          <div>{report.overhang_percent}%</div>
        </div>
        <div style={{ padding: "8px", background: "var(--bg-page)", border: "1px solid var(--border-subtle)", borderRadius: "4px" }}>
          <div style={{ color: "var(--text-muted)" }}>Holes fixed</div>
          <div>{report.holes_filled}</div>
        </div>
      </div>

      {weightG !== null && estCost !== null && (
        <div
          style={{
            marginTop: "10px",
            padding: "8px 10px",
            background: "var(--bg-page)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "4px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            fontSize: "12px",
          }}
        >
          <span>
            <strong>Rough PLA estimate:</strong> ~{weightG} g ({report.volume_cm3} cm3) · ~{estCost} at{" "}
          </span>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <input
              type="number"
              min={1}
              value={pricePerKg}
              onChange={(e) => setPricePerKg(Math.max(1, Number(e.target.value) || 1))}
              className="mono"
              style={{ width: "74px", padding: "2px 6px", border: "1px solid var(--border-strong)", borderRadius: "4px" }}
              aria-label="Filament price per kilogram"
            />
            <span className="mono">/ kg</span>
          </label>
        </div>
      )}

      {report.notes.length > 0 && (
        <ul style={{ margin: "10px 0 0", paddingLeft: "18px", fontSize: "12px", color: "var(--text-secondary)" }}>
          {report.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
