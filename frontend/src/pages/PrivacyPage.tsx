import { AdSlot } from "../components/AdSlot";

interface PrivacyPageProps {
  consented: boolean;
  onResetConsent: () => void;
}

export function PrivacyPage({ consented, onResetConsent }: PrivacyPageProps) {
  return (
    <main className="content-page">
      <section className="panel">
        <h1 style={{ margin: "0 0 8px", fontSize: "22px" }}>Privacy Policy</h1>
        <p style={{ margin: 0, color: "var(--text-secondary)" }}>
          Plain-language summary of how Transform2Shape handles your photos and browser data.
          This document is informational and not legal advice.
        </p>
      </section>

      <section className="panel" style={{ display: "grid", gap: "10px" }}>
        <h2 className="panel-title">Uploaded Photos &amp; 3D Models</h2>
        <p style={{ margin: 0 }}>
          Uploaded photos, cleaned previews, and generated 3D meshes (<code>GLB</code>,{" "}
          <code>OBJ</code>, <code>STL</code>) are stored temporarily under random UUID job IDs
          solely to run reconstruction and serve your downloads. All job files are deleted
          automatically after <strong>1 hour</strong>.
        </p>
        <p style={{ margin: 0 }}>
          Your photos are <strong>not</strong> used to train or fine-tune any AI models.
        </p>
      </section>

      <section className="panel" style={{ display: "grid", gap: "10px" }}>
        <h2 className="panel-title">Browser Storage, Cookies &amp; Ads</h2>
        <p style={{ margin: 0 }}>
          The Workbench stores your last 10 job IDs and thumbnails locally in{" "}
          <code>localStorage</code> so you can reopen recent results. You can delete individual
          items or clear history at any time.
        </p>
        <p style={{ margin: 0 }}>
          Optional advertising (such as Google AdSense, when enabled) and analytics scripts are
          loaded only after you click <strong>Accept all</strong> in the consent banner. Learn{" "}
          <a
            href="https://policies.google.com/technologies/partner-sites"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--accent)", fontWeight: 500 }}
          >
            how Google uses information from sites that use its services
          </a>{" "}
          or manage preferences in{" "}
          <a
            href="https://adssettings.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--accent)", fontWeight: 500 }}
          >
            Google Ad Settings
          </a>
          .
        </p>
        <div>
          <button type="button" className="btn" onClick={onResetConsent}>
            Change consent preference
          </button>
        </div>
      </section>

      <AdSlot slotId={import.meta.env.VITE_ADSENSE_SLOT || ""} consented={consented} />
    </main>
  );
}
