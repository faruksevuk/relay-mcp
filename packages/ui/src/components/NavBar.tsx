import { useState } from "react";
import { useHashRoute } from "../router";
import { useT, setLang, type Lang } from "../i18n";

export function NavBar({ user }: { user?: string; onLogout?: () => void }) {
  const route = useHashRoute();
  const [t, lang] = useT();
  const [theme, setTheme] = useState<"dark" | "light">(
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark")
  );

  const active = route[0] ?? "";

  // Navbar sirasi: Ana Sayfa, Rehber, Projeler, Pano, Zamanlama, Ayarlar
  const items: [string, string][] = user
    ? [
        ["", "Ana Sayfa"],
        ["guide", "Rehber"],
        ["projects", "Projeler"],
        ["board", "Pano"],
        ["schedule", "Zamanlama"],
        ["settings", "Ayarlar"],
      ]
    : [
        ["", "Ana Sayfa"],
        ["guide", "Rehber"],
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
          {!user ? (
            <>
              <a className="nav-link" href="#/login">
                Giriş Yap
              </a>
              <a className="nav-link nav-cta" href="#/register">
                Kayıt Ol
              </a>
            </>
          ) : (
            <a
              href="#/settings"
              className="chip"
              title={`Hesap: ${user} (Ayarlar)`}
              style={{ textDecoration: "none", cursor: "pointer" }}
            >
              👤 {user.split("@")[0]}
            </a>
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
        </div>
      </nav>
    </div>
  );
}

export function goBoard(projectId?: string): void {
  window.location.hash = projectId ? `board/${projectId}` : "board";
}
