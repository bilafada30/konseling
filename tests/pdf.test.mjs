import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import vm from "node:vm";
import { jsPDF } from "../editor/node_modules/jspdf/dist/jspdf.node.min.js";
import { buildPdfDocument } from "../editor/src/lib/pdf-document.ts";
import { documentModel } from "../editor/src/lib/document.ts";

process.env.TZ = "Asia/Makassar";
const printedAt = new Date("2026-12-01T17:30:00Z");
class FixedDate extends Date {
  constructor(...args) {
    super(...(args.length ? args : [printedAt]));
  }
}
const source = await readFile(
  new URL(
    "../Konseling Kerja _ Pratinjau Karyawan dan TA.html",
    import.meta.url,
  ),
  "utf8",
);
const logo = new Uint8Array(
  await readFile(new URL("../editor/public/foodinesia.png", import.meta.url)),
);
const reference = vm.createContext({
  window: { jspdf: { jsPDF } },
  LOGO: "data:image/png;base64," + Buffer.from(logo).toString("base64"),
  Date: FixedDate,
});
vm.runInContext(
  source.slice(
    source.indexOf("function fmtL(iso)"),
    source.indexOf("function pvHtml(m)"),
  ) +
    source.slice(
      source.indexOf("function mkPdf(d)"),
      source.indexOf("function mkDocx(d)"),
    ),
  reference,
);
const artifactDir = new URL("../artifacts/pdf/", import.meta.url);
await mkdir(artifactDir, { recursive: true });
const base = {
  id: "00000000-0000-4000-8000-000000000001",
  request_id: "00000000-0000-4000-8000-000000000002",
  kode: "HC-0011226",
  created_at: "2026-12-01T03:00:00Z",
  consent_at: null,
  nama: "Karyawan Pengujian",
  wa: "081234567890",
  brand: "Selkop",
  jabatan: "Crew Outlet",
  topik: ["Pengembangan karir"],
  ringkasan: "Membahas pengembangan karir dan pembagian tugas.",
  harapan: "Mendapat langkah tindak lanjut yang jelas.",
  tanggal: "2026-12-03",
  waktu: "Pagi",
  status: "Baru",
  riwayat: [],
};
const session = {
  id: "00000000-0000-4000-8000-000000000003",
  request_id: base.request_id,
  created_at: base.created_at,
  tgl: "2026-12-03",
  konselor: "Tim HC Pengujian",
  jenis: "Pertama",
  jenisDesk: "",
  catatan: [
    {
      k: "Permasalahan utama",
      teks: "Pembahasan pengembangan karir sesuai kebutuhan pekerjaan.",
    },
    {
      k: "Kronologi singkat",
      teks: "Karyawan menyampaikan kebutuhan pendampingan saat sesi.",
    },
  ],
  tl: ["Memerlukan sesi konseling lanjutan"],
  rujukDetail: "",
  next: "2026-12-10",
  status: "Berjalan",
};
const repeat = (text, length) =>
  (text + " ").repeat(Math.ceil(length / (text.length + 1))).slice(0, length);
const maxSession = {
  ...session,
  jenis: "Lanjutan",
  jenisDesk: repeat("Konteks sesi lanjutan", 500),
  catatan: [
    "Permasalahan utama",
    "Kronologi singkat",
    "Dampak terhadap pekerjaan",
    "Upaya yang telah dilakukan",
    "Harapan dan kebutuhan dukungan karyawan",
  ].map((k) => ({
    k,
    teks: repeat(
      "Catatan pembahasan yang panjang untuk pengujian dokumen",
      500,
    ),
  })),
  tl: ["Memerlukan rujukan atau penanganan khusus"],
  rujukDetail: repeat("Koordinasi rujukan", 500),
  status: "Dirujuk",
};
const cases = {
  "no-session": base,
  "one-session": { ...base, status: "Berjalan", riwayat: [session] },
  "many-sessions": {
    ...base,
    status: "Berjalan",
    riwayat: Array.from({ length: 6 }, (_, i) => ({
      ...session,
      id: String(i),
      jenis: i ? "Lanjutan" : "Pertama",
      jenisDesk: i
        ? "Melanjutkan pembahasan dan meninjau tindak lanjut sebelumnya."
        : "",
    })),
  },
  "empty-values": {
    ...base,
    wa: "",
    ringkasan: "",
    harapan: "",
    tanggal: "",
    riwayat: [],
  },
  "maximum-fields": {
    ...base,
    nama: repeat("Nama karyawan panjang", 150),
    jabatan: repeat("Posisi pekerjaan", 100),
    ringkasan: repeat("Ringkasan permohonan konseling", 1000),
    harapan: repeat("Harapan dari sesi konseling", 300),
    status: "Dirujuk",
    riwayat: [maxSession],
  },
};

for (const [name, data] of Object.entries(cases)) {
  test(`PDF matches reference page count and preserves rows: ${name}`, async () => {
    const expected = await reference.mkPdf(data).arrayBuffer();
    const actual = buildPdfDocument(documentModel(data), logo, printedAt);
    const expectedBytes = new Uint8Array(expected),
      actualBytes = new Uint8Array(actual.output("arraybuffer"));
    await writeFile(
      new URL(`reference-${name}.pdf`, artifactDir),
      expectedBytes,
    );
    await writeFile(new URL(`current-${name}.pdf`, artifactDir), actualBytes);
    const refPages = (
      Buffer.from(expectedBytes)
        .toString("latin1")
        .match(/\/Type \/Page\b/g) || []
    ).length;
    assert.equal(actual.getNumberOfPages(), refPages);
    const text = Buffer.from(actualBytes).toString("latin1");
    assert.ok(text.includes("Formulir Konseling Kerja"));
    assert.ok(text.includes("Rabu, 2 Desember 2026"));
    assert.equal(
      (text.match(/Dokumen bersifat rahasia/g) || []).length,
      refPages,
    );
    assert.ok(text.includes("/Subtype /Image"));
  });
}

test("a maximum-length textarea containing hundreds of newlines continues across pages", async () => {
  const data = {
    ...base,
    ringkasan: "AWAL\n" + Array(470).fill("x").join("\n") + "\nAKHIR",
  };
  assert.ok(data.ringkasan.length <= 1000);
  const doc = buildPdfDocument(documentModel(data), logo, printedAt);
  assert.ok(doc.getNumberOfPages() > 5);
  const bytes = doc.output("arraybuffer");
  await writeFile(
    new URL("current-tall-row.pdf", artifactDir),
    new Uint8Array(bytes),
  );
  const text = Buffer.from(bytes).toString("latin1");
  assert.ok(text.includes("AWAL"));
  assert.ok(text.includes("AKHIR"));
  assert.ok((text.match(/Ringkasan/g) || []).length > 1);
  assert.equal(
    (text.match(/Dokumen bersifat rahasia/g) || []).length,
    doc.getNumberOfPages(),
  );
});
