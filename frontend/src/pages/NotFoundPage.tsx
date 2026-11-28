import { Button } from "../components/Button";

interface NotFoundPageProps {
  onGoHome: () => void;
}

export function NotFoundPage({ onGoHome }: NotFoundPageProps) {
  return (
    <main className="content-page">
      <section className="panel" style={{ textAlign: "center", padding: "48px 24px" }}>
        <p className="mono" style={{ margin: "0 0 8px", color: "var(--text-muted)" }}>
          404
        </p>
        <h1 style={{ margin: "0 0 10px", fontSize: "22px" }}>Page not found</h1>
        <p style={{ margin: "0 0 20px", color: "var(--text-secondary)" }}>
          That route does not exist on Transform2Shape.
        </p>
        <Button variant="primary" onClick={onGoHome}>
          Back to Workbench
        </Button>
      </section>
    </main>
  );
}
