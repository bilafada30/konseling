import { jsPDF } from "jspdf";

export type DocumentSection = { title: string; rows: string[][] };

function latinText(value: string) {
  return String(value)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, "?");
}

export function buildPdfDocument(
  sections: DocumentSection[],
  logo: Uint8Array,
  printedAt = new Date(),
) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const width = 595.28,
    height = 841.89,
    margin = 48,
    labelWidth = 140,
    gap = 8;
  const valueWidth = width - 2 * margin - labelWidth - gap;
  const bottom = height - margin - 10,
    pageCapacity = bottom - margin;
  const lineHeight = 13,
    rowPadding = 10;
  let y = margin;

  function newPage() {
    doc.addPage();
    y = margin;
  }
  function need(space: number) {
    if (y + space > bottom) newPage();
  }
  function measureRow(row: string[]) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    const values = doc.splitTextToSize(
      latinText(row[1] ?? ""),
      valueWidth,
    ) as string[];
    const labels = doc.splitTextToSize(
      latinText(row[0] ?? ""),
      labelWidth - gap,
    ) as string[];
    return {
      values,
      labels,
      height:
        Math.max(values.length, labels.length, 1) * lineHeight + rowPadding,
    };
  }
  function drawRow(labels: string[], values: string[], rowHeight: number) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(90);
    doc.text(labels, margin, y + 13);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    doc.setTextColor(23);
    doc.text(values, margin + labelWidth + gap, y + 13);
    y += rowHeight;
    doc.setDrawColor(210);
    doc.setLineWidth(0.5);
    doc.line(margin, y - 4, width - margin, y - 4);
  }
  function drawMeasuredRow(
    row: ReturnType<typeof measureRow>,
    splitFirstRow = false,
  ) {
    if (row.height <= pageCapacity && !splitFirstRow) {
      need(row.height);
      drawRow(row.labels, row.values, row.height);
      return;
    }
    let offset = 0;
    // A single textarea can contain enough newlines to exceed an entire page.
    while (offset < row.values.length) {
      let capacity = Math.floor((bottom - y - rowPadding) / lineHeight);
      if (capacity < Math.max(row.labels.length, 1)) {
        newPage();
        capacity = Math.floor((bottom - y - rowPadding) / lineHeight);
      }
      const values = row.values.slice(offset, offset + capacity);
      drawRow(
        row.labels,
        values,
        Math.max(values.length, row.labels.length) * lineHeight + rowPadding,
      );
      offset += values.length;
      if (offset < row.values.length) newPage();
    }
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(23);
  doc.text("Formulir Konseling Kerja", margin, y + 14);
  y += 24;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(
    latinText(
      printedAt.toLocaleDateString("id-ID", {
        timeZone: "Asia/Makassar",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    ),
    margin,
    y + 8,
  );
  y += 26;
  doc.addImage(logo, "PNG", width - margin - 40, margin - 2, 40, 40);

  for (const section of sections) {
    const rows = section.rows.map(measureRow);
    const first = rows[0];
    const splitFirstRow = !!first && first.height > pageCapacity - 22;
    const firstHeight = first
      ? splitFirstRow
        ? Math.max(first.labels.length, 1) * lineHeight + rowPadding
        : first.height
      : 0;
    need(Math.max(60, 22 + firstHeight));
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(23);
    doc.text(latinText(section.title), margin, y + 10);
    y += 16;
    doc.setDrawColor(23);
    doc.setLineWidth(1);
    doc.line(margin, y, width - margin, y);
    y += 6;
    rows.forEach((row, index) =>
      drawMeasuredRow(row, index === 0 && splitFirstRow),
    );
    y += 10;
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(
      `Dokumen bersifat rahasia | Halaman ${page} dari ${pages}`,
      margin,
      height - 26,
    );
  }
  return doc;
}
