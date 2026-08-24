import { useState } from "react";
import { useHashRoute, navigate } from "../router";
import { useT, setLang, type Lang } from "../i18n";
import { RelayLogo } from "./BrandMarks";
import { IconUser, IconSun, IconMoon, IconSearch } from "./icons";

const NAV_ITEMS: [string, string][] = [
  ["", "nav.home"],
  ["guide", "nav.guide"],
  ["projects", "nav.projects"],
  ["board", "nav.board"],
  ["schedule", "nav.schedule"],
  ["settings", "nav.settings"],
];

export function openPalette() {
  window.dispatchEvent(new CustomEvent("relay-cmdk"));
}

export function NavBar({ user }: { user?: string; onLogout?: () => void }) {
  const route = useHashRoute();
  const [t, lang] = useT();
  const [theme, setTheme] = useState<"dark" | "light">(
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark")
  );

  const active = route[0] ?? "";
  const items = user ? NAV_ITEMS : NAV_ITEMS.filter(([p]) => p === "" || p === "guide");

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("relay-theme", next);
    setTheme(next);
  };

  const switchLang = () => setLang((lang === "tr" ? "en" : "tr") as Lang);

  return (
    <div className="navwrap">
      <nav className="topnav">
        <a href="#/" className="brand" aria-label="Relay ana sayfa">
          <RelayLogo size={27} />
          <span className="brand-word">Relay</span>
        </a>

        <div className="nav-links" role="navigation">
          {items.map(([path, key]) => (
            <a
              key={path}
              href={`#/${path}`}
              className={`nav-link${active === path ? " active" : ""}`}
            >
              {t(key)}
            </a>
          ))}
        </div>

        <div className="nav-right">
          {user && (
            <>
              <button className="kbd-hint" onClick={openPalette} aria-label="Ara (Ctrl+K)">
                <IconSearch size={13} />
                Ara
                <kbd className="kbd">⌘K</kbd>
              </button>
              <span className="vr" />
            </>
          )}
          {!user ? (
            <>
              <a className="btn ghost sm" href="#/login">{t("nav.login")}</a>
              <span className="vr" />
              <a className="btn primary sm" href="#/register">{t("nav.register")}</a>
            </>
          ) : (
            <>
              <a href="#/settings" className="nav-user" title={`${user} — Ayarlar`}>
                <IconUser size={14} />
                {user.split("@")[0]}
              </a>
            </>
          )}
          <div className="seg-lang" role="group" aria-label="Dil / Language">
            <button type="button" className={lang === "tr" ? "on" : ""} onClick={switchLang}>TR</button>
            <button type="button" className={lang === "en" ? "on" : ""} onClick={switchLang}>EN</button>
          </div>
          <button
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === "light" ? "Koyu temaya geç" : "Açık temaya geç"}
          >
            {theme === "light" ? <IconMoon size={15} /> : <IconSun size={15} />}
          </button>
        </div>
      </nav>
    </div>
  );
}

export function goBoard(projectId?: string): void {
  navigate(projectId ? `board/${projectId}` : "board");
}

