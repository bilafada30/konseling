export const SHEET_HEADERS = [
  "No",
  "ID Konseling",
  "Tanggal Pengajuan",
  "Nama Karyawan",
  "Brand / Unit",
  "Posisi",
  "Kategori Konseling",
  "Jalur Konseling",
  "Prioritas",
  "PIC HC",
  "Jadwal Konseling",
  "Status Konseling",
  "Perlu Tindak Lanjut",
  "Target Evaluasi",
  "Status Tindak Lanjut",
  "Tanggal Selesai",
  "Link Dokumen",
  "Indikator Tenggat",
] as const;

export type SheetSnapshot = {
  kode: string;
  created_at: string;
  nama: string;
  brand: string;
  jabatan: string;
  topik: string[];
  tanggal: string | null;
  waktu: string;
};
export type SheetDelivery = {
  status: "pending" | "processing" | "sent" | "failed" | "unavailable";
  attempts: number;
  attempted_at: string | null;
  sent_at: string | null;
  last_error: string | null;
  lease_until: string | null;
};
export type SheetClaim =
  | {
      state: "claimed";
      event_id: string;
      lease_id: string;
      payload: SheetSnapshot;
    }
  | { state: "sent" | "processing" | "not_queued" };
export type SheetResult = {
  status: "sent" | "failed" | "processing" | "not_queued" | "unavailable";
  message: string;
};
export type SheetsRepository = {
  claim(id: string): Promise<SheetClaim>;
  finish(
    id: string,
    lease: string,
    success: boolean,
    error: string | null,
  ): Promise<boolean>;
};

type RpcClient = {
  rpc(
    name: string,
    args: Record<string, unknown>,
  ): {
    abortSignal(
      signal: AbortSignal,
    ): PromiseLike<{ data: unknown; error: unknown }>;
  };
};
export function sheetsRepository(client: RpcClient): SheetsRepository {
  return {
    async claim(id) {
      const { data, error } = await client
        .rpc("claim_sheet_delivery", { p_id: id })
        .abortSignal(AbortSignal.timeout(5000));
      if (error || !data) throw new Error("Queue unavailable");
      return data as SheetClaim;
    },
    async finish(id, lease, success, errorMessage) {
      const { data, error } = await client
        .rpc("finish_sheet_delivery", {
          p_id: id,
          p_lease: lease,
          p_success: success,
          p_error: errorMessage,
        })
        .abortSignal(AbortSignal.timeout(5000));
      if (error) throw new Error("Queue update failed");
      return data === true;
    },
  };
}

export function sheetValues(data: SheetSnapshot): string[] {
  const created = new Date(data.created_at);
  if (Number.isNaN(created.getTime())) throw new Error("Invalid creation date");
  const timestamp =
    created.toLocaleString("id-ID", {
      timeZone: "Asia/Makassar",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }) + " WITA";
  const requested = data.tanggal
    ? new Date(data.tanggal + "T00:00:00+08:00").toLocaleDateString("id-ID", {
        timeZone: "Asia/Makassar",
        day: "numeric",
        month: "long",
        year: "numeric",
      }) + `, ${data.waktu} (permintaan)`
    : "";
  return [
    data.kode,
    timestamp,
    data.nama,
    data.brand,
    data.jabatan,
    data.topik.join("; "),
    "",
    "",
    "",
    requested,
    "Baru",
    "",
    "",
    "",
    "",
    "",
    "",
  ];
}

export async function deliverToSheets(
  repository: SheetsRepository,
  id: string,
  config: { url?: string; secret?: string },
  send: typeof fetch = fetch,
): Promise<SheetResult> {
  if (!config.url || !config.secret)
    return {
      status: "unavailable",
      message: "Integrasi spreadsheet belum dikonfigurasi.",
    };
  try {
    const endpoint = new URL(config.url);
    if (
      endpoint.protocol !== "https:" ||
      endpoint.hostname !== "script.google.com" ||
      !/^\/macros\/s\/[^/]+\/exec$/.test(endpoint.pathname) ||
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash
    )
      return {
        status: "unavailable",
        message: "URL deployment Apps Script tidak valid.",
      };
  } catch {
    return {
      status: "unavailable",
      message: "URL deployment Apps Script tidak valid.",
    };
  }
  let claim: SheetClaim;
  try {
    claim = await repository.claim(id);
  } catch {
    return {
      status: "unavailable",
      message:
        "Antrean spreadsheet belum dapat diakses. Periksa migrasi dan konfigurasi server.",
    };
  }
  if (claim.state !== "claimed")
    return {
      status: claim.state,
      message:
        claim.state === "sent"
          ? "Pengajuan sudah terkirim ke spreadsheet."
          : claim.state === "processing"
            ? "Pengajuan sedang dikirim. Coba muat ulang setelah satu menit."
            : "Pengajuan ini tidak memiliki antrean pengiriman.",
    };
  let success = false;
  let message = "Pengiriman belum berhasil. Coba kirim ulang.";
  try {
    const response = await send(config.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: config.secret,
        eventId: claim.event_id,
        idKonseling: claim.payload.kode,
        values: sheetValues(claim.payload),
      }),
      signal: AbortSignal.timeout(10000),
      redirect: "follow",
    });
    const text = await response.text();
    let body: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        body = parsed as Record<string, unknown>;
    } catch {
      /* Google returns HTML for restricted or invalid deployments. */
    }
    if (
      response.status === 401 ||
      response.status === 403 ||
      response.url.startsWith("https://accounts.google.com/")
    ) {
      message =
        "Deployment Apps Script meminta login Google. Atur akses Web App menjadi Anyone dan Execute as Me, lalu deploy ulang.";
    } else if (response.status === 404) {
      message =
        "Deployment Apps Script tidak ditemukan. Periksa URL /exec pada environment lalu restart atau redeploy aplikasi.";
    } else if (!response.ok) {
      message = `Apps Script mengembalikan HTTP ${response.status}. Periksa deployment lalu coba kirim ulang.`;
    } else if (
      !body &&
      /(?:Script function not found|Fungsi skrip tidak ditemukan)\s*:\s*doPost/i.test(
        text,
      )
    ) {
      message =
        "Versi Web App pada URL APPS_SCRIPT_URL tidak menemukan doPost. Perbarui deployment ke versi terbaru dan pastikan URL berasal dari project Apps Script yang benar.";
    } else if (!body) {
      message =
        "Apps Script mengembalikan halaman atau balasan non-JSON. Periksa akses Anyone, URL /exec, dan versi deployment yang memuat doPost.";
    } else if (body.ok === true && body.idKonseling === claim.payload.kode) {
      success = true;
      message =
        body.duplicate === true
          ? "Pengajuan sudah ada di spreadsheet; tidak dibuat baris ganda."
          : "Pengajuan berhasil dikirim ke spreadsheet.";
    } else {
      const errors: Record<string, string> = {
        unauthorized: "Secret Apps Script tidak cocok.",
        header_mismatch:
          "Header spreadsheet tidak sesuai dengan 18 kolom yang ditentukan.",
        busy: "Spreadsheet sedang menerima pengiriman lain. Coba kirim ulang.",
        configuration:
          "Script Properties atau tab spreadsheet belum dikonfigurasi.",
        invalid_payload: "Data pengiriman spreadsheet tidak valid.",
      };
      const code = typeof body.error === "string" ? body.error : "";
      message =
        (Object.hasOwn(errors, code) ? errors[code] : undefined) ??
        "Apps Script belum menerima pengajuan. Periksa deployment lalu kirim ulang.";
    }
  } catch (error) {
    message =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
        ? "Pengiriman ke Apps Script melewati batas waktu 10 detik. Coba kirim ulang."
        : "Koneksi ke Apps Script tidak dapat dibuka. Periksa koneksi server lalu kirim ulang.";
  }
  try {
    if (
      !(await repository.finish(
        id,
        claim.lease_id,
        success,
        success ? null : message,
      ))
    )
      return {
        status: "processing",
        message:
          "Hasil pengiriman belum dapat dikonfirmasi. Muat ulang setelah satu menit.",
      };
  } catch {
    return {
      status: "processing",
      message:
        "Hasil pengiriman belum dapat disimpan. Coba kirim ulang setelah satu menit; ID yang sama tidak membuat baris ganda.",
    };
  }
  return { status: success ? "sent" : "failed", message };
}
