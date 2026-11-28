import { Button } from "./Button";

interface ConsentBannerProps {
  choice: "pending" | "accepted" | "declined";
  onDecide: (decision: "accepted" | "declined") => void;
  onOpenPrivacy: () => void;
}

export function ConsentBanner({ choice, onDecide, onOpenPrivacy }: ConsentBannerProps) {
  if (choice !== "pending") return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie and privacy preference"
      style={{
        position: "fixed",
        bottom: "16px",
        left: "16px",
        right: "16px",
        maxWidth: "760px",
        margin: "0 auto",
        zIndex: 40,
        background: "var(--bg-surface)",
        border: "1px solid var(--border-strong)",
        borderRadius: "4px",
        padding: "12px 16px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
      }}
    >
      <div style={{ fontSize: "13px", color: "var(--text-secondary)", flex: "1 1 280px" }}>
        Transform2Shape keeps recent job IDs in local browser storage and deletes server uploads
        after 1 hour. Optional ads/analytics load only if you accept.{" "}
        <a
          href="/privacy"
          onClick={(e) => {
            e.preventDefault();
            onOpenPrivacy();
          }}
          style={{ color: "var(--accent)", fontWeight: 500 }}
        >
          Privacy policy
        </a>
      </div>

      <div style={{ display: "flex", gap: "8px" }}>
        <Button onClick={() => onDecide("declined")}>Essential only</Button>
        <Button variant="primary" onClick={() => onDecide("accepted")}>
          Accept all
        </Button>
      </div>
    </div>
  );
}
