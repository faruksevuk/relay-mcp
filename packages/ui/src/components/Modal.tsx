import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { IconX, IconCopy, IconCheck } from "./icons";

/** Native <dialog> tabanlı modal: odak tuzağı + Esc + ::backdrop bedava gelir. */
export function Modal({
  title,
  onClose,
  wide,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    // body scroll kilidi
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dlg.open) dlg.showModal();
    return () => {
      document.body.style.overflow = prev;
      if (dlg.open) dlg.close();
    };
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      className={`rly-dialog${wide ? " wide" : ""}`}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog-head">
        <h3>{title}</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Kapat">
          <IconX size={15} />
        </button>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>,
    document.body
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button className={`btn sm ${copied ? "" : "secondary"}`} onClick={copy}>
      {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
      {copied ? "Kopyalandı" : "Kopyala"}
    </button>
  );
}
