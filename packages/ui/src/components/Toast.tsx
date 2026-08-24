import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { IconCheckCircle, IconAlert, IconInfo } from "./icons";

type ToastKind = "ok" | "err" | "info";
interface ToastItem { id: number; text: string; kind: ToastKind }

const EVT = "relay-toast";
let nextId = 1;

export function toast(text: string, kind: ToastKind = "info") {
  window.dispatchEvent(new CustomEvent(EVT, { detail: { id: nextId++, text, kind } }));
}

const ICONS: Record<ToastKind, React.ReactNode> = {
  ok: <IconCheckCircle size={17} />,
  err: <IconAlert size={17} />,
  info: <IconInfo size={17} />,
};

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const item = (e as CustomEvent<ToastItem>).detail;
      setItems((prev) => [...prev.slice(-3), item]);
      setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== item.id)), 4200);
    };
    window.addEventListener(EVT, onToast);
    return () => window.removeEventListener(EVT, onToast);
  }, []);

  return createPortal(
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          {ICONS[t.kind]}
          <span>{t.text}</span>
        </div>
      ))}
    </div>,
    document.body
  );
}
