import { useEffect, useRef } from "react";

interface AdSlotProps {
  slotId: string;
  consented: boolean;
}

const ADSENSE_CLIENT = import.meta.env.VITE_ADSENSE_CLIENT || "";

export function AdSlot({ slotId, consented }: AdSlotProps) {
  const pushedRef = useRef(false);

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

  // Never render an empty gap unless AdSense is configured and consented.
  if (!ADSENSE_CLIENT || !consented) return null;

  return (
    <aside
      aria-label="Advertisement"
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
