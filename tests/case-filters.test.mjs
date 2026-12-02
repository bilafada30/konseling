import { test } from "node:test";
import assert from "node:assert/strict";
import { createdDate, filterCases } from "../editor/src/lib/case-filters.ts";

const items = [
  {
    id: "1",
    nama: "Bagas",
    kode: "HC-1",
    brand: "Selkop",
    jabatan: "Crew Outlet",
    wa: "08123",
    status: "Baru",
    created_at: "2026-12-01T16:00:00Z",
    tanggal: "2027-01-01",
  },
  {
    id: "2",
    nama: "Lina",
    kode: "HC-2",
    brand: "Unit B",
    jabatan: "Manager",
    wa: "08456",
    status: "Selesai",
    created_at: "2026-12-02T15:59:59Z",
    tanggal: "2026-11-01",
  },
  {
    id: "3",
    nama: "Bagas lama",
    kode: "HC-3",
    brand: "Selkop",
    jabatan: "Crew Outlet",
    wa: "08789",
    status: "Baru",
    created_at: "2026-12-01T15:59:59Z",
    tanggal: "2026-12-02",
  },
];
test("created_at range includes both WITA boundaries and ignores requested schedule", () => {
  assert.equal(createdDate(items[0].created_at), "2026-12-02");
  assert.equal(createdDate(items[2].created_at), "2026-12-01");
  assert.deepEqual(
    filterCases(items, "Semua", "", ["2026-12-02", "2026-12-02"]).map(
      (item) => item.id,
    ),
    ["1", "2"],
  );
  assert.equal(createdDate("invalid"), "");
});
test("status, normalized search and date range combine and reset without mutating records", () => {
  assert.deepEqual(
    filterCases(items, "Baru", "  BAGAS ", ["2026-12-02", "2026-12-03"]).map(
      (item) => item.id,
    ),
    ["1"],
  );
  for (const query of ["HC-2", "Unit B", "Manager", "08456"])
    assert.equal(filterCases(items, "Semua", query, [null, null])[0].id, "2");
  assert.equal(filterCases(items, "Semua", "absent", [null, null]).length, 0);
  assert.equal(filterCases(items, "Semua", "", ["2026-12-02", null]).length, 3);
  assert.deepEqual(filterCases(items, "Semua", "", [null, null]), items);
});
