import type { HistoryItem } from "../lib/history";

interface HistoryStripProps {
  items: HistoryItem[];
  activeJobId: string | null;
  onSelect: (item: HistoryItem) => void;
}

export function HistoryStrip({ items, activeJobId, onSelect }: HistoryStripProps) {
  if (items.length === 0) return null;

  return (
    <section className="panel" aria-label="Recent generations">
      <h2 className="panel-title">Recent results</h2>
      <div className="history-strip">
        {items.map((item) => {
          const shortDate = new Date(item.createdAt).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          });
          const isActive = item.jobId === activeJobId;

          return (
            <button
              key={item.jobId}
              type="button"
              className="history-card"
              onClick={() => onSelect(item)}
              style={isActive ? { borderColor: "var(--accent)" } : undefined}
              aria-label={`Open ${item.fileName} from ${shortDate}`}
            >
              {item.thumbnailDataUrl ? (
                <img
                  src={item.thumbnailDataUrl}
                  alt={item.fileName}
                  className="history-thumb"
                />
              ) : (
                <div className="history-thumb" />
              )}
              <span
                style={{
                  fontSize: "12px",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  width: "100%",
                }}
              >
                {item.fileName}
              </span>
              <span className="history-date">{shortDate}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
