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
import { ConnectPage } from "./pages/ConnectPage";
import { OauthAuthorizePage } from "./pages/OauthAuthorizePage";
import { CommandPalette, useCommandPalette } from "./components/CommandPalette";
import { Toaster } from "./components/Toast";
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
    console.error("UI error:", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="page" style={{ textAlign: "center", paddingTop: "18vh" }}>
          <h1 style={{ fontSize: 22, fontWeight: 650, marginBottom: 8 }}>Beklenmedik bir hata oluştu</h1>
          <p className="muted" style={{ margin: "0 auto 22px", maxWidth: "52ch", overflowWrap: "anywhere" }}>
            {this.state.error}
          </p>
          <div className="row" style={{ justifyContent: "center" }}>
            <button
              className="btn primary"
              onClick={() => {
                this.setState({ hasError: false, error: "" });
                window.location.hash = "";
                window.location.reload();
              }}
            >
              Ana sayfaya dön
            </button>
            <button
              className="btn secondary"
              onClick={() => {
                localStorage.removeItem("relay-session");
                window.location.hash = "";
                window.location.reload();
              }}
            >
              Oturumu sıfırla
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  // Path-tabanlı OAuth /authorize: istemciler tarayıcıyı gerçek path ile açar (hash router dışı)
  if (window.location.pathname === "/oauth/authorize") {
    return (
      <ErrorBoundary>
        <OauthAuthorizePage />
      </ErrorBoundary>
    );
  }

  const route = useHashRoute();
  const view = route[0] ?? "";

  return (
    <ErrorBoundary>
      {view === "portal" ? (
        <PortalPage slug={route[1]?.split("?")[0] ?? ""} />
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
  const [paletteOpen, setPaletteOpen] = useCommandPalette();

  useEffect(() => {
    document.title =
      view === "" ? "Relay — Feedback'ten uygulamaya" : `Relay · ${view.charAt(0).toUpperCase()}${view.slice(1)}`;
  }, [view]);

  useEffect(() => {
    api.meta().then(setMeta).catch(() => {});
  }, []);

  // Korunan sayfalar: yalnızca oturum açmış kullanıcılar erişebilir
  const protectedViews = ["projects", "board", "schedule", "settings"];
  const needsLogin = !!meta?.authRequired && protectedViews.includes(view) && !session;

  useEffect(() => {
    if (needsLogin) window.location.hash = `login?next=${encodeURIComponent(view)}`;
  }, [needsLogin, view]);

  if (needsLogin) {
    return (
      <div className="login-shell">
        <p className="muted">Yönlendiriliyor…</p>
      </div>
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
    case "login":
    case "register":
      content = (
        <LoginPage mode={view === "register" ? "signup" : "signin"} onAuthed={() => force((x) => x + 1)} />
      );
      break;
    case "connect":
      content = <ConnectPage code={route[1] ?? ""} />;
      break;
    default:
      content = (
        <div className="page">
          <div className="empty-state">
            <h1 style={{ fontSize: 40, fontWeight: 700, letterSpacing: "-0.03em", color: "var(--ink)" }}>404</h1>
            <p className="t">Sayfa bulunamadı</p>
            <a className="btn secondary sm" href="#/">Ana sayfa</a>
          </div>
        </div>
      );
  }

  return (
    <div className="app">
      <NavBar user={session?.user?.email} />
      <div className="route-fade" key={view}>
        {content}
      </div>
      <footer className="footer">
        Relay · ham feedback → AI planı → insan onayı → ajan uygulaması
      </footer>
      {paletteOpen && session && <CommandPalette onClose={() => setPaletteOpen(false)} />}
      <Toaster />
    </div>
  );
}
