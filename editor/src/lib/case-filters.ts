import type { Pengajuan } from "@konseling/domain";

export function createdDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Makassar",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(date);
}

export function filterCases(
  cases: Pengajuan[],
  status: string,
  search: string,
  range: [string | null, string | null],
) {
  const query = search.trim().toLocaleLowerCase("id-ID");
  return cases.filter((item) => {
    if (status !== "Semua" && item.status !== status) return false;
    if (
      query &&
      ![item.nama, item.kode, item.brand, item.jabatan, item.wa]
        .join(" ")
        .toLocaleLowerCase("id-ID")
        .includes(query)
    )
      return false;
    if (range[0] && range[1]) {
      const date = createdDate(item.created_at);
      if (!date || date < range[0] || date > range[1]) return false;
    }
    return true;
  });
}
