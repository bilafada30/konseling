"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { IconPrinter, IconX } from "@tabler/icons-react";
import { createPortal } from "react-dom";
import { type Pengajuan } from "@konseling/domain";
import { documentModel } from "@/lib/document";

export function PrintPreview({
  data,
  close,
}: {
  data: Pengajuan;
  close: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const [printedAt] = useState(() => new Date());
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const bodyChildren = [...document.body.children].filter(
      (el) => el !== dialog.current && el instanceof HTMLElement,
    ) as HTMLElement[];
    const states = bodyChildren.map((el) => el.inert);
    bodyChildren.forEach((el) => (el.inert = true));
    dialog.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "Tab") {
        const buttons = [
          ...dialog.current!.querySelectorAll<HTMLButtonElement>("button"),
        ];
        const first = buttons[0],
          last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = overflow;
      bodyChildren.forEach((el, i) => (el.inert = states[i]));
      previous?.focus();
    };
  }, [close]);
  return createPortal(
    <div
      ref={dialog}
      className="print-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau cetak"
    >
      <div className="print-toolbar">
        <button className="secondary" onClick={() => window.print()}>
          <IconPrinter size={20} aria-hidden="true" />
          Cetak
        </button>
        <button className="secondary" onClick={close}>
          <IconX size={20} aria-hidden="true" />
          Tutup
        </button>
      </div>
      <div className="print-scroll">
        <article className="print-document">
          <div className="print-header">
            <div>
              <h1>Formulir Konseling Kerja</h1>
              <p className="print-date">
                {printedAt.toLocaleDateString("id-ID", {
                  timeZone: "Asia/Makassar",
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
            </div>
            <Image
              className="print-logo"
              src="/foodinesia.png"
              alt="Logo Foodinesia"
              width={40}
              height={40}
              priority
            />
          </div>
          {documentModel(data).map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              <table aria-label={section.title}>
                <tbody>
                  {section.rows.map(([label, value], i) => (
                    <tr key={i}>
                      <th scope="row">{label}</th>
                      <td>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
          <footer className="print-footer">
            Dokumen ini berisi informasi rahasia. Akses dibatasi sesuai
            ketentuan penanganan konseling kerja.
          </footer>
        </article>
      </div>
    </div>,
    document.body,
  );
}
