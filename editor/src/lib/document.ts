import { dateLabel, type Pengajuan } from "@konseling/domain";
export function documentModel(d: Pengajuan) {
  return [
    {
      title: "Data karyawan",
      rows: [
        ["Kode pengajuan", d.kode],
        ["Nama", d.nama],
        ["Brand", d.brand],
        ["Jabatan", d.jabatan],
        ["WhatsApp", d.wa || "-"],
        ["Status kasus", d.status],
      ],
    },
    {
      title: "Pengajuan konseling",
      rows: [
        ["Jadwal diminta", dateLabel(d.tanggal) + ", " + d.waktu],
        ["Topik", d.topik.join("\n")],
        ["Ringkasan", d.ringkasan || "-"],
        ["Harapan dari sesi", d.harapan || "-"],
      ],
    },
    ...(!d.riwayat.length
      ? [
          {
            title: "Riwayat sesi",
            rows: [["Keterangan", "Belum ada sesi tercatat."]],
          },
        ]
      : d.riwayat.map((s, i) => ({
          title: `Sesi ${i + 1}`,
          rows: [
            ["Tanggal sesi", dateLabel(s.tgl)],
            ["Konselor", s.konselor],
            ["Jenis sesi", s.jenis],
            ...(s.jenisDesk ? [["Deskripsi sesi lanjutan", s.jenisDesk]] : []),
            ...s.catatan.map((c) => [c.k, c.teks]),
            ["Kesepakatan tindak lanjut", s.tl.join("\n")],
            ...(s.rujukDetail
              ? [["Catatan lanjutan (rujukan)", s.rujukDetail]]
              : []),
            ...(s.next ? [["Sesi berikutnya", dateLabel(s.next)]] : []),
            ["Status setelah sesi", s.status],
          ],
        }))),
  ];
}
function name(d: Pengajuan) {
  return `Konseling-${d.kode}-${d.nama.replace(/[^\p{L}\p{N} -]/gu, "").slice(0, 60)}`;
}
export async function downloadPdf(d: Pengajuan) {
  const [{ buildPdfDocument }, response] = await Promise.all([
    import("./pdf-document"),
    fetch("/foodinesia.png"),
  ]);
  if (!response.ok) throw new Error("Logo dokumen belum dapat dimuat.");
  const logo = new Uint8Array(await response.arrayBuffer());
  const pdf = buildPdfDocument(documentModel(d), logo);
  pdf.save(name(d) + ".pdf");
}
export async function downloadDocx(d: Pengajuan) {
  const [{ buildDocxDocument }, response] = await Promise.all([
    import("./docx-document"),
    fetch("/foodinesia.png"),
  ]);
  if (!response.ok) throw new Error("Logo dokumen belum dapat dimuat.");
  const logo = new Uint8Array(await response.arrayBuffer());
  const zip = buildDocxDocument(documentModel(d), logo);
  const blob = await zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = name(d) + ".docx";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
