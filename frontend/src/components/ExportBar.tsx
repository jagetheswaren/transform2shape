import { getModelUrl, type JobFiles } from "../lib/api";
import { formatBytes } from "../lib/history";

interface ExportBarProps {
  jobId: string | null;
  files: JobFiles | null;
}

const PRINT_ORDER_URL = import.meta.env.VITE_PRINT_ORDER_URL || "";

export function ExportBar({ jobId, files }: ExportBarProps) {
  const ready = Boolean(jobId && files);

  return (
    <div className="panel export-bar">
      <div>
        <div style={{ fontWeight: 600, fontSize: "14px" }}>Export 3D Model</div>
        <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
          {ready
            ? "Normalized to Y-up, unit scale. GLB and OBJ include vertex colors."
            : "Download buttons enable once generation finishes."}
        </div>
      </div>

      <div className="export-buttons">
        {(
          [
            { fmt: "glb", label: "GLB", bytes: files?.glb_bytes },
            { fmt: "obj", label: "OBJ", bytes: files?.obj_bytes },
            { fmt: "stl", label: "STL", bytes: files?.stl_bytes },
          ] as const
        ).map((item) =>
          ready && jobId ? (
            <a
              key={item.fmt}
              href={getModelUrl(jobId, item.fmt)}
              download
              className={item.fmt === "glb" ? "btn btn-primary" : "btn"}
            >
              <span>Download {item.label}</span>
              {item.bytes !== undefined && (
                <span className="mono" style={{ fontSize: "12px", opacity: 0.85 }}>
                  ({formatBytes(item.bytes)})
                </span>
              )}
            </a>
          ) : (
            <button key={item.fmt} type="button" className="btn" disabled>
              Download {item.label}
            </button>
          )
        )}
        {ready && PRINT_ORDER_URL && (
          <a
            href={PRINT_ORDER_URL}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="btn"
          >
            Order 3D Print
          </a>
        )}
      </div>
    </div>
  );
}
