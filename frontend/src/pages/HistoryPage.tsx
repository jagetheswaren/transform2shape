import { AdSlot } from "../components/AdSlot";
import { Button } from "../components/Button";
import { clearHistory, type HistoryItem, removeHistoryItem } from "../lib/history";

interface HistoryPageProps {
  items: HistoryItem[];
  consented?: boolean;
  onChange: (next: HistoryItem[]) => void;
  onOpenJob: (jobId: string) => void;
}

export function HistoryPage({
  items,
  consented = false,
  onChange,
  onOpenJob,
}: HistoryPageProps) {
  return (
    <main className="content-page">
      <section
        className="panel"
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}
      >
        <div>
          <h1 style={{ margin: "0 0 4px", fontSize: "22px" }}>Recent History</h1>
          <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "14px" }}>
            Last 10 generations stored in this browser. Server files expire after 1 hour.
          </p>
        </div>

        {items.length > 0 && (
          <Button variant="danger" onClick={() => onChange(clearHistory())}>
            Clear all
          </Button>
        )}
      </section>

      {items.length === 0 ? (
        <section className="panel">
          <p style={{ margin: 0, color: "var(--text-muted)" }}>
            No generations saved yet. Upload a photo on the Workbench to create one.
          </p>
        </section>
      ) : (
        <div className="history-grid">
          {items.map((item) => {
            const dateLabel = new Date(item.createdAt).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <article key={item.jobId} className="panel" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {item.thumbnailDataUrl ? (
                  <img
                    src={item.thumbnailDataUrl}
                    alt={item.fileName}
                    style={{
                      width: "100%",
                      height: "140px",
                      objectFit: "cover",
                      borderRadius: "4px",
                      border: "1px solid var(--border-subtle)",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: "100%",
                      height: "140px",
                      background: "var(--bg-muted)",
                      borderRadius: "4px",
                    }}
                  />
                )}

                <div>
                  <div style={{ fontWeight: 500, fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {item.fileName}
                  </div>
                  <div className="mono" style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    {dateLabel} · {item.jobId.slice(0, 8)}
                  </div>
                </div>

                <div style={{ display: "flex", gap: "8px" }}>
                  <Button variant="primary" onClick={() => onOpenJob(item.jobId)} style={{ flex: 1 }}>
                    Open
                  </Button>
                  <Button
                    onClick={() => onChange(removeHistoryItem(item.jobId))}
                    aria-label={`Delete ${item.fileName} from history`}
                  >
                    Delete
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AdSlot slotId={import.meta.env.VITE_ADSENSE_SLOT || ""} consented={consented} />
    </main>
  );
}
