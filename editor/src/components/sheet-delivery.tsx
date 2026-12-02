"use client";
import { useEffect, useState } from "react";
import { IconRefresh, IconSearch, IconExternalLink } from "@tabler/icons-react";
import type { SheetDelivery } from "@konseling/domain/sheets";

export function SheetDeliveryPanel({
  delivery,
  busy,
  retry,
  diagnostics = false,
  id,
}: {
  delivery?: SheetDelivery | null;
  busy: boolean;
  retry: () => void;
  diagnostics?: boolean;
  id: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
  const [inspection, setInspection] = useState<{
    found: boolean;
    row: number | null;
    sheetName: string;
    headersMatch: boolean;
    url: string;
  } | null>(null);
  async function inspect() {
    if (checking) return;
    setChecking(true);
    setCheckError("");
    setInspection(null);
    try {
      const response = await fetch("/api/spreadsheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "inspect" }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error || "Pemeriksaan spreadsheet gagal.");
      setInspection(body);
    } catch (error) {
      setCheckError(
        error instanceof Error
          ? error.message
          : "Pemeriksaan spreadsheet gagal.",
      );
    } finally {
      setChecking(false);
    }
  }
  useEffect(() => {
    if (!delivery?.lease_until) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.max(0, new Date(delivery.lease_until).getTime() - Date.now() + 50),
    );
    return () => clearTimeout(timer);
  }, [delivery?.lease_until]);
  if (delivery?.status === "sent" && !diagnostics) return null;
  const active =
    delivery?.status === "processing" &&
    !!delivery.lease_until &&
    new Date(delivery.lease_until).getTime() > now;
  const label = !delivery
    ? "Tidak ada antrean pengiriman."
    : delivery.status === "sent"
      ? "Aplikasi mencatat pengajuan ini sudah terkirim."
      : delivery.status === "unavailable"
        ? "Status pengiriman belum dapat dimuat. Coba muat ulang atau periksa konfigurasi integrasi."
        : active
          ? "Sedang dikirim. Muat ulang setelah satu menit."
          : delivery.status === "failed"
            ? "Pengiriman gagal. Data pengajuan tetap tersimpan."
            : "Belum terkirim.";
  return (
    <section className="sheet-delivery" aria-label="Pengiriman spreadsheet">
      <h3>Spreadsheet</h3>
      <p>{label}</p>
      {diagnostics && (
        <dl className="sheet-diagnostics">
          <div>
            <dt>Status pengiriman</dt>
            <dd>{delivery?.status ?? "Tidak ada antrean"}</dd>
          </div>
          <div>
            <dt>Jumlah percobaan</dt>
            <dd>{delivery?.attempts ?? 0}</dd>
          </div>
          {delivery?.sent_at && (
            <div>
              <dt>Tercatat terkirim</dt>
              <dd>
                {new Date(delivery.sent_at).toLocaleString("id-ID", {
                  timeZone: "Asia/Makassar",
                })}{" "}
                WITA
              </dd>
            </div>
          )}
        </dl>
      )}
      {diagnostics && delivery?.status === "sent" && (
        <p className="hint">
          Tombol kirim ulang disembunyikan karena Apps Script sebelumnya
          membalas berhasil atau ID konseling sudah ditemukan di sheet. Periksa
          tab tujuan yang diatur melalui SPREADSHEET_ID dan SHEET_NAME pada
          Script Properties.
        </p>
      )}
      {diagnostics && (
        <div className="sheet-inspection">
          <button
            className="secondary"
            type="button"
            disabled={busy || checking}
            onClick={() => void inspect()}
          >
            <IconSearch size={20} aria-hidden="true" />
            {checking ? "Memeriksa…" : "Periksa baris di spreadsheet"}
          </button>
          {checkError && <p role="alert">{checkError}</p>}
          {inspection && (
            <div role="status">
              <p>
                {inspection.found
                  ? `ID konseling ditemukan pada tab “${inspection.sheetName}”, baris ${inspection.row}.`
                  : `ID konseling tidak ditemukan pada tab “${inspection.sheetName}” di spreadsheet tujuan saat ini. Catatan sent sebelumnya belum membuktikan baris masih ada di tujuan ini.`}
              </p>
              {!inspection.headersMatch && (
                <p>
                  Header pada tab tujuan belum sesuai. Jalankan setupSheet pada
                  project Apps Script yang sama.
                </p>
              )}
              <a
                className="secondary"
                href={inspection.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <IconExternalLink size={20} aria-hidden="true" />
                Buka spreadsheet tujuan
              </a>
            </div>
          )}
        </div>
      )}
      {!delivery && (
        <p className="hint">
          Hanya pengajuan baru sejak integrasi diaktifkan yang dikirim ke
          spreadsheet.
        </p>
      )}
      {delivery?.last_error && <p className="hint">{delivery.last_error}</p>}
      {delivery &&
        delivery.status !== "unavailable" &&
        delivery.status !== "sent" && (
          <button
            type="button"
            className="secondary"
            disabled={busy || active}
            onClick={retry}
          >
            <IconRefresh size={20} aria-hidden="true" />
            Kirim ulang spreadsheet
          </button>
        )}
    </section>
  );
}
