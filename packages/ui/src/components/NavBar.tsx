import { useState } from "react";
import { useHashRoute } from "../router";
import { useT, setLang, type Lang } from "../i18n";

export function NavBar({ user, onLogout }: { user?: string; onLogout: () => void }) {
  const route = useHashRoute();
  const [t, lang] = useT();
  const [theme, setTheme] = useState<"dark" | "light">(
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark")
  );

  const active = route[0] ?? "";

  // Giris yapilmamissa yalnizca Ana Sayfa ve Rehber gorunur; Projeler/Pano/Ayarlar login gerektirir
  const items: [string, string][] = user
    ? [
        ["", t("nav.home")],
        ["projects", t("nav.projects")],
        ["board", t("nav.board")],
        ["guide", t("nav.guide")],
        ["settings", t("nav.settings")],
      ]
    : [
        ["", t("nav.home")],
        ["guide", t("nav.guide")],
      ];

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("relay-theme", next);
    setTheme(next);
  };

  const switchLang = () => {
    const next: Lang = lang === "tr" ? "en" : "tr";
    setLang(next);
  };

  return (
    <div className="navwrap">
      <nav className="topnav">
        <a href="#/" className="brand">
          <span className="brand-dot" />
          <span className="brand-name">Relay</span>
        </a>

        <div className="nav-links">
          {items.map(([path, label]) => (
            <a
              key={path}
              href={`#/${path}`}
              className={`nav-link${(active === path || (path === "" && active === "")) ? " active" : ""}`}
            >
              {label}
            </a>
          ))}
        </div>

        <div className="nav-right">
          {!user && (
            <>
              <a className="nav-link" href="#/login">
                {t("nav.login")}
              </a>
              <a className="nav-link nav-cta" href="#/register">
                {t("nav.register")}
              </a>
            </>
          )}
          <button className="lang-toggle" onClick={switchLang} title="TR / EN">
            <span className={lang === "tr" ? "on" : ""}>TR</span>
            <span className={lang === "en" ? "on" : ""}>EN</span>
          </button>
          <button
            className="icon-btn"
            onClick={toggleTheme}
            title={theme === "light" ? "Dark" : "Light"}
            aria-label="theme"
          >
            {theme === "light" ? "☾" : "☀"}
          </button>
          {user && (
            <>
              <span className="chip" title={user}>
                {user.split("@")[0]}
              </span>
              <button
                className="icon-btn"
                title="Çıkış"
                onClick={() => {
                  localStorage.removeItem("relay-session");
                  onLogout();
                }}
              >
                ⏻
              </button>
            </>
          )}
        </div>
      </nav>
    </div>
  );
}

export function goBoard(projectId?: string): void {
  window.location.hash = projectId ? `board/${projectId}` : "board";
}
