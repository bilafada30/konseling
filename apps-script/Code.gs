const HEADERS = [
  "No", "ID Konseling", "Tanggal Pengajuan", "Nama Karyawan", "Brand / Unit", "Posisi",
  "Kategori Konseling", "Jalur Konseling", "Prioritas", "PIC HC", "Jadwal Konseling",
  "Status Konseling", "Perlu Tindak Lanjut", "Target Evaluasi", "Status Tindak Lanjut",
  "Tanggal Selesai", "Link Dokumen", "Indikator Tenggat"
];

function jsonResponse(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({ ok: true, service: "konseling-sheet", version: "2026-12-02.2", acceptsPost: typeof doPost === "function" });
}

function sameSecret(actual, expected) {
  if (typeof actual !== "string" || typeof expected !== "string" || !expected || actual.length > 512) return false;
  let difference = actual.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) difference |= (actual.charCodeAt(i) || 0) ^ expected.charCodeAt(i);
  return difference === 0;
}

function literalText(value) {
  return /^[\s]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? "'" + value : value;
}

function normalizedHeader(value) {
  return String(value == null ? "" : value).replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ").trim();
}

function headerDifferences(sheet) {
  const existing = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  return HEADERS.reduce((differences, value, i) => {
    if (normalizedHeader(existing[i]) !== value) differences.push({ cell: String.fromCharCode(65 + i) + "1", expected: value, actual: String(existing[i] == null ? "" : existing[i]).slice(0, 100) });
    return differences;
  }, []);
}

function matchingHeaders(sheet) {
  return headerDifferences(sheet).length === 0;
}

function doPost(e) {
  const properties = PropertiesService.getScriptProperties();
  const secret = properties.getProperty("APPS_SCRIPT_SECRET");
  const spreadsheetId = properties.getProperty("SPREADSHEET_ID");
  const sheetName = properties.getProperty("SHEET_NAME");
  if (!secret || !spreadsheetId || !sheetName) return jsonResponse({ ok: false, error: "configuration" });
  let payload;
  try { payload = JSON.parse(e.postData.contents); }
  catch (_) { return jsonResponse({ ok: false, error: "invalid_payload" }); }
  if (!payload || !sameSecret(payload.secret, secret)) return jsonResponse({ ok: false, error: "unauthorized" });
  if (payload.action === "inspect") {
    if (typeof payload.idKonseling !== "string" || !/^HC-\d{1,75}$/.test(payload.idKonseling)) return jsonResponse({ ok: false, error: "invalid_payload" });
    try {
      const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName(sheetName);
      if (!sheet) return jsonResponse({ ok: false, error: "configuration" });
      const lastRow = sheet.getLastRow();
      const ids = lastRow > 1 ? sheet.getRange(2, 2, lastRow - 1, 1).getValues() : [];
      const index = ids.findIndex(row => String(row[0]).trim() === payload.idKonseling);
      const row = index < 0 ? null : index + 2;
      return jsonResponse({ ok: true, version: "2026-12-02.2", idKonseling: payload.idKonseling, found: row !== null, row: row, sheetName: sheetName, headersMatch: matchingHeaders(sheet), url: "https://docs.google.com/spreadsheets/d/" + encodeURIComponent(spreadsheetId) + "/edit#gid=" + sheet.getSheetId() + (row ? "&range=A" + row + ":R" + row : "") });
    } catch (_) { return jsonResponse({ ok: false, error: "read_failed" }); }
  }
  if (typeof payload.eventId !== "string" || !/^[0-9a-f-]{36}$/i.test(payload.eventId)
    || typeof payload.idKonseling !== "string" || !/^HC-\d{1,75}$/.test(payload.idKonseling)
    || !Array.isArray(payload.values) || payload.values.length !== HEADERS.length - 1
    || !payload.values.every(value => typeof value === "string" && value.length <= 1000)
    || payload.values[0] !== payload.idKonseling || payload.values[10] !== "Baru")
    return jsonResponse({ ok: false, error: "invalid_payload" });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return jsonResponse({ ok: false, error: "busy" });
  try {
    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName(sheetName);
    if (!sheet) return jsonResponse({ ok: false, error: "configuration" });
    if (!matchingHeaders(sheet)) return jsonResponse({ ok: false, error: "header_mismatch" });
    const lastRow = sheet.getLastRow();
    const identities = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, 4).getValues() : [];
    if (identities.some(row => String(row[1]).trim() === payload.idKonseling))
      return jsonResponse({ ok: true, idKonseling: payload.idKonseling, duplicate: true });
    const sequence = identities.reduce((highest, row) => {
      if (!row.slice(1, 4).some(value => String(value == null ? "" : value).trim() !== "")) return highest;
      const number = Number(row[0]);
      return Number.isSafeInteger(number) && number >= 0 ? Math.max(highest, number) : highest;
    }, 0) + 1;
    const emptyIndex = identities.findIndex(row => row.slice(1, 4).every(value => String(value == null ? "" : value).trim() === ""));
    const rowIndex = emptyIndex < 0 ? lastRow + 1 : emptyIndex + 2;
    if (rowIndex > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), rowIndex - sheet.getMaxRows());
    const values = [sequence].concat(payload.values);
    // Empty payload cells belong to HC; retain their dropdown defaults and formulas.
    for (let start = 0; start < values.length;) {
      if (values[start] === "") { start++; continue; }
      let end = start + 1;
      while (end < values.length && values[end] !== "") end++;
      sheet.getRange(rowIndex, start + 1, 1, end - start).setNumberFormat("@").setValues([values.slice(start, end).map(literalText)]);
      start = end;
    }
    sheet.getRange(rowIndex, 1).setNumberFormat("0");
    SpreadsheetApp.flush();
    if (String(sheet.getRange(rowIndex, 2).getValues()[0][0]).trim() !== payload.idKonseling) return jsonResponse({ ok: false, error: "write_failed" });
    return jsonResponse({ ok: true, idKonseling: payload.idKonseling, duplicate: false });
  } catch (_) { return jsonResponse({ ok: false, error: "write_failed" }); }
  finally { lock.releaseLock(); }
}

// Run once from the editor before publishing; existing non-empty headers are never replaced.
function setupSheet() {
  const properties = PropertiesService.getScriptProperties();
  const id = properties.getProperty("SPREADSHEET_ID"), name = properties.getProperty("SHEET_NAME");
  if (!id || !name || !properties.getProperty("APPS_SCRIPT_SECRET")) throw new Error("Isi SPREADSHEET_ID, SHEET_NAME, dan APPS_SCRIPT_SECRET pada Script Properties.");
  const spreadsheet = SpreadsheetApp.openById(id);
  const sheet = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
  const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
  const headerValues = headerRange.getValues()[0];
  if (headerValues.every(value => normalizedHeader(value) === "")) headerRange.setValues([HEADERS]);
  const differences = headerDifferences(sheet);
  if (differences.length) throw new Error("Header tidak sesuai pada tab " + JSON.stringify(name) + ". Header harus di A1:R1. " + differences.map(item => item.cell + ": seharusnya " + JSON.stringify(item.expected) + ", terbaca " + JSON.stringify(item.actual)).join("; ") + ". Data lama tidak diubah.");
  sheet.setFrozenRows(1);
}
