import type { PrecheckResponse } from "../lib/api";

interface PhotoCoachCardProps {
  loading: boolean;
  result: PrecheckResponse | null;
  error: string | null;
}

export function PhotoCoachCard({ loading, result, error }: PhotoCoachCardProps) {
  if (!loading && !result && !error) return null;

  return (
    <div
      style={{
        marginTop: "12px",
        padding: "10px",
        borderRadius: "4px",
        border: "1px solid var(--border-subtle)",
        background: "var(--bg-page)",
      }}
      aria-live="polite"
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
        <span className="mono" style={{ fontSize: "12px", fontWeight: 600 }}>
          Photo Coach
        </span>
        {result && (
          <span
            className="mono"
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color:
                result.verdict === "good"
                  ? "var(--success)"
                  : result.verdict === "warn"
                    ? "var(--warning)"
                    : "var(--danger)",
            }}
          >
            Score {result.score}/100 ({result.verdict})
          </span>
        )}
      </div>

      {loading && (
        <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
          Checking blur, lighting, and object framing...
        </div>
      )}

      {error && (
        <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
          Photo Coach skipped: {error}
        </div>
      )}

      {result && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "4px" }}>
          {result.checks.map((item) => (
            <li
              key={item.name}
              style={{
                fontSize: "12px",
                display: "flex",
                justifyContent: "space-between",
                gap: "8px",
                color:
                  item.status === "ok"
                    ? "var(--text-secondary)"
                    : item.status === "warn"
                      ? "var(--warning)"
                      : "var(--danger)",
              }}
            >
              <span>{item.message}</span>
              <span className="mono" style={{ textTransform: "uppercase", flexShrink: 0 }}>
                {item.status}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
