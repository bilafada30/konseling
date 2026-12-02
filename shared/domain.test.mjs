import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validatePengajuan,
  validateSesi,
  statusSesi,
  TINDAK_LANJUT,
  TOPIK,
  tomorrow,
  validDate,
} from "./domain.ts";
const now = new Date("2026-12-01T10:00:00Z");
const input = {
  nama: "Pengujian Lokal",
  wa: "081234567890",
  brand: "Selkop",
  jabatan: "Crew Outlet",
  topik: [TOPIK[0]],
  ringkasan: "Pengujian formulir lokal",
  harapan: "Langkah yang jelas",
  tanggal: "2026-12-02",
  waktu: "Pagi",
  setuju: true,
  request_id: "00000000-0000-4000-8000-000000000001",
};
test("employee validation rejects absent consent, invalid phone, dates and topics", () => {
  assert.deepEqual(validatePengajuan(input, true, now), {});
  for (const [key, value] of [
    ["setuju", false],
    ["wa", "123"],
    ["tanggal", "2026-12-01"],
    ["tanggal", "2026-02-30"],
    ["topik", []],
    ["topik", ["unknown"]],
    ["topik", [TOPIK[0], TOPIK[0]]],
    ["ringkasan", "a"],
    ["harapan", "a"],
    ["nama", "a"],
  ])
    assert.ok(
      validatePengajuan({ ...input, [key]: value }, true, now)[key],
      key,
    );
  assert.ok(validatePengajuan({ ...input, request_id: "bad" }, true, now).form);
  assert.ok(
    validatePengajuan({ ...input, ringkasan: "x".repeat(1001) }, true, now)
      .ringkasan,
  );
});
test("editor accepts optional employee fields without fabricating consent", () => {
  assert.deepEqual(
    validatePengajuan(
      {
        ...input,
        wa: "",
        tanggal: "",
        ringkasan: "",
        harapan: "",
        setuju: undefined,
      },
      false,
      now,
    ),
    {},
  );
});
test("calendar date uses the Indonesian date across UTC midnight boundaries", () => {
  assert.equal(tomorrow(new Date("2026-12-01T18:00:00Z")), "2026-12-03");
  assert.equal(validDate("2026-02-30"), false);
  assert.equal(validDate("2028-02-29"), true);
});
test("session requires one follow-up, meaningful notes and valid next date", () => {
  const s = {
    request_id: input.request_id,
    tgl: "2026-12-02",
    konselor: "Tim TA",
    jenis: "Pertama",
    jenisDesk: "",
    catatan: [{ k: "Permasalahan utama", teks: "Catatan pengujian lokal" }],
    tl: [TINDAK_LANJUT[0]],
    rujukDetail: "",
    next: "",
  };
  assert.deepEqual(validateSesi(s), {});
  assert.ok(validateSesi({ ...s, jenis: "Lanjutan" }).jenisDesk);
  assert.ok(validateSesi({ ...s, catatan: [] }).catatan);
  assert.ok(
    validateSesi({ ...s, catatan: [{ k: "Unknown", teks: "Valid text" }] })
      .catatan,
  );
  assert.ok(validateSesi({ ...s, tl: [TINDAK_LANJUT[3]] }).rujukDetail);
  assert.deepEqual(
    validateSesi({
      ...s,
      tl: [TINDAK_LANJUT[3]],
      rujukDetail: "Koordinasi penanganan lebih lanjut",
    }),
    {},
  );
  assert.ok(
    validateSesi({ ...s, tl: [TINDAK_LANJUT[3]], rujukDetail: "x".repeat(501) })
      .rujukDetail,
  );
  assert.ok(
    validateSesi({ ...s, tl: [TINDAK_LANJUT[0], TINDAK_LANJUT[3]] }).tl,
  );
  assert.ok(validateSesi({ ...s, next: "2026-02-30" }).next);
  assert.equal(statusSesi([TINDAK_LANJUT[0]]), "Selesai");
  assert.equal(statusSesi([TINDAK_LANJUT[1]]), "Berjalan");
  assert.equal(statusSesi([TINDAK_LANJUT[1], TINDAK_LANJUT[3]]), "Dirujuk");
});
