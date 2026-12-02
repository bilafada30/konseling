import "server-only";

export async function inspectSheet(kode: string) {
  const url = process.env.APPS_SCRIPT_URL;
  const secret = process.env.APPS_SCRIPT_SECRET;
  if (!url || !secret)
    throw new Error("Integrasi spreadsheet belum dikonfigurasi.");
  const target = new URL(url);
  if (
    target.protocol !== "https:" ||
    target.hostname !== "script.google.com" ||
    !/^\/macros\/s\/[^/]+\/exec$/.test(target.pathname) ||
    target.search ||
    target.hash ||
    target.username ||
    target.password
  )
    throw new Error("URL deployment Apps Script tidak valid.");
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "inspect", idKonseling: kode, secret }),
    signal: AbortSignal.timeout(15000),
    redirect: "follow",
  });
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error(
      "Pemeriksaan menerima balasan non-JSON. Periksa akses Web App dan URL /exec.",
    );
  }
  if (body?.error === "invalid_payload")
    throw new Error(
      "Web App belum mendukung pemeriksaan baris. Salin Code.gs terbaru dan deploy versi 2026-12-02.2.",
    );
  if (body?.error === "unauthorized")
    throw new Error("Secret Apps Script tidak cocok.");
  if (body?.error === "configuration")
    throw new Error(
      "Spreadsheet atau tab tujuan belum dikonfigurasi dengan benar.",
    );
  if (
    !response.ok ||
    body?.ok !== true ||
    body.idKonseling !== kode ||
    typeof body.found !== "boolean" ||
    typeof body.sheetName !== "string" ||
    typeof body.headersMatch !== "boolean"
  )
    throw new Error(
      "Baris belum dapat diperiksa. Pastikan deployment Apps Script terbaru dan akun pemilik memiliki akses spreadsheet.",
    );
  if (body.found && (!Number.isSafeInteger(body.row) || body.row < 2))
    throw new Error("Nomor baris dari Apps Script tidak valid.");
  let link;
  try {
    link = new URL(body.url);
  } catch {
    throw new Error("Alamat spreadsheet dari Apps Script tidak valid.");
  }
  if (
    link.origin !== "https://docs.google.com" ||
    !link.pathname.startsWith("/spreadsheets/d/") ||
    link.username ||
    link.password
  )
    throw new Error("Alamat spreadsheet dari Apps Script tidak valid.");
  return {
    found: body.found,
    row: body.found ? (body.row as number) : null,
    sheetName: body.sheetName as string,
    headersMatch: body.headersMatch,
    url: link.href,
  };
}
