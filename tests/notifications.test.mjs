import { test } from "node:test";
import assert from "node:assert/strict";
import {
  findNewSubmissions,
  formatSubmissionNotification,
} from "../editor/src/lib/notifications.ts";

const baseCase = {
  wa: "081234567890",
  brand: "Selkop",
  jabatan: "Crew Outlet",
  topik: ["Pengembangan karir"],
  ringkasan: "Ringkasan kasus",
  harapan: "Harapan kasus",
  tanggal: "2026-12-10",
  waktu: "Pagi",
  status: "Baru",
  consent_at: "2026-12-05T00:00:00Z",
  request_id: "00000000-0000-4000-8000-000000000001",
  riwayat: [],
  created_at: "2026-12-05T00:00:00Z",
};

test("findNewSubmissions ignores initial load, known cases, and manual editor cases", () => {
  const incoming = [
    { ...baseCase, id: "1", kode: "HC-0011226", nama: "Budi", source: "karyawan" },
    { ...baseCase, id: "2", kode: "HC-0021226", nama: "Sari", source: "karyawan" },
    { ...baseCase, id: "3", kode: "HC-0031226", nama: "Manual", source: "editor" },
  ];
  assert.deepEqual(findNewSubmissions(null, incoming), []);
  assert.deepEqual(
    findNewSubmissions(new Set(["1"]), incoming).map((item) => item.id),
    ["2"],
  );
});

test("formatSubmissionNotification formats single and batch employee submissions", () => {
  assert.equal(formatSubmissionNotification([], (d) => d), null);
  const single = formatSubmissionNotification(
    [{ ...baseCase, id: "1", kode: "HC-0011226", nama: "Budi", source: "karyawan" }],
    (date) => `TGL(${date})`,
  );
  assert.deepEqual(single, {
    title: "Pengajuan Konseling Baru",
    body: "Budi (Selkop) · HC-0011226\nJadwal diminta: TGL(2026-12-10), Pagi",
    tag: "pengajuan-1",
    targetId: "1",
  });
  const batch = formatSubmissionNotification(
    [
      { ...baseCase, id: "1", kode: "HC-0011226", nama: "Ayu" },
      { ...baseCase, id: "2", kode: "HC-0021226", nama: "Budi" },
      { ...baseCase, id: "3", kode: "HC-0031226", nama: "Citra" },
      { ...baseCase, id: "4", kode: "HC-0041226", nama: "Deni" },
    ],
    (d) => d,
  );
  assert.deepEqual(batch, {
    title: "4 Pengajuan Konseling Baru",
    body: "Ayu, Budi, Citra +1 lainnya",
    tag: "pengajuan-batch-1",
    targetId: "1",
  });
});
