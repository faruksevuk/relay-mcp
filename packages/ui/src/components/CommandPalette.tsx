import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Plan, Project, Task } from "@relay/shared";
import { api } from "../api";
import { navigate } from "../router";
import {
  IconHome, IconInbox, IconFolder, IconGear, IconBook, IconClock,
  IconSun, IconMoon, IconSearch, IconBolt, IconCheckCircle,
} from "./icons";

interface Cmd {
  id: string;
  group: string;
  label: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [data, setData] = useState<{ projects: Project[]; tasks: Task[]; plans: Plan[] } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([api.projects(), api.tasks(), api.plans()])
      .then(([projects, tasks, plans]) => setData({ projects, tasks, plans }))
      .catch(() => setData({ projects: [], tasks: [], plans: [] }));
  }, []);

  const cmds = useMemo<Cmd[]>(() => {
    const go = (hash: string) => () => {
      window.location.hash = hash;
      onClose();
    };
    const themeCmd: Cmd = {
      id: "theme",
      group: "Eylemler",
      label: "Temayı değiştir",
      icon: document.documentElement.dataset.theme === "light" ? <IconMoon size={15} /> : <IconSun size={15} />,
      run: () => {
        const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
        document.documentElement.dataset.theme = next;
        localStorage.setItem("relay-theme", next);
        onClose();
      },
    };
    const base: Cmd[] = [
      { id: "home", group: "Sayfalar", label: "Ana Sayfa", icon: <IconHome size={15} />, run: go("") },
      { id: "board", group: "Sayfalar", label: "Pano", icon: <IconInbox size={15} />, run: go("board") },
      { id: "projects", group: "Sayfalar", label: "Projeler", icon: <IconFolder size={15} />, run: go("projects") },
      { id: "guide", group: "Sayfalar", label: "Rehber", icon: <IconBook size={15} />, run: go("guide") },
      { id: "schedule", group: "Sayfalar", label: "Zamanlama", icon: <IconClock size={15} />, run: go("schedule") },
      { id: "settings", group: "Sayfalar", label: "Ayarlar", icon: <IconGear size={15} />, run: go("settings") },
      themeCmd,
    ];
    if (!data) return base;
    for (const p of data.projects) {
      base.push({
        id: `p-${p.id}`,
        group: "Projeler",
        label: p.name,
        icon: <IconFolder size={15} />,
        run: go(`board/${p.id}`),
      });
    }
    for (const t of data.tasks.filter((x) => x.status === "new" || x.status === "planned").slice(0, 12)) {
      base.push({
        id: `t-${t.id}`,
        group: "Açık görevler",
        label: t.title,
        icon: <IconInbox size={15} />,
        run: go("board"),
      });
    }
    for (const p of data.plans.filter((x) => x.status === "draft" || x.status === "rejected").slice(0, 8)) {
      base.push({
        id: `d-${p.id}`,
        group: "İnceleme bekleyen planlar",
        label: p.title,
        icon: <IconCheckCircle size={15} />,
        run: go("board"),
      });
    }
    return base;
  }, [data, onClose]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase("tr");
    if (!needle) return cmds;
    return cmds.filter((c) => c.label.toLocaleLowerCase("tr").includes(needle));
  }, [cmds, q]);

  useEffect(() => setSel(0), [q]);

  useEffect(() => {
    const el = listRef.current?.querySelector(".cmdk-item.sel");
    el?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  const run = (c: Cmd) => {
    c.run();
    if (!["theme"].includes(c.id)) onClose();
  };

  const groups = useMemo(() => {
    const map = new Map<string, Cmd[]>();
    for (const c of filtered) {
      if (!map.has(c.group)) map.set(c.group, []);
      map.get(c.group)!.push(c);
    }
    return [...map.entries()];
  }, [filtered]);

  const flat = groups.flatMap(([, items]) => items);

  return createPortal(
    <div
      className="cmdk-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Hızlı erişim">
        <input
          className="cmdk-input"
          autoFocus
          placeholder="Ara: sayfa, proje, görev…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowDown") {
              e.preventDefault();
              setSel((s) => Math.min(s + 1, flat.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSel((s) => Math.max(s - 1, 0));
            } else if (e.key === "Enter" && flat[sel]) {
              run(flat[sel]);
            }
          }}
        />
        <div className="cmdk-list" ref={listRef}>
          {flat.length === 0 && (
            <div className="cmdk-empty">
              <IconBolt size={18} style={{ marginBottom: 6, display: "block", marginInline: "auto", opacity: 0.5 }} />
              Sonuç yok
            </div>
          )}
          {groups.map(([group, items]) => (
            <div key={group}>
              <div className="cmdk-group">{group}</div>
              {items.map((c) => {
                const idx = flat.indexOf(c);
                return (
                  <button
                    key={c.id}
                    className={`cmdk-item${idx === sel ? " sel" : ""}`}
                    onMouseEnter={() => setSel(idx)}
                    onClick={() => run(c)}
                  >
                    {c.icon}
                    <span>{c.label}</span>
                    {idx === sel && <kbd className="hint-k">↵</kbd>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="cmdk-foot">
          <span>↑↓ gez</span>
          <span>↵ aç</span>
          <span>esc kapat</span>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** ⌘K / Ctrl+K dinleyicisi — App seviyesinde bir kez bağlanır. */
export function useCommandPalette() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onEvt = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("relay-cmdk", onEvt);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("relay-cmdk", onEvt);
    };
  }, []);
  // navigate dışarıdan geliyor; palette içinde hash değişimi zaten kapatır
  void navigate;
  return [open, setOpen] as const;
}
