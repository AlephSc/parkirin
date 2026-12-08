"use client";

import { useEffect, useRef } from "react";
import { Check, LoaderCircle, Trash2 } from "lucide-react";

/** Dialog konfirmasi berbasis alertdialog, bukan window.confirm. */
export default function ModalKonfirmasiHapus({
  open,
  title = "Hapus data ini?",
  description,
  target,
  tone = "danger",
  confirmLabel = "Ya, hapus",
  busyLabel = "Menghapus…",
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title?: string;
  description?: string;
  target?: string;
  tone?: "danger" | "primary";
  confirmLabel?: string;
  busyLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    if (tone === "danger") {
      cancelRef.current?.focus();
    } else {
      confirmRef.current?.focus();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onCancel();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel, tone]);

  if (!open) return null;

  const isDanger = tone === "danger";

  return (
    <div className="overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) onCancel();
    }}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc">
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-desc">
          {description ?? "Tindakan ini permanen dan tidak dapat dibatalkan."}
          {target ? (
            <>
              {" "}Data: <span className="target">{target}</span>.
            </>
          ) : null}
        </p>
        <div className="dialog-actions">
          <button ref={cancelRef} type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
            Batal
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={isDanger ? "btn btn-danger" : "btn btn-primary"}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? (
              <LoaderCircle size={16} className="spin" aria-hidden="true" />
            ) : isDanger ? (
              <Trash2 size={16} aria-hidden="true" />
            ) : (
              <Check size={16} aria-hidden="true" />
            )}
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
