export const BRANDS = [
  "Selalu Teh",
  "Selkop",
  "tokokopidonat",
  "Head Office",
] as const;
export const JABATAN = [
  "Head Store",
  "Ass. Head Store",
  "Store Manager",
  "SPV",
  "Crew Outlet",
  "Lainnya",
] as const;
export const TOPIK = [
  "Kendala pekerjaan/beban kerja",
  "Hubungan dengan atasan/rekan kerja",
  "Motivasi dan semangat kerja",
  "Masalah pribadi yang memengaruhi pekerjaan",
  "Pengembangan karir",
  "Lainnya",
] as const;
export const WAKTU = [
  "Pagi",
  "Siang",
  "Sore",
  "Menyesuaikan jadwal shift/kerja",
] as const;
export const STATUS = [
  "Baru",
  "Dijadwalkan",
  "Berjalan",
  "Selesai",
  "Dirujuk",
] as const;
export const CATATAN = [
  "Permasalahan utama",
  "Kronologi singkat",
  "Dampak terhadap pekerjaan",
  "Upaya yang telah dilakukan",
  "Harapan dan kebutuhan dukungan karyawan",
] as const;
export const CATPH = [
  "Ringkasan persoalan yang disampaikan karyawan",
  "Bagaimana dan kapan masalah muncul",
  "Pengaruh terhadap kinerja, hubungan kerja, operasional, dan lainnya",
  "Langkah penyelesaian kasus yang dilakukan oleh karyawan",
  "Output dan bantuan yang ingin dicapai oleh karyawan",
] as const;
export const TINDAK_LANJUT = [
  "Sesi selesai, tidak memerlukan tindak lanjut",
  "Memerlukan sesi konseling lanjutan",
  "Memerlukan rencana tindak lanjut",
  "Memerlukan rujukan atau penanganan khusus",
] as const;
export type Status = (typeof STATUS)[number];
export type PengajuanInput = {
  nama: string;
  wa: string;
  brand: string;
  jabatan: string;
  topik: string[];
  ringkasan: string;
  harapan: string;
  tanggal: string;
  waktu: string;
  setuju?: boolean;
  request_id: string;
};
export type SesiInput = {
  request_id: string;
  tgl: string;
  konselor: string;
  jenis: "Pertama" | "Lanjutan";
  jenisDesk: string;
  catatan: { k: string; teks: string }[];
  tl: string[];
  rujukDetail: string;
  next: string;
};
export type Sesi = SesiInput & {
  id: string;
  status: Status;
  created_at: string;
};
export type Pengajuan = PengajuanInput & {
  sheet_delivery?: import("./sheets.ts").SheetDelivery | null;
  id: string;
  kode: string;
  status: Status;
  source?: "karyawan" | "editor";
  created_at: string;
  consent_at: string | null;
  riwayat: Sesi[];
};
export type Errors = Record<string, string>;
export function tomorrow(now = new Date()): string {
  const date = new Date(now.getTime() + 86400000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export function validDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function uuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}
function text(value: unknown, min: number, max: number) {
  return (
    typeof value === "string" &&
    value.trim().length >= min &&
    value.length <= max
  );
}
function choices(value: unknown, allowed: readonly string[]) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= allowed.length &&
    new Set(value).size === value.length &&
    value.every((x) => typeof x === "string" && allowed.includes(x))
  );
}
export function validatePengajuan(
  value: unknown,
  employee = true,
  now = new Date(),
): Errors {
  if (!value || typeof value !== "object")
    return { form: "Data pengajuan tidak valid." };
  const v = value as Record<string, unknown>,
    e: Errors = {};
  if (!text(v.nama, employee ? 3 : 2, 150))
    e.nama = "Nama lengkap wajib diisi (maksimal 150 karakter).";
  if (
    typeof v.wa !== "string" ||
    v.wa.length > 30 ||
    ((employee || v.wa !== "") &&
      !/^(\+62|62|0)8[0-9]{8,11}$/.test(v.wa.replace(/[\s-]/g, "")))
  )
    e.wa = "Isi nomor yang valid, misalnya 081234567890.";
  if (!BRANDS.includes(v.brand as (typeof BRANDS)[number]))
    e.brand = "Pilih brand tempat kamu bekerja.";
  if (!text(v.jabatan, 1, 100))
    e.jabatan = "Pilih jabatan, atau tulis jabatanmu jika memilih Lainnya.";
  if (!choices(v.topik, TOPIK)) e.topik = "Pilih minimal satu topik.";
  if (!text(v.ringkasan, employee ? 5 : 0, 1000))
    e.ringkasan = "Ringkasan singkat minimal 5, maksimal 1000 karakter.";
  if (!text(v.harapan, employee ? 5 : 0, 300))
    e.harapan = "Harapan minimal 5, maksimal 300 karakter.";
  if (
    !(employee
      ? validDate(v.tanggal) && v.tanggal >= tomorrow(now)
      : v.tanggal === "" || validDate(v.tanggal))
  )
    e.tanggal = employee
      ? "Pilih tanggal mulai besok."
      : "Tanggal tidak valid.";
  if (!WAKTU.includes(v.waktu as (typeof WAKTU)[number]))
    e.waktu = "Pilih waktu yang kamu inginkan.";
  if (employee && v.setuju !== true)
    e.setuju = "Centang kotak persetujuan untuk melanjutkan.";
  if (!uuid(v.request_id))
    e.form = "Identitas pengiriman tidak valid. Muat ulang halaman.";
  return e;
}
export function statusSesi(tl: string[]): Status {
  return tl.includes(TINDAK_LANJUT[3])
    ? "Dirujuk"
    : tl.includes(TINDAK_LANJUT[1]) || tl.includes(TINDAK_LANJUT[2])
      ? "Berjalan"
      : "Selesai";
}
export function validateSesi(value: unknown): Errors {
  if (!value || typeof value !== "object")
    return { form: "Data sesi tidak valid." };
  const v = value as Record<string, unknown>,
    e: Errors = {};
  if (!uuid(v.request_id)) e.form = "Identitas pengiriman sesi tidak valid.";
  if (!validDate(v.tgl)) e.tgl = "Isi tanggal sesi.";
  if (!text(v.konselor, 2, 150))
    e.konselor = "Isi nama konselor (maksimal 150 karakter).";
  if (v.jenis !== "Pertama" && v.jenis !== "Lanjutan")
    e.jenis = "Pilih jenis sesi.";
  if (!text(v.jenisDesk, v.jenis === "Lanjutan" ? 5 : 0, 500))
    e.jenisDesk = "Isi deskripsi sesi lanjutan (5–500 karakter).";
  if (
    !Array.isArray(v.catatan) ||
    !v.catatan.length ||
    v.catatan.length > CATATAN.length ||
    new Set(v.catatan.map((c) => c?.k)).size !== v.catatan.length ||
    !v.catatan.every((c) => c && CATATAN.includes(c.k) && text(c.teks, 5, 500))
  )
    e.catatan = "Isi minimal satu poin catatan, masing-masing 5–500 karakter.";
  if (
    !choices(v.tl, TINDAK_LANJUT) ||
    !Array.isArray(v.tl) ||
    v.tl.length !== 1
  )
    e.tl = "Pilih satu tindak lanjut.";
  if (
    !text(
      v.rujukDetail,
      Array.isArray(v.tl) && v.tl.includes(TINDAK_LANJUT[3]) ? 5 : 0,
      500,
    )
  )
    e.rujukDetail = "Isi catatan rujukan (5–500 karakter).";
  if (v.next !== "" && !validDate(v.next))
    e.next = "Tanggal sesi berikutnya tidak valid.";
  return e;
}
export function dateLabel(date: string) {
  return date
    ? new Date(date + "T00:00:00+07:00").toLocaleDateString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "-";
}
