import { useState } from "react";
import type { FormEvent } from "react";
import { useT } from "../i18n";
import { Modal } from "./Modal";

export function RejectDialog({
  planTitle,
  onClose,
  onReject,
}: {
  planTitle: string;
  onClose: () => void;
  onReject: (reason: string) => void;
}) {
  const [t] = useT();
  const [reason, setReason] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    onReject(reason.trim());
  };

  return (
    <Modal title={`${t("reject.title")} — ${planTitle}`} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <p className="col-hint">
          {t("reject.reasonPh")}
        </p>
        <label className="field">
          {t("reject.reason")}
          <textarea
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="örn: Çözüm mobilde çalışmaz, farklı yaklaş; yalnızca CSS'i düzelt, bileşeni değiştirme…"
            autoFocus
          />
        </label>
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="btn danger">
            {t("reject.submit")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
