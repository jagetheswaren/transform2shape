import { useEffect, useRef } from "react";

interface AdSlotProps {
  slotId: string;
  consented: boolean;
  placement?: string;
}

const ADSENSE_CLIENT = import.meta.env.VITE_ADSENSE_CLIENT || "";
const ENV_AD_DEBUG = import.meta.env.VITE_AD_DEBUG_PREVIEW === "true";

function isAdDebugPreviewEnabled(): boolean {
  if (ENV_AD_DEBUG) return true;
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("ad_debug") === "1";
  } catch {
    return false;
  }
}

export function AdSlot({ slotId, consented, placement = "content-bottom" }: AdSlotProps) {
  const pushedRef = useRef(false);
  const debugPreview = !ADSENSE_CLIENT && isAdDebugPreviewEnabled();

  useEffect(() => {
    if (!ADSENSE_CLIENT || !consented || pushedRef.current) return;
    const scriptId = "adsense-script";
    if (!document.getElementById(scriptId)) {
      const script = document.createElement("script");
      script.id = scriptId;
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADSENSE_CLIENT)}`;
      script.crossOrigin = "anonymous";
      document.head.appendChild(script);
    }
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      w.adsbygoogle = w.adsbygoogle || [];
      w.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // Ignore ad blocker failures cleanly.
    }
  }, [consented]);

  // Never render an empty gap unless consented and either AdSense or debug preview is enabled.
  if (!consented || (!ADSENSE_CLIENT && !debugPreview)) return null;

  if (debugPreview) {
    return (
      <aside
        aria-label="Advertisement debug preview"
        data-testid={`ad-slot-${placement}`}
        style={{
          border: "1px dashed var(--border-strong)",
          borderRadius: "4px",
          background: "var(--bg-surface)",
          padding: "10px 12px",
          minHeight: "92px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: "6px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
          <span className="mono" style={{ fontSize: "10px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
            Advertisement · Debug Preview
          </span>
          <span className="mono" style={{ fontSize: "10px", color: "var(--text-muted)" }}>
            slot: {slotId || placement}
          </span>
        </div>
        <div
          style={{
            borderRadius: "4px",
            background: "var(--bg-muted)",
            padding: "14px 12px",
            textAlign: "center",
            fontSize: "12px",
            color: "var(--text-secondary)",
          }}
        >
          Responsive AdSense container ready (set <code>VITE_ADSENSE_CLIENT</code> &amp; <code>VITE_ADSENSE_SLOT</code> for live ads)
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Advertisement"
      data-testid={`ad-slot-${placement}`}
      style={{
        border: "1px solid var(--border-subtle)",
        borderRadius: "4px",
        background: "var(--bg-surface)",
        padding: "8px",
        minHeight: "100px",
      }}
    >
      <div className="mono" style={{ fontSize: "10px", color: "var(--text-muted)", marginBottom: "4px" }}>
        Advertisement
      </div>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
