import { AdSlot } from "../components/AdSlot";

interface ContactPageProps {
  consented?: boolean;
}

const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || "";
const SPONSOR_URL = import.meta.env.VITE_SPONSOR_URL || "";

export function ContactPage({ consented = false }: ContactPageProps) {
  return (
    <main className="content-page">
      <section className="panel">
        <h1 style={{ margin: "0 0 8px", fontSize: "22px" }}>Contact &amp; Support</h1>
        <p style={{ margin: 0, color: "var(--text-secondary)" }}>
          Questions about Transform2Shape, bug reports, privacy inquiries, or licensing feedback.
        </p>
      </section>

      <section className="panel" style={{ display: "grid", gap: "10px" }}>
        <h2 className="panel-title">Reach Out</h2>
        {SUPPORT_EMAIL ? (
          <p style={{ margin: 0 }}>
            <strong>Email:</strong>{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: "var(--accent)", fontWeight: 500 }}>
              {SUPPORT_EMAIL}
            </a>
          </p>
        ) : (
          <p style={{ margin: 0, color: "var(--text-secondary)" }}>
            Set <code>VITE_SUPPORT_EMAIL</code> in your deployment environment to publish a direct
            support address here before applying for advertising networks.
          </p>
        )}
        <p style={{ margin: 0 }}>
          <strong>Bug reports &amp; feature requests:</strong>{" "}
          <a
            href="https://github.com/jagetheswaren/transform2shape/issues"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--accent)", fontWeight: 500 }}
          >
            GitHub Issues
          </a>
        </p>
        <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "13px" }}>
          Uploaded photos and generated 3D exports auto-delete from the server after 1 hour. You can
          also clear local history anytime on the History page.
        </p>
        {SPONSOR_URL && (
          <p style={{ margin: 0 }}>
            <strong>Support server &amp; GPU hosting:</strong>{" "}
            <a
              href={SPONSOR_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--accent)", fontWeight: 500 }}
            >
              Sponsor / Pro Access
            </a>
          </p>
        )}
      </section>

      <AdSlot slotId={import.meta.env.VITE_ADSENSE_SLOT || ""} consented={consented} />
    </main>
  );
}
