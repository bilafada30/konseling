"use client";
import { useEffect, useRef } from "react";
import { IconTrash, IconX } from "@tabler/icons-react";

export function DeleteConfirmation({
  kode,
  busy,
  error,
  close,
  confirm,
}: {
  kode: string;
  busy: boolean;
  error: string;
  close: () => void;
  confirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    element.showModal();
    cancel.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="delete-modal"
      aria-labelledby="delete-title"
      aria-describedby="delete-description"
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <h2 id="delete-title">Hapus pengajuan?</h2>
      <p id="delete-description">
        Hapus pengajuan {kode} beserta seluruh catatan sesinya? Tindakan ini
        permanen.
      </p>
      {error && (
        <p className="error-box" role="alert">
          {error}
        </p>
      )}
      <div className="action-row">
        <button
          ref={cancel}
          className="secondary"
          type="button"
          disabled={busy}
          onClick={close}
        >
          <IconX size={20} aria-hidden="true" />
          Batal
        </button>
        <button
          type="button"
          className="secondary danger"
          disabled={busy}
          onClick={confirm}
        >
          <IconTrash size={20} aria-hidden="true" />
          {busy ? "Menghapus…" : "Ya, hapus pengajuan"}
        </button>
      </div>
    </dialog>
  );
}
