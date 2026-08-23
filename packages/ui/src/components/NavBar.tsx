import { useEffect, useState } from "react";
import { api } from "../api";
import { useHashRoute } from "../router";
import { useT, setLang, type Lang } from "../i18n";

export function NavBar({ user, onLogout }: { user?: string; onLogout: () => void }) {
  const route = useHashRoute();
  const [ok, setOk] = useState<boolean | null>(null);
  const [t, lang, setLangState] = useT();
  const [theme, setTheme] = useState<"dark" | "light">(
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark")
  );

  useEffect(() => {
    let alive = true;
    const check = () =>
      api
        .health()
        .then(() => alive && setOk(true))
        .catch(() => alive && setOk(false));
    check();
    const iv = setInterval(check, 8000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, []);

  const active = route[0] ?? "";
  const items: [string, string][] = [
    ["", t("nav.home")],
    ["projects", t("nav.projects")],
    ["guide", t("nav.guide")],
    ["board", t("nav.board")],
    ["settings", t("nav.settings")],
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
          <span className={`health ${ok === null ? "wait" : ok ? "up" : "down"}`}>
            <i />
            {ok === null ? "…" : ok ? t("nav.up") : t("nav.down")}
          </span>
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
