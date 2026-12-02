import vm from "node:vm";
import { readFile } from "node:fs/promises";

export async function appsScriptService() {
  const rows = [];
  let mode = "accept";
  const sheet = {
    getSheetId: () => 321,
    getMaxRows: () => 1000,
    insertRowsAfter() {},
    getLastRow: () => rows.length,
    getRange(row, col, count = 1, width = 1) {
      const range = {
        getValues: () =>
          Array.from({ length: count }, (_, i) =>
            Array.from(
              { length: width },
              (_, j) => rows[row + i - 1]?.[col + j - 1] ?? "",
            ),
          ),
        setNumberFormat: () => range,
        setValues(values) {
          values.forEach((values, i) => {
            rows[row + i - 1] ??= [];
            values.forEach((v, j) => (rows[row + i - 1][col + j - 1] = v));
          });
          return range;
        },
      };
      return range;
    },
    setFrozenRows() {},
  };
  const properties = {
    SPREADSHEET_ID: "local-test-sheet",
    SHEET_NAME: "Konseling",
    APPS_SCRIPT_SECRET: "local-apps-script-secret",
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
      openById: () => ({
        getSheetByName: () => sheet,
        insertSheet: () => sheet,
      }),
      flush() {},
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }),
    },
  });
  vm.runInContext(
    await readFile(
      new URL("../../apps-script/Code.gs", import.meta.url),
      "utf8",
    ),
    context,
  );
  context.setupSheet();
  return {
    setMode(value) {
      mode = value;
    },
    rows: () =>
      rows.map((row) =>
        Array.from({ length: 18 }, (_, index) => row[index] ?? ""),
      ),
    post(body) {
      return mode === "fail"
        ? { ok: false, error: "write_failed" }
        : JSON.parse(
            context.doPost({ postData: { contents: JSON.stringify(body) } })
              .text,
          );
    },
  };
}
