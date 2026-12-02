import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { SHEET_HEADERS, sheetValues } from "../shared/sheets.ts";
const code = await readFile(
  new URL("../apps-script/Code.gs", import.meta.url),
  "utf8",
);
const snapshot = {
  kode: "HC-0011226",
  created_at: "2026-12-01T17:30:00Z",
  nama: "Test Name",
  brand: "Selkop",
  jabatan: "SPV",
  topik: ["Pengembangan karir"],
  tanggal: "2026-12-03",
  waktu: "Pagi",
};
function fixture(initial = [Array.from(SHEET_HEADERS)]) {
  const state = {
    rows: structuredClone(initial),
    busy: false,
    locked: false,
    locks: 0,
    releases: 0,
    failFlush: false,
  };
  const sheet = {
    getSheetId: () => 321,
    getMaxRows: () => 1000,
    insertRowsAfter() {},
    getLastRow: () => state.rows.length,
    getRange(row, col, count = 1, width = 1) {
      const range = {
        getValues: () =>
          Array.from({ length: count }, (_, i) =>
            Array.from(
              { length: width },
              (_, j) => state.rows[row + i - 1]?.[col + j - 1] ?? "",
            ),
          ),
        setNumberFormat: () => range,
        setValues(values) {
          values.forEach((values, i) => {
            state.rows[row + i - 1] ??= [];
            values.forEach(
              (value, j) => (state.rows[row + i - 1][col + j - 1] = value),
            );
          });
          return range;
        },
      };
      return range;
    },
    setFrozenRows() {},
  };
  const properties = {
    SPREADSHEET_ID: "test-sheet",
    SHEET_NAME: "Konseling",
    APPS_SCRIPT_SECRET: "test-secret",
  };
  const context = vm.createContext({
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: (key) => properties[key] }),
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (text) => ({
        text,
        setMimeType() {
          return this;
        },
      }),
    },
    SpreadsheetApp: {
      openById: (id) => {
        assert.equal(id, "test-sheet");
        return { getSheetByName: () => sheet, insertSheet: () => sheet };
      },
      flush: () => {
        if (state.failFlush) throw new Error("lost acknowledgement");
      },
    },
    LockService: {
      getScriptLock: () => ({
        tryLock() {
          state.locks++;
          if (state.busy) return false;
          state.locked = true;
          return true;
        },
        releaseLock() {
          state.locked = false;
          state.releases++;
        },
      }),
    },
  });
  vm.runInContext(code, context);
  const call = (overrides = {}) =>
    JSON.parse(
      context.doPost({
        postData: {
          contents: JSON.stringify({
            secret: "test-secret",
            eventId: "00000000-0000-4000-8000-000000000001",
            idKonseling: snapshot.kode,
            values: sheetValues(snapshot),
            ...overrides,
          }),
        },
      }).text,
    );
  return { state, context, call, properties };
}
test("public health check identifies deployed code without exposing properties or writing rows", () => {
  const f = fixture();
  const before = structuredClone(f.state.rows);
  const body = JSON.parse(f.context.doGet().text);
  assert.deepEqual(body, {
    ok: true,
    service: "konseling-sheet",
    version: "2026-12-02.2",
    acceptsPost: true,
  });
  assert.deepEqual(f.state.rows, before);
  assert.equal(f.state.locks, 0);
  assert.doesNotMatch(JSON.stringify(body), /test-secret|test-sheet/);
});

test("Apps Script and application agree on the exact 18 headers", () => {
  const f = fixture();
  assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(HEADERS)", f.context)),
    Array.from(SHEET_HEADERS),
  );
  assert.equal(f.call().ok, true);
  assert.equal(f.state.rows.length, 2);
  assert.deepEqual(
    Array.from({ length: 18 }, (_, index) => f.state.rows[1][index] ?? ""),
    [1, ...sheetValues(snapshot)],
  );
  assert.equal(f.state.rows[1][0], 1);
  assert.equal(f.state.locked, false);
  assert.equal(f.state.releases, 1);
});
test("duplicate deliveries preserve every manual cell and do not append", () => {
  const f = fixture();
  f.call();
  f.state.rows[1][8] = "Prioritas manual";
  f.state.rows[1][9] = "PIC manual";
  const before = structuredClone(f.state.rows);
  const result = f.call();
  assert.equal(result.duplicate, true);
  assert.deepEqual(f.state.rows, before);
});

test("authenticated inspection locates the actual row without writing or disclosing cell contents", () => {
  const f = fixture([
    Array.from(SHEET_HEADERS),
    ...Array.from({ length: 99 }, () => []),
    ["Prefilled value"],
  ]);
  f.state.rows[101] = [1, snapshot.kode, "Existing date", "Existing name"];
  const before = structuredClone(f.state.rows);
  const result = f.call({ action: "inspect" });
  assert.equal(result.found, true);
  assert.equal(result.row, 102);
  assert.equal(result.headersMatch, true);
  assert.match(result.url, /test-sheet\/edit#gid=321&range=A102:R102$/);
  assert.equal(result.sheetName, "Konseling");
  assert.deepEqual(f.state.rows, before);
  assert.doesNotMatch(JSON.stringify(result), /Test Name|test-secret/);
  const absent = f.call({ action: "inspect", idKonseling: "HC-999999" });
  assert.equal(absent.found, false);
  assert.equal(absent.row, null);
  assert.deepEqual(f.state.rows, before);
  assert.equal(
    f.call({ action: "inspect", secret: "wrong" }).error,
    "unauthorized",
  );
});

test("header checks accept visual whitespace differences without changing existing cells", () => {
  const headers = Array.from(SHEET_HEADERS);
  headers[0] = "\uFEFFNo";
  headers[4] = " Brand\u00A0 /  Unit ";
  headers[12] = "Perlu\nTindak Lanjut\u200B";
  const f = fixture([headers]);
  f.context.setupSheet();
  assert.deepEqual(f.state.rows[0], headers);
  assert.equal(f.call().ok, true);
});

test("setup fills an empty first row even when subsequent rows contain data", () => {
  const existing = [1, "HC-0011226", "Existing data"];
  const f = fixture([Array(18).fill(""), existing]);
  f.context.setupSheet();
  assert.deepEqual(f.state.rows[0], Array.from(SHEET_HEADERS));
  assert.deepEqual(f.state.rows[1], existing);
  f.context.setupSheet();
  assert.equal(f.state.rows.length, 2);
  assert.deepEqual(f.state.rows[1], existing);
});

test("setup errors identify the wrong header cell and never replace data", () => {
  const headers = Array.from(SHEET_HEADERS);
  headers[6] = "Kategori";
  const f = fixture([headers, [1, "HC-0011226", "Existing data"]]);
  const before = structuredClone(f.state.rows);
  assert.throws(
    () => f.context.setupSheet(),
    /Konseling.*A1:R1.*G1:.*Kategori Konseling.*Kategori/,
  );
  assert.deepEqual(f.state.rows, before);
  assert.equal(f.call().error, "header_mismatch");
});
test("wrong secrets, malformed payloads, wrong headers and lock contention never write", () => {
  const f = fixture();
  assert.equal(f.call({ secret: "wrong" }).error, "unauthorized");
  assert.equal(f.state.locks, 0);
  assert.equal(f.call({ values: [] }).error, "invalid_payload");
  assert.equal(
    f.call({
      values: sheetValues(snapshot).map((v, i) => (i === 10 ? "Selesai" : v)),
    }).error,
    "invalid_payload",
  );
  f.state.rows[0][1] = "Wrong header";
  assert.equal(f.call().error, "header_mismatch");
  assert.equal(f.state.rows.length, 1);
  assert.equal(f.state.locked, false);
  f.state.busy = true;
  assert.equal(f.call().error, "busy");
  assert.equal(f.state.rows.length, 1);
});
test("formula-like input stays literal and numbering follows existing rows", () => {
  const prior = [5, "HC-0001226", ...Array(16).fill("")];
  const f = fixture([Array.from(SHEET_HEADERS), prior]);
  const values = sheetValues(snapshot);
  values[2] = ' =IMPORTXML("https://example.test","//a")';
  assert.equal(f.call({ values }).ok, true);
  assert.equal(f.state.rows[2][0], 6);
  assert.ok(f.state.rows[2][3].startsWith("' =IMPORTXML"));
});

test("new submissions fill the first unused identity row and preserve prepared manual cells", () => {
  const prepared = Array(18).fill("");
  prepared[0] = 100;
  prepared[6] = "Kategori bawaan";
  prepared[7] = "Internal";
  prepared[8] = "Normal";
  prepared[9] = "PIC manual";
  prepared[12] = "Tidak";
  prepared[17] = "Formula indikator";
  const old = [4, "HC-0001226", "Tanggal lama", "Nama lama"];
  const f = fixture([
    Array.from(SHEET_HEADERS),
    prepared,
    old,
    ...Array.from({ length: 50 }, () => structuredClone(prepared)),
  ]);
  const beforeOld = structuredClone(f.state.rows[2]);
  assert.equal(f.call().ok, true);
  assert.equal(f.state.rows[1][0], 5);
  assert.equal(f.state.rows[1][1], snapshot.kode);
  assert.equal(f.state.rows[1][7], "Internal");
  assert.equal(f.state.rows[1][8], "Normal");
  assert.equal(f.state.rows[1][9], "PIC manual");
  assert.equal(f.state.rows[1][12], "Tidak");
  assert.equal(f.state.rows[1][17], "Formula indikator");
  assert.deepEqual(f.state.rows[2], beforeOld);
  assert.equal(f.state.rows.length, 53);
  assert.equal(f.call().duplicate, true);
});

test("partially entered employee identities are never overwritten", () => {
  const nameOnly = [1, "", "", "Nama manual"];
  const dateOnly = [2, "", "Tanggal manual", ""];
  const f = fixture([
    Array.from(SHEET_HEADERS),
    nameOnly,
    dateOnly,
    Array(18).fill(""),
  ]);
  assert.equal(f.call().ok, true);
  assert.deepEqual(f.state.rows[1], nameOnly);
  assert.deepEqual(f.state.rows[2], dateOnly);
  assert.equal(f.state.rows[3][1], snapshot.kode);
  assert.equal(f.state.rows[3][0], 3);
});
test("a write with a lost acknowledgement can be retried without duplication", () => {
  const f = fixture();
  f.state.failFlush = true;
  assert.equal(f.call().error, "write_failed");
  assert.equal(f.state.rows.length, 2);
  f.state.failFlush = false;
  assert.equal(f.call().duplicate, true);
  assert.equal(f.state.rows.length, 2);
});
test("setup creates only empty headers and refuses to overwrite existing ones", () => {
  const empty = fixture([]);
  empty.context.setupSheet();
  assert.deepEqual(
    JSON.parse(JSON.stringify(empty.state.rows[0])),
    Array.from(SHEET_HEADERS),
  );
  const existing = fixture([["Existing content"]]);
  assert.throws(() => existing.context.setupSheet(), /Header tidak sesuai/);
  assert.equal(existing.state.rows[0][0], "Existing content");
});
