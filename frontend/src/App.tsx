import { useEffect, useState } from "react";
import { ConsentBanner } from "./components/ConsentBanner";
import { HomePage } from "./pages/HomePage";
import { AboutPage } from "./pages/AboutPage";
import { TipsPage } from "./pages/TipsPage";
import { HistoryPage } from "./pages/HistoryPage";
import { FailureMuseumPage } from "./pages/FailureMuseumPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { TermsPage } from "./pages/TermsPage";
import { ContactPage } from "./pages/ContactPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { type HistoryItem, loadHistory } from "./lib/history";

type ConsentChoice = "pending" | "accepted" | "declined";
const CONSENT_KEY = "transform2shape_consent_v1";

function loadConsent(): ConsentChoice {
  try {
    const val = localStorage.getItem(CONSENT_KEY);
    if (val === "accepted" || val === "declined") return val;
  } catch {
    // Ignore storage access errors.
  }
  return "pending";
}

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname || "/";
}

const PAGE_TITLES: Record<string, string> = {
  "/": "Transform2Shape — Photo to Print Studio",
  "/about": "How It Works — Transform2Shape",
  "/tips": "Photo Tips — Transform2Shape",
  "/history": "Recent History — Transform2Shape",
  "/failures": "Failure Museum — Transform2Shape",
  "/privacy": "Privacy Policy — Transform2Shape",
  "/terms": "Terms of Use — Transform2Shape",
  "/contact": "Contact — Transform2Shape",
};

const ADSENSE_CLIENT = import.meta.env.VITE_ADSENSE_CLIENT || "";
const SPONSOR_URL = import.meta.env.VITE_SPONSOR_URL || "";

export function App() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [consent, setConsent] = useState<ConsentChoice>(() => loadConsent());

  useEffect(() => {
    document.title = PAGE_TITLES[path] || "Page Not Found — Transform2Shape";
  }, [path]);

  useEffect(() => {
    if (!ADSENSE_CLIENT) return;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="google-adsense-account"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "google-adsense-account";
      meta.content = ADSENSE_CLIENT;
      document.head.appendChild(meta);
    }
  }, []);

  useEffect(() => {
    function onPopState() {
      setPath(normalizePath(window.location.pathname));
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function navigate(nextPath: string) {
    const clean = normalizePath(nextPath);
    if (clean !== path) {
      window.history.pushState(null, "", clean);
      setPath(clean);
    }
  }

  function handleConsent(decision: "accepted" | "declined") {
    setConsent(decision);
    try {
      localStorage.setItem(CONSENT_KEY, decision);
    } catch {
      // Ignore storage errors.
    }
  }

  const consented = consent === "accepted";

  function renderPage() {
    switch (path) {
      case "/":
        return (
          <HomePage
            history={history}
            consented={consented}
            onHistoryChange={setHistory}
            selectedJobId={selectedJobId}
            onSelectJobId={setSelectedJobId}
          />
        );
      case "/about":
        return <AboutPage consented={consented} />;
      case "/tips":
        return <TipsPage consented={consented} />;
      case "/history":
        return (
          <HistoryPage
            items={history}
            consented={consented}
            onChange={setHistory}
            onOpenJob={(jobId) => {
              setSelectedJobId(jobId);
              navigate("/");
            }}
          />
        );
      case "/failures":
        return <FailureMuseumPage />;
      case "/privacy":
        return (
          <PrivacyPage
            consented={consented}
            onResetConsent={() => setConsent("pending")}
          />
        );
      case "/terms":
        return <TermsPage />;
      case "/contact":
        return <ContactPage consented={consented} />;
      default:
        return <NotFoundPage onGoHome={() => navigate("/")} />;
    }
  }

  const navItems = [
    { path: "/", label: "Workbench" },
    { path: "/about", label: "How it works" },
    { path: "/tips", label: "Photo tips" },
    { path: "/failures", label: "Limits" },
    { path: "/history", label: "History" },
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <a
            href="/"
            className="topbar-title"
            style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}
            onClick={(e) => {
              e.preventDefault();
              navigate("/");
            }}
          >
            <img src="/logo.svg" alt="" width={24} height={24} />
            <span>Transform2Shape</span>
          </a>
          <span className="topbar-tag">Photo to Print Studio</span>
        </div>

        <nav className="topbar-nav" aria-label="Main navigation">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              className="nav-link"
              aria-current={path === item.path ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigate(item.path);
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>

      <div key={path} className="page-fade">
        {renderPage()}
      </div>

      <footer className="footer">
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
          <img src="/logo.svg" alt="" width={16} height={16} />
          <span>Transform2Shape · Pretrained TripoSR + rembg + trimesh</span>
        </span>
        <span style={{ display: "inline-flex", gap: "12px", alignItems: "center" }}>
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              navigate("/privacy");
            }}
            style={{ color: "inherit" }}
          >
            Privacy
          </a>
          <a
            href="/terms"
            onClick={(e) => {
              e.preventDefault();
              navigate("/terms");
            }}
            style={{ color: "inherit" }}
          >
            Terms
          </a>
          <a
            href="/contact"
            onClick={(e) => {
              e.preventDefault();
              navigate("/contact");
            }}
            style={{ color: "inherit" }}
          >
            Contact
          </a>
          {SPONSOR_URL && (
            <a
              href={SPONSOR_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--accent)", fontWeight: 500 }}
            >
              Support
            </a>
          )}
          <span className="mono">Uploads auto-delete after 1h</span>
        </span>
      </footer>

      <ConsentBanner
        choice={consent}
        onDecide={handleConsent}
        onOpenPrivacy={() => navigate("/privacy")}
      />
    </div>
  );
}

export default App;
