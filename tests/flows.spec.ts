import { test, expect, type Page } from "@playwright/test";
import { tomorrow } from "../shared/domain";
import { readFile } from "node:fs/promises";
import JSZip from "../editor/node_modules/jszip";

async function login(page: Page) {
  await page.goto("http://localhost:3201/login");
  await page.getByLabel("Email", { exact: true }).fill("editor@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("local-test-password");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Panel TA: Konseling Kerja" }),
  ).toBeVisible();
}
async function details(page: Page, name: string) {
  await page.getByLabel("Nama lengkap", { exact: true }).fill(name);
  await page.getByLabel("Nomor WhatsApp", { exact: true }).fill("081234567890");
  await page.getByRole("radio", { name: "Selkop", exact: true }).check();
  await page.getByRole("radio", { name: "Crew Outlet", exact: true }).check();
}
async function start(page: Page) {
  await page.goto("http://localhost:3200");
  await page
    .getByRole("button", { name: "Ajukan konseling", exact: true })
    .click();
  await page.getByLabel("Saya menyetujui keempat pernyataan di atas.").check();
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
}

test("editor paginates all filtered cases while preserving details and clamping changed data", async ({
  page,
}) => {
  await login(page);
  let records = Array.from({ length: 23 }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    kode: `HC-${String(index + 1).padStart(3, "0")}1226`,
    nama: `Karyawan ${String(index + 1).padStart(2, "0")}`,
    wa: "",
    brand: "Selkop",
    jabatan: "Crew Outlet",
    topik: ["Pengembangan karir"],
    ringkasan: "Catatan pengujian pagination",
    harapan: "",
    tanggal: "",
    waktu: "Pagi",
    status: index < 20 ? "Baru" : "Selesai",
    riwayat: [],
    created_at: new Date(Date.now() - index * 86400000).toISOString(),
  }));
  await page.route("**/api/pengajuan", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: records });
    const body = route.request().postDataJSON();
    if (body.action === "delete") {
      records = records.filter((record) => record.id !== body.id);
      return route.fulfill({ json: { ok: true } });
    }
    if (body.action === "create") {
      const record = {
        ...records[0],
        ...body.data,
        id: "00000000-0000-4000-8000-999999999999",
        kode: "HC-9991226",
        status: "Baru",
        created_at: new Date().toISOString(),
      };
      records.unshift(record);
      return route.fulfill({ json: { ok: true, data: { id: record.id } } });
    }
    return route.continue();
  });
  await page.reload();
  const list = page.getByRole("region", {
    name: "Daftar pengajuan",
    exact: true,
  });
  const next = list.getByRole("button", { name: "Berikutnya", exact: true });
  const previous = list.getByRole("button", {
    name: "Sebelumnya",
    exact: true,
  });
  await expect(list.locator(".case-item")).toHaveCount(10);
  await expect(list.locator(".case-item strong")).toHaveText(
    records.slice(0, 10).map((record) => record.nama),
  );
  await expect(list).toContainText("1–10 dari 23 pengajuan");
  await expect(previous).toBeDisabled();
  await list.locator(".case-item").first().click();
  await list.locator(".case-list-results").evaluate((element) => {
    element.scrollTop = 100;
  });
  await next.click();
  await expect(list.locator(".case-item strong")).toHaveText(
    records.slice(10, 20).map((record) => record.nama),
  );
  await expect(page.locator("#detail h2")).toHaveText("Karyawan 01");
  await expect
    .poll(() =>
      list
        .locator(".case-list-results")
        .evaluate((element) => element.scrollTop),
    )
    .toBe(0);
  await expect(list).toContainText("11–20 dari 23 pengajuan");
  await page.screenshot({ path: "artifacts/pagination-desktop.png" });
  await next.click();
  await expect(list.locator(".case-item")).toHaveCount(3);
  await expect(list).toContainText("21–23 dari 23 pengajuan");
  await expect(next).toBeDisabled();
  await page.getByLabel("Filter dan pencarian", { exact: true }).click();
  await page.getByLabel("Cari pengajuan", { exact: true }).fill("Karyawan 21");
  await expect(list).toContainText("1–1 dari 1 pengajuan");
  await expect(list).toContainText("Halaman 1 dari 1");
  await expect(list.locator(".case-item strong")).toHaveText(["Karyawan 21"]);
  await page.getByRole("button", { name: "Reset filter", exact: true }).click();
  await next.click();
  await page
    .getByLabel("Status pengajuan", { exact: true })
    .selectOption("Selesai");
  await expect(list).toContainText("1–3 dari 3 pengajuan");
  await page.getByRole("button", { name: "Reset filter", exact: true }).click();
  await page.getByLabel("Filter dan pencarian", { exact: true }).click();
  await next.click();
  await next.click();
  for (let remaining = 23; remaining >= 21; remaining--) {
    await list.locator(".case-item").last().click();
    await page
      .getByRole("button", { name: "Hapus pengajuan", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Hapus pengajuan?", exact: true })
      .getByRole("button", { name: "Ya, hapus pengajuan", exact: true })
      .click();
    await expect(list).toContainText(`dari ${remaining - 1} pengajuan`);
  }
  await expect(list).toContainText("11–20 dari 20 pengajuan");
  await expect(list).toContainText("Halaman 2 dari 2");
  await page.getByRole("button", { name: "Muat ulang", exact: true }).click();
  await expect(list).toContainText("Halaman 2 dari 2");
  await page
    .getByRole("button", { name: "Tambah pengajuan", exact: true })
    .click();
  await page
    .getByLabel("Nama lengkap", { exact: true })
    .fill("Pengajuan Pagination Baru");
  await page.getByLabel("Brand", { exact: true }).selectOption("Selkop");
  await page.getByLabel("Jabatan", { exact: true }).fill("Crew Outlet");
  await page
    .getByRole("checkbox", { name: "Pengembangan karir", exact: true })
    .check();
  await page
    .getByRole("button", { name: "Simpan pengajuan", exact: true })
    .click();
  await expect(list).toContainText("Halaman 1 dari 3");
  await expect(list.locator(".case-item strong").first()).toHaveText(
    "Pengajuan Pagination Baru",
  );
  await expect(page.locator("#detail h2")).toHaveText(
    "Pengajuan Pagination Baru",
  );
  await page
    .getByRole("button", { name: "Aktifkan mode gelap", exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  await next.scrollIntoViewIfNeeded();
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(list).toContainText("Halaman 2 dari 3");
  await page.screenshot({ path: "artifacts/pagination-mobile-dark.png" });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  records = records.slice(0, 5);
  await page.getByRole("button", { name: "Muat ulang", exact: true }).click();
  await expect(list).toContainText("1–5 dari 5 pengajuan");
  await expect(next).toBeDisabled();
  records = [];
  await page.getByRole("button", { name: "Muat ulang", exact: true }).click();
  await expect(list).toContainText("0 pengajuan");
  await expect(list).toContainText("Belum ada pengajuan.");
  await expect(
    list.getByRole("navigation", {
      name: "Halaman daftar pengajuan",
      exact: true,
    }),
  ).toHaveCount(0);
});

test("editor filters use created_at, combine search and status, and reset", async ({
  page,
}) => {
  await login(page);
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const base = {
    wa: "0812345",
    brand: "Selkop",
    jabatan: "Crew Outlet",
    topik: [],
    ringkasan: "",
    harapan: "",
    waktu: "Pagi",
    riwayat: [],
  };
  await page.route("**/api/pengajuan", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await route.fulfill({
      json: [
        {
          ...base,
          id: "recent",
          kode: "HC-RECENT",
          nama: "Bagas Baru",
          status: "Baru",
          created_at: now.toISOString(),
          tanggal: "2020-01-01",
        },
        {
          ...base,
          id: "old",
          kode: "HC-OLD",
          nama: "Bagas Lama",
          status: "Selesai",
          created_at: "2020-01-01T00:00:00Z",
          tanggal: today,
        },
      ],
    });
  });
  await page.reload();
  const list = page.getByRole("region", {
    name: "Daftar pengajuan",
    exact: true,
  });
  await expect(list.locator(".case-item")).toHaveCount(2);
  await expect(page.getByLabel("Cari pengajuan", { exact: true })).toHaveCount(
    0,
  );
  await page.getByLabel("Filter dan pencarian", { exact: true }).click();
  await page.getByLabel("Cari pengajuan", { exact: true }).fill("BAGAS");
  await page
    .getByLabel("Status pengajuan", { exact: true })
    .selectOption("Selesai");
  await expect(list.locator(".case-item")).toHaveCount(1);
  await expect(list.locator(".case-item")).toContainText("Bagas Lama");
  await page.getByLabel("Filter dan pencarian", { exact: true }).click();
  await expect(list.locator(".case-item")).toHaveCount(1);
  await expect(list.locator(".case-filter-summary")).toContainText(
    "Status: Selesai",
  );
  await expect(page.getByLabel("Cari pengajuan", { exact: true })).toHaveCount(
    0,
  );
  await page.getByLabel("Filter dan pencarian", { exact: true }).press("Enter");
  await expect(page.getByLabel("Cari pengajuan", { exact: true })).toHaveValue(
    "BAGAS",
  );
  await page
    .getByLabel("Status pengajuan", { exact: true })
    .selectOption("Semua");
  await page
    .getByRole("button", { name: "Tanggal dibuat (WITA)", exact: true })
    .click();
  await page.getByRole("button", { name: today, exact: true }).click();
  await page.getByRole("button", { name: today, exact: true }).click();
  await expect(list.locator(".case-item")).toHaveCount(1);
  await expect(list.locator(".case-item")).toContainText("Bagas Baru");
  await expect(list.locator(".case-item")).toContainText("Dibuat:");
  await page
    .getByLabel("Cari pengajuan", { exact: true })
    .fill("Tidak ditemukan");
  await expect(list).toContainText("Tidak ada pengajuan yang sesuai filter.");
  await page.getByRole("button", { name: "Reset filter", exact: true }).click();
  await expect(list.locator(".case-item")).toHaveCount(2);
  await expect(list).toHaveCSS("position", "sticky");
  await page
    .getByRole("button", { name: "Tanggal dibuat (WITA)", exact: true })
    .click();
  await expect(page.locator(".case-date-dropdown")).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: "artifacts/editor-filters.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Aktifkan mode gelap", exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Tanggal dibuat (WITA)", exact: true })
    .click();
  await expect(page.locator(".case-date-dropdown")).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: "artifacts/editor-filters-mobile-dark.png",
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("theme toggles follow system defaults, persist and override a dark system", async ({
  browser,
}) => {
  const context = await browser.newContext({
    colorScheme: "dark",
    viewport: { width: 1440, height: 1000 },
  });
  const employee = await context.newPage();
  const editor = await context.newPage();
  const errors: string[] = [];
  employee.on("pageerror", (error) => errors.push(error.message));
  editor.on("pageerror", (error) => errors.push(error.message));
  for (const [page, address] of [
    [employee, "http://localhost:3200"],
    [editor, "http://localhost:3201"],
  ] as const) {
    if (page === editor) await login(editor);
    else await page.goto(address);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page
      .getByRole("button", { name: "Aktifkan mode terang", exact: true })
      .click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(245, 245, 240)",
    );
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page
      .getByRole("button", { name: "Aktifkan mode gelap", exact: true })
      .click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(13, 13, 13)",
    );
  }
  await editor.getByRole("button", { name: "Tambah pengajuan" }).click();
  await expect(
    editor.getByLabel("Nama lengkap", { exact: true }),
  ).toBeVisible();
  await editor.screenshot({
    path: "artifacts/editor-dark.png",
    fullPage: true,
  });
  await employee.setViewportSize({ width: 390, height: 844 });
  const toggle = employee.getByRole("button", {
    name: "Aktifkan mode terang",
    exact: true,
  });
  await expect(toggle).toBeInViewport();
  await employee.screenshot({ path: "artifacts/employee-dark-mobile.png" });
  await employee.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(toggle).toBeInViewport();
  expect(
    await employee.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  await context.close();
});

test("employee workflow, cross-session editor access, notes, reports, exports and deletion", async ({
  browser,
}) => {
  const employee = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    }),
    staff = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
  const page = await employee.newPage(),
    editor = await staff.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  editor.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:3200");
  await expect(page.getByText("Pratinjau sebagai:")).toHaveCount(0);
  await page.screenshot({
    path: "artifacts/employee-desktop.png",
    fullPage: true,
    caret: "initial",
  });
  await start(page);
  await details(page, "Pengujian Browser");
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  await page
    .getByRole("checkbox", { name: "Pengembangan karir", exact: true })
    .check();
  await page
    .getByLabel("Ringkasan singkat", { exact: true })
    .fill("Ringkasan pengujian browser");
  await page
    .getByLabel("Apa yang diharapkan dari sesi konseling ini?")
    .fill("Ingin langkah yang jelas");
  await page.getByRole("button", { name: "Kembali", exact: true }).click();
  await expect(page.getByLabel("Nama lengkap", { exact: true })).toHaveValue(
    "Pengujian Browser",
  );
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  await page.getByLabel("Tanggal", { exact: true }).fill(tomorrow());
  await page.getByRole("radio", { name: "Pagi", exact: true }).check();
  await page.getByRole("button", { name: "Kirim pengajuan" }).click();
  await expect(
    page.getByText("Pengajuan terkirim", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".ticket b")).toHaveText(/^HC-\d+/);
  await page.screenshot({
    path: "artifacts/employee-success.png",
    animations: "disabled",
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("button", { name: "Ajukan lagi", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Halo, Foodpeople!" }),
  ).toBeVisible();
  await login(editor);
  await editor
    .getByRole("button")
    .filter({ hasText: "Pengujian Browser" })
    .click();
  await expect(editor.locator("#detail")).toContainText(
    "Ringkasan pengujian browser",
  );
  await expect(editor.locator("#detail")).not.toContainText("Invalid Date");
  const initialCases = await (
    await editor.request.get("http://localhost:3201/api/pengajuan")
  ).json();
  const initialCase = initialCases.find(
    (d: { nama: string }) => d.nama === "Pengujian Browser",
  );
  const scheduled = await editor.request.post(
    "http://localhost:3201/api/pengajuan",
    {
      headers: { Origin: "http://localhost:3201" },
      data: { action: "status", id: initialCase.id, status: "Dijadwalkan" },
    },
  );
  expect(scheduled.status()).toBe(200);
  await editor
    .getByRole("button", { name: "Muat ulang", exact: true })
    .first()
    .click();
  await expect(editor.locator("#detail .pill").first()).toHaveText(
    "Dijadwalkan",
  );
  await editor.getByLabel("Pertama", { exact: true }).check();
  await editor.getByLabel("Tanggal sesi", { exact: true }).fill(tomorrow());
  await editor.getByLabel("Konselor", { exact: true }).fill("Tim TA");
  await editor
    .getByLabel("Permasalahan utama", { exact: true })
    .fill("Catatan lokal untuk pengujian");
  await editor
    .getByLabel("Memerlukan rujukan atau penanganan khusus", { exact: true })
    .check();
  await expect(
    editor.getByLabel("Catatan lanjutan (rujukan)", { exact: true }),
  ).toBeVisible();
  await editor.getByRole("button", { name: "Simpan catatan" }).click();
  await expect(editor.locator(".error-box[role=alert]")).toContainText(
    "Isi catatan rujukan",
  );
  await editor
    .getByLabel("Catatan lanjutan (rujukan)", { exact: true })
    .fill("Catatan sementara");
  await editor
    .getByLabel("Memerlukan sesi konseling lanjutan", { exact: true })
    .check();
  await expect(
    editor.getByLabel("Catatan lanjutan (rujukan)", { exact: true }),
  ).toHaveCount(0);
  await expect(editor.locator(".error-box[role=alert]")).toHaveCount(0);
  await editor
    .getByLabel("Memerlukan rujukan atau penanganan khusus", { exact: true })
    .check();
  await editor
    .getByLabel("Catatan lanjutan (rujukan)", { exact: true })
    .fill("Koordinasi penanganan lebih lanjut");
  await expect(
    editor
      .getByRole("group", { name: "Kesepakatan tindak lanjut", exact: true })
      .getByRole("radio"),
  ).toHaveCount(4);
  await editor.getByRole("button", { name: "Simpan catatan" }).click();
  await expect(editor.locator(".hist")).toContainText(
    "Catatan lokal untuk pengujian",
  );
  await expect(editor.locator(".hist")).toContainText(
    "Koordinasi penanganan lebih lanjut",
  );
  const savedCases = await (
    await editor.request.get("http://localhost:3201/api/pengajuan")
  ).json();
  expect(
    savedCases.find((item: { id: string }) => item.id === initialCase.id)
      .riwayat[0].rujukDetail,
  ).toBe("Koordinasi penanganan lebih lanjut");
  await expect(editor.locator("#detail .pill").first()).toHaveText("Dirujuk");
  await editor.evaluate(() => window.scrollTo(0, 0));
  await editor.screenshot({
    path: "artifacts/editor-case.png",
    fullPage: true,
    caret: "initial",
  });
  await editor.getByRole("button", { name: "Rekapan", exact: true }).click();
  await expect(
    editor.locator(".metric").filter({ hasText: "Total sesi" }).locator("b"),
  ).toHaveText("1");
  await editor.getByRole("button", { name: "Buka kasus" }).first().click();
  await editor.getByRole("button", { name: "Cetak / pratinjau" }).click();
  await expect(editor.getByRole("dialog")).toContainText(
    "Koordinasi penanganan lebih lanjut",
  );
  await expect(
    editor.getByRole("dialog").getByAltText("Logo Foodinesia"),
  ).toBeVisible();
  await expect(
    editor.getByRole("dialog").getByRole("table", { name: "Data karyawan" }),
  ).toBeVisible();
  await expect(editor.locator(".print-footer")).toContainText(
    "Dokumen ini berisi informasi rahasia.",
  );
  await editor.screenshot({
    path: "artifacts/print-preview-desktop.png",
    fullPage: true,
    caret: "initial",
    animations: "disabled",
  });
  await editor.setViewportSize({ width: 390, height: 844 });
  expect(
    await editor
      .locator(".print-document")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await editor.screenshot({
    path: "artifacts/print-preview-mobile.png",
    fullPage: true,
    caret: "initial",
    animations: "disabled",
  });
  await editor.setViewportSize({ width: 1440, height: 1000 });
  await editor.emulateMedia({ media: "print" });
  await expect(editor.locator(".print-toolbar")).toBeHidden();
  await expect(editor.locator(".print-document")).toBeVisible();
  await editor.emulateMedia({ media: "screen" });
  await editor.keyboard.press("Escape");
  await expect(editor.getByRole("dialog")).toHaveCount(0);
  const pdfWait = editor.waitForEvent("download");
  await editor.getByRole("button", { name: "Unduh PDF", exact: true }).click();
  const pdf = await pdfWait;
  await pdf.saveAs("artifacts/pdf/browser-download.pdf");
  const pdfContent = await readFile((await pdf.path())!);
  expect(pdfContent.subarray(0, 5).toString()).toBe("%PDF-");
  const docWait = editor.waitForEvent("download");
  await editor.getByRole("button", { name: "Unduh Word", exact: true }).click();
  const doc = await docWait;
  await doc.saveAs("artifacts/docx/browser-download.docx");
  const zip = await JSZip.loadAsync(await readFile((await doc.path())!));
  expect(await zip.file("word/document.xml")!.async("string")).toContain(
    "Catatan lokal untuk pengujian",
  );
  expect(await zip.file("word/document.xml")!.async("string")).toContain(
    "Koordinasi penanganan lebih lanjut",
  );
  await editor
    .getByRole("button", { name: "Hapus pengajuan", exact: true })
    .click();
  const deleteDialog = editor.getByRole("dialog", {
    name: "Hapus pengajuan?",
    exact: true,
  });
  await expect(deleteDialog).toBeVisible();
  await expect(
    deleteDialog.getByRole("button", { name: "Batal", exact: true }),
  ).toBeFocused();
  await editor.keyboard.press("Escape");
  await expect(deleteDialog).not.toBeVisible();
  await expect(
    editor.getByRole("button", { name: "Hapus pengajuan", exact: true }),
  ).toBeFocused();
  await editor
    .getByRole("button", { name: "Hapus pengajuan", exact: true })
    .click();
  await deleteDialog
    .getByRole("button", { name: "Batal", exact: true })
    .click();
  await expect(deleteDialog).not.toBeVisible();
  await expect(editor.locator(".hist")).toBeVisible();
  await editor
    .getByRole("button", { name: "Hapus pengajuan", exact: true })
    .click();
  await editor.getByRole("button", { name: "Ya, hapus pengajuan" }).click();
  await expect(
    editor.getByText("Belum ada pengajuan.", { exact: true }),
  ).toBeVisible();
  await editor.getByRole("button", { name: "Keluar", exact: true }).click();
  await expect(editor).toHaveURL(/\/login$/);
  expect(
    (await staff.request.get("http://localhost:3201/api/pengajuan")).status(),
  ).toBe(401);
  expect(errors).toEqual([]);
  await employee.close();
  await staff.close();
});

test("mobile validation, keyboard, other position and network failure preserve input", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://localhost:3200");
  await page.screenshot({
    path: "artifacts/employee-mobile.png",
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("button", { name: "Ajukan konseling" }).click();
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  await expect(page.locator(".error-box[role=alert]")).toContainText(
    "persetujuan",
  );
  await page.getByLabel("Saya menyetujui keempat pernyataan di atas.").check();
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  await details(page, "Pengujian Gagal");
  await page.getByRole("radio", { name: "Lainnya", exact: true }).check();
  await page.getByLabel("Tulis jabatanmu").fill("Posisi pengujian");
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  await page
    .getByRole("checkbox", { name: "Pengembangan karir", exact: true })
    .check();
  await page
    .getByLabel("Ringkasan singkat", { exact: true })
    .fill("Ringkasan yang tidak hilang");
  await page
    .getByLabel("Apa yang diharapkan dari sesi konseling ini?")
    .fill("Harapan yang tidak hilang");
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  await page.getByLabel("Tanggal", { exact: true }).fill(tomorrow());
  await page.getByRole("radio", { name: "Sore", exact: true }).check();
  await page.route("**/api/pengajuan", (route) => route.abort());
  await page.getByRole("button", { name: "Kirim pengajuan" }).click();
  await expect(page.locator(".error-box[role=alert]")).toBeVisible();
  await expect(
    page.getByText("Pengajuan terkirim", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Kembali", exact: true }).click();
  await expect(
    page.getByLabel("Ringkasan singkat", { exact: true }),
  ).toHaveValue("Ringkasan yang tidak hilang");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
    "BODY",
  );
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await expect(
    page.getByLabel("Ringkasan singkat", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "artifacts/employee-dark.png",
    fullPage: true,
    caret: "initial",
  });
});

test("login rejects wrong password and users outside the editor list", async ({
  page,
  request,
}) => {
  expect(
    (await request.get("http://localhost:3201/api/pengajuan")).status(),
  ).toBe(401);
  await page.goto("http://localhost:3201/login");
  await page.getByLabel("Email", { exact: true }).fill("editor@example.test");
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page
    .getByRole("button", { name: "Lihat password", exact: true })
    .click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page.locator(".error-box[role=alert]")).toContainText(
    "Email atau password salah",
  );
  await page.getByLabel("Email", { exact: true }).fill("outsider@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("local-test-password");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page.locator(".error-box[role=alert]")).toContainText(
    "tidak memiliki akses",
  );
});

test("login distinguishes unconfirmed email from service failures", async ({
  request,
}) => {
  const headers = { Origin: "http://localhost:3201" };
  const unconfirmed = await request.post("http://localhost:3201/api/login", {
    headers,
    data: {
      email: "unconfirmed@example.test",
      password: "local-test-password",
    },
  });
  expect(unconfirmed.status()).toBe(403);
  expect((await unconfirmed.json()).code).toBe("email_not_confirmed");
  const unavailable = await request.post("http://localhost:3201/api/login", {
    headers,
    data: {
      email: "unavailable@example.test",
      password: "local-test-password",
    },
  });
  expect(unavailable.status()).toBe(503);
  expect((await unavailable.json()).code).toBe("auth_unavailable");
});

test("spreadsheet failure preserves the case and editor can retry without exposing secrets", async ({
  page,
  request,
}) => {
  const id = "00000000-0000-4000-8000-000000000099";
  const unauthorized = await request.post(
    "http://localhost:3201/api/spreadsheet",
    { headers: { Origin: "http://localhost:3201" }, data: { id } },
  );
  expect(unauthorized.status()).toBe(401);
  await request.post("http://127.0.0.1:54329/test/sheet-mode", {
    data: { mode: "fail" },
  });
  const response = await request.post("http://localhost:3200/api/pengajuan", {
    headers: { Origin: "http://localhost:3200" },
    data: {
      request_id: crypto.randomUUID(),
      nama: "Sheet Retry Test",
      wa: "081234567890",
      brand: "Selkop",
      jabatan: "Crew Outlet",
      topik: ["Pengembangan karir"],
      ringkasan: "Pengujian integrasi spreadsheet",
      harapan: "Data tetap tersimpan",
      tanggal: tomorrow(),
      waktu: "Pagi",
      setuju: true,
    },
  });
  expect(response.status()).toBe(201);
  const { kode } = await response.json();
  await login(page);
  await page
    .getByRole("button")
    .filter({ hasText: "Sheet Retry Test" })
    .click();
  const panel = page.getByRole("region", { name: "Pengiriman spreadsheet" });
  await expect(panel).toContainText("Pengiriman gagal");
  await panel.getByRole("button", { name: "Kirim ulang spreadsheet" }).click();
  await expect(page.locator(".error-box[role=alert]")).toContainText(
    "Apps Script belum menerima",
  );
  await request.post("http://127.0.0.1:54329/test/sheet-mode", {
    data: { mode: "accept" },
  });
  await panel.getByRole("button", { name: "Kirim ulang spreadsheet" }).click();
  await expect(panel).toHaveCount(0);
  await expect(
    page.getByText("Pengajuan berhasil dikirim ke spreadsheet.", {
      exact: true,
    }),
  ).toHaveCount(0);
  const data = await (
    await page.request.get("http://localhost:3201/api/pengajuan")
  ).json();
  const record = data.find((d: { kode: string }) => d.kode === kode);
  expect(record.sheet_delivery.attempts).toBe(3);
  expect(record.sheet_delivery.status).toBe("sent");
  await page
    .getByRole("button", { name: "Status spreadsheet", exact: true })
    .click();
  await expect(panel).toContainText(
    "Aplikasi mencatat pengajuan ini sudah terkirim.",
  );
  await expect(panel).toContainText("sent");
  await panel
    .getByRole("button", { name: "Periksa baris di spreadsheet", exact: true })
    .click();
  await expect(panel).toContainText("ID konseling ditemukan pada tab");
  await expect(
    panel.getByRole("link", { name: "Buka spreadsheet tujuan", exact: true }),
  ).toHaveAttribute(
    "href",
    /https:\/\/docs.google.com\/spreadsheets\/d\/local-test-sheet\/edit#gid=321&range=A\d+:R\d+/,
  );
  const inspectionCheck = await page.request.post(
    "http://localhost:3201/api/spreadsheet",
    {
      headers: { Origin: "http://localhost:3201" },
      data: { id: record.id, action: "inspect" },
    },
  );
  expect(inspectionCheck.status()).toBe(200);
  const inspectionBody = await inspectionCheck.json();
  expect(inspectionBody.found).toBe(true);
  expect(JSON.stringify(inspectionBody)).not.toContain(
    "local-apps-script-secret",
  );
  await expect(
    panel.getByRole("button", { name: "Kirim ulang spreadsheet" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Tutup status spreadsheet", exact: true })
    .click();
  await expect(panel).toHaveCount(0);
  expect(JSON.stringify(data)).not.toContain("local-apps-script-secret");
  expect(record.sheet_delivery.payload).toBeUndefined();
  let rows = await (
    await request.get("http://127.0.0.1:54329/test/sheet-rows")
  ).json();
  expect(rows.filter((row: string[]) => row[1] === kode)).toHaveLength(1);
  const row = rows.find((row: string[]) => row[1] === kode);
  expect(row).toHaveLength(18);
  expect(row[2]).toContain("WITA");
  expect(row[7]).toBe("");
  expect(row[11]).toBe("Baru");
  const scheduled = await page.request.post(
    "http://localhost:3201/api/pengajuan",
    {
      headers: { Origin: "http://localhost:3201" },
      data: { action: "status", id: record.id, status: "Dijadwalkan" },
    },
  );
  expect(scheduled.status()).toBe(200);
  await page
    .getByRole("button", { name: "Muat ulang", exact: true })
    .first()
    .click();
  await expect(page.locator("#detail .pill").first()).toHaveText("Dijadwalkan");
  rows = await (
    await request.get("http://127.0.0.1:54329/test/sheet-rows")
  ).json();
  expect(rows.find((row: string[]) => row[1] === kode)[11]).toBe("Baru");
  await page.screenshot({
    path: "artifacts/spreadsheet-delivery.png",
    fullPage: true,
    caret: "initial",
    animations: "disabled",
  });
});

test("manual editor entry and continuation session", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.getByRole("button", { name: "+ Tambah pengajuan" }).click();
  await page
    .getByLabel("Nama lengkap", { exact: true })
    .fill("Pengajuan Manual");
  await page.getByLabel("Brand", { exact: true }).selectOption("Head Office");
  await page.getByLabel("Jabatan", { exact: true }).fill("SPV");
  await page.getByLabel("Pengembangan karir", { exact: true }).check();
  await page.getByRole("button", { name: "Simpan pengajuan" }).click();
  await expect(page.locator("#detail h2")).toHaveText("Pengajuan Manual");
  await page.getByLabel("Lanjutan", { exact: true }).check();
  await page
    .getByLabel("Deskripsi sesi lanjutan", { exact: true })
    .fill("Tindak lanjut sesi sebelumnya");
  await page.getByLabel("Tanggal sesi", { exact: true }).fill(tomorrow());
  await page.getByLabel("Konselor", { exact: true }).fill("Tim TA");
  await page
    .getByLabel("Kronologi singkat", { exact: true })
    .fill("Kronologi pengujian lanjutan");
  await page
    .getByLabel("Memerlukan sesi konseling lanjutan", { exact: true })
    .check();
  await page.getByRole("button", { name: "Simpan catatan" }).click();
  await expect(page.locator("#detail .pill").first()).toHaveText("Berjalan");
  await page
    .getByRole("button", { name: "Muat ulang", exact: true })
    .first()
    .click();
  await expect(page.locator(".hist")).toContainText(
    "Tindak lanjut sesi sebelumnya",
  );
  await page.getByRole("button", { name: "Rekapan", exact: true }).click();
  await expect(page.locator("tbody")).toContainText("Pengajuan Manual");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "artifacts/editor-tablet.png",
    fullPage: true,
    caret: "initial",
  });
});

test("editor receives desktop and in-app notifications for new employee submissions", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const fired: Array<{ title: string; body?: string; tag?: string }> = [];
    let permission: NotificationPermission = "default";
    class MockNotification {
      static get permission() {
        return permission;
      }
      static async requestPermission() {
        permission = "granted";
        return permission;
      }
      onclick: (() => void) | null = null;
      close() {}
      constructor(title: string, options?: NotificationOptions) {
        fired.push({ title, body: options?.body, tag: options?.tag });
      }
    }
    Object.defineProperty(window, "Notification", {
      value: MockNotification,
      configurable: true,
    });
    Object.defineProperty(window, "__firedNotifications", {
      value: fired,
      configurable: true,
    });
  });
  await login(page);
  const records = [
    {
      id: "00000000-0000-4000-8000-000000000101",
      kode: "HC-1011226",
      nama: "Karyawan Awal",
      wa: "081234567890",
      brand: "Selkop",
      jabatan: "Crew Outlet",
      topik: ["Pengembangan karir"],
      ringkasan: "Kasus awal",
      harapan: "Harapan awal",
      tanggal: tomorrow(),
      waktu: "Pagi",
      status: "Baru",
      source: "karyawan",
      riwayat: [],
      created_at: new Date().toISOString(),
    },
  ];
  await page.route("**/api/pengajuan", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: records });
    return route.continue();
  });
  await page.reload();
  await page
    .getByRole("button", { name: "Aktifkan notifikasi", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Notifikasi aktif", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { __firedNotifications: unknown[] })
          .__firedNotifications.length,
    ),
  ).toBe(0);
  records.unshift({
    id: "00000000-0000-4000-8000-000000000102",
    kode: "HC-1021226",
    nama: "Nadia Baru",
    wa: "081234567899",
    brand: "Selalu Teh",
    jabatan: "SPV",
    topik: ["Motivasi dan semangat kerja"],
    ringkasan: "Pengajuan baru",
    harapan: "Diskusi lanjutan",
    tanggal: tomorrow(),
    waktu: "Siang",
    status: "Baru",
    source: "karyawan",
    riwayat: [],
    created_at: new Date().toISOString(),
  });
  await page.getByRole("button", { name: "Muat ulang", exact: true }).click();
  await expect(
    page.getByText("Pengajuan konsultasi baru dari Nadia Baru (Selalu Teh)."),
  ).toBeVisible();
  const fired = await page.evaluate(
    () =>
      (
        window as unknown as {
          __firedNotifications: Array<{ title: string; body?: string }>;
        }
      ).__firedNotifications,
  );
  expect(fired).toHaveLength(1);
  expect(fired[0].title).toBe("Pengajuan Konseling Baru");
  expect(fired[0].body).toContain("Nadia Baru (Selalu Teh) · HC-1021226");
  await page.getByRole("button", { name: "Buka kasus", exact: true }).click();
  await expect(page.locator("#detail h2")).toHaveText("Nadia Baru");
});
