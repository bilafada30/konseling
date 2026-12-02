import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { buildDocxDocument } from "../editor/src/lib/docx-document.ts";

const logo = new Uint8Array(
  await readFile(new URL("../editor/public/foodinesia.png", import.meta.url)),
);
const printedAt = new Date("2026-12-01T17:30:00Z");
const sections = [
  {
    title: "Data karyawan",
    rows: [
      ["Kode pengajuan", "HC-0011226"],
      ["Nama", "Karyawan Pengujian"],
      ["Brand", "Selkop"],
      ["Jabatan", "Crew Outlet"],
      ["WhatsApp", "081234567890"],
      ["Status kasus", "Berjalan"],
    ],
  },
  {
    title: "Pengajuan konseling",
    rows: [
      ["Jadwal diminta", "3 Desember 2026, Pagi"],
      ["Topik", "Pengembangan karir\nKomunikasi kerja"],
      ["Ringkasan", "Membahas pengembangan karir dan pembagian tugas."],
      ["Harapan dari sesi", "Mendapat langkah tindak lanjut yang jelas."],
    ],
  },
  {
    title: "Sesi 1",
    rows: [
      ["Tanggal sesi", "3 Desember 2026"],
      ["Konselor", "Tim HC Pengujian"],
      ["Jenis sesi", "Pertama"],
      ["Permasalahan utama", "Catatan lokal untuk pengujian"],
      ["Kesepakatan tindak lanjut", "Memerlukan sesi konseling lanjutan"],
      ["Sesi berikutnya", "10 Desember 2026"],
      ["Status setelah sesi", "Berjalan"],
    ],
  },
];
const artifacts = new URL("../artifacts/docx/", import.meta.url);
await mkdir(artifacts, { recursive: true });

test("Word uses PDF geometry, embedded logo, WITA date and page fields", async () => {
  const zip = buildDocxDocument(sections, logo, printedAt);
  const body = await zip.file("word/document.xml").async("string");
  assert.match(body, /w:w="11906" w:h="16838"/);
  assert.match(body, /w:top="960" w:right="960" w:bottom="960" w:left="960"/);
  assert.match(body, /w:gridCol w:w="2800"/);
  assert.match(body, /cx="508000" cy="508000"/);
  assert.match(body, /Rabu, 2 Desember 2026/);
  assert.match(body, /w:sz w:val="36"/);
  assert.match(body, /w:sz w:val="19"/);
  assert.equal((body.match(/<w:tbl>/g) ?? []).length, 4);
  assert.deepEqual(
    await zip.file("word/media/foodinesia.png").async("uint8array"),
    logo,
  );
  const footer = await zip.file("word/footer1.xml").async("string");
  assert.match(footer, /Dokumen bersifat rahasia/);
  assert.match(footer, /w:instr="PAGE"/);
  assert.match(footer, /w:instr="NUMPAGES"/);
  await writeFile(
    new URL("layout.docx", artifacts),
    await zip.generateAsync({ type: "nodebuffer" }),
  );
});

test("Word preserves multiline, Unicode, XML characters and long session histories", async () => {
  const text = "AWAL & <isi> café “kutipan”\n" + "x\n".repeat(470) + "AKHIR";
  const zip = buildDocxDocument(
    [
      ...sections,
      { title: "Sesi tambahan", rows: [["Ringkasan", text]] },
      ...Array.from({ length: 6 }, (_, i) => ({
        title: `Lanjutan ${i + 1}`,
        rows: [["Catatan", "Catatan panjang ".repeat(40)]],
      })),
    ],
    logo,
    printedAt,
  );
  const body = await zip.file("word/document.xml").async("string");
  assert.match(body, /AWAL &amp; &lt;isi&gt; café “kutipan”/);
  assert.match(body, /AKHIR/);
  assert.equal((body.match(/>x<\/w:t>/g) ?? []).length, 470);
  assert.match(body, /Lanjutan 6/);
  await writeFile(
    new URL("long.docx", artifacts),
    await zip.generateAsync({ type: "nodebuffer" }),
  );
});
