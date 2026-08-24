import React, { useEffect, useState } from "react";
import { NavBar } from "./components/NavBar";
import { useHashRoute } from "./router";
import { api } from "./api";
import type { Meta } from "./api";
import { Landing } from "./pages/Landing";
import { Projects } from "./pages/Projects";
import { Board } from "./pages/Board";
import { Schedule } from "./pages/Schedule";
import { Settings } from "./pages/Settings";
import { Guide } from "./pages/Guide";
import { PortalPage } from "./pages/PortalPage";
import { LoginPage } from "./pages/Login";
import { getSession } from "./session";

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: string }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: "" };
  }
  static getDerivedStateFromError(error: unknown) {
    return { hasError: true, error: String(error) };
  }
  componentDidCatch(error: unknown, info: unknown) {
    console.error("UI Error caught by boundary:", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="page" style={{ textAlign: "center", padding: "60px 20px" }}>
          <h2>Beklenmedik bir hata oluştu</h2>
          <p className="muted" style={{ margin: "10px 0 20px" }}>
            {this.state.error}
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
            <button
              className="btn primary"
              onClick={() => {
                this.setState({ hasError: false, error: "" });
                window.location.hash = "";
                window.location.reload();
              }}
            >
              Ana Sayfaya Dön
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                localStorage.removeItem("relay-session");
                window.location.hash = "";
                window.location.reload();
              }}
            >
              Oturumu Sıfırla
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const route = useHashRoute();
  const view = route[0] ?? "";

  return (
    <ErrorBoundary>
      {view === "portal" ? (
        <div className="portal-shell">
          <PortalPage slug={route[1] ?? ""} />
        </div>
      ) : (
        <AppShell view={view} route={route} />
      )}
    </ErrorBoundary>
  );
}

function AppShell({ view, route }: { view: string; route: string[] }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [, force] = useState(0);
  const session = getSession();

  useEffect(() => {
    api
      .meta()
      .then(setMeta)
      .catch(() => {});
  }, []);

  // Korunan sayfalar: yalnizca oturum acmis kullanicilar erisebilir
  const protectedViews = ["projects", "board", "schedule", "settings"];
  const isProtected = protectedViews.includes(view);
  const authRequired = !!meta?.authRequired;

  if (authRequired && isProtected && !session) {
    // korunan sayfa istendi ama oturum yok -> login'e yonlendir (hedefi hatirla)
    window.location.hash = `login?next=${encodeURIComponent(view)}`;
    return (
      <div className="login-shell">
        <p className="muted">Yönlendiriliyor…</p>
      </div>
    );
  }

  if (view === "login" || view === "register") {
    return (
      <LoginPage
        mode={view === "register" ? "signup" : "signin"}
        onAuthed={() => force((x) => x + 1)}
      />
    );
  }

  let content: React.ReactNode;
  switch (view) {
    case "":
      content = <Landing />;
      break;
    case "guide":
      content = <Guide />;
      break;
    case "projects":
      content = <Projects />;
      break;
    case "board":
      content = <Board projectId={route[1]} />;
      break;
    case "schedule":
      content = <Schedule />;
      break;
    case "settings":
      content = <Settings />;
      break;
    default:
      content = (
        <div className="page">
          <h1>404</h1>
          <p className="muted">
            Sayfa bulunamadı. <a href="#/">Ana sayfa</a>
          </p>
        </div>
      );
  }

  return (
    <div className="app">
      <NavBar
        user={session?.user?.email}
        onLogout={() => {
          localStorage.removeItem("relay-session");
          window.location.hash = "";
          force((x) => x + 1);
        }}
      />
      <div className="route-fade" key={view}>
        {content}
      </div>
      <footer className="footer muted small">Relay · Ham Feedback → AI Planı → İnsan Onayı → Ajan Uygulaması</footer>
    </div>
  );
}
