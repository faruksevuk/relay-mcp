import { useEffect, useState } from "react";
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

export default function App() {
  const route = useHashRoute();
  const view = route[0] ?? "";

  // portal herkese acik bagimsiz sayfa: navbar/footer/auth yok
  if (view === "portal") {
    return (
      <div className="portal-shell">
        <PortalPage slug={route[1] ?? ""} />
      </div>
    );
  }

  return <AppShell view={view} route={route} />;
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
