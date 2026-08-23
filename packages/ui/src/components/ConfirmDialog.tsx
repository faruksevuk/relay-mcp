import { useState } from "react";
import type { FormEvent } from "react";
import { Modal } from "./Modal";

export function ConfirmDialog({
  title,
  description,
  confirmWord = "delete",
  confirmLabel = "Kalıcı Olarak Sil",
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmWord?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState("");
  const valid = value.trim().toLowerCase() === confirmWord;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onConfirm();
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <p className="confirm-desc">{description}</p>
        <label className="field">
          Onaylamak için <code>{confirmWord}</code> yaz
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={confirmWord}
            autoFocus
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="btn danger solid-danger" disabled={!valid}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
