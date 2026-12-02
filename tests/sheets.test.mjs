import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deliverToSheets,
  sheetValues,
  SHEET_HEADERS,
} from "../shared/sheets.ts";

const snapshot = {
  kode: "HC-0011226",
  created_at: "2026-12-01T17:30:00Z",
  nama: "Test Employee",
  brand: "Selkop",
  jabatan: "Crew Outlet",
  topik: ["Pengembangan karir", "Lainnya"],
  tanggal: "2026-12-03",
  waktu: "Pagi",
};
const config = {
  url: "https://script.google.com/macros/s/test/exec",
  secret: "test-secret",
};
const claimed = {
  state: "claimed",
  event_id: "00000000-0000-4000-8000-000000000001",
  lease_id: "00000000-0000-4000-8000-000000000002",
  payload: snapshot,
};
function repo(state = claimed) {
  const finishes = [];
  return {
    finishes,
    claim: async () => state,
    finish: async (...args) => {
      finishes.push(args);
      return true;
    },
  };
}
test("maps the initial snapshot into 18 columns with WITA and manual cells left empty", () => {
  const values = sheetValues(snapshot);
  assert.equal(values.length + 1, SHEET_HEADERS.length);
  assert.equal(values[0], snapshot.kode);
  assert.match(values[1], /2 Desember 2026 pukul 01.30 WITA/);
  assert.equal(values[5], "Pengembangan karir; Lainnya");
  assert.match(values[9], /3 Desember 2026, Pagi \(permintaan\)/);
  assert.equal(values[10], "Baru");
  for (const index of [6, 7, 8, 11, 12, 13, 14, 15, 16])
    assert.equal(values[index], "");
  assert.equal(sheetValues({ ...snapshot, tanggal: null })[9], "");
});
test("does not claim or send with missing or invalid configuration", async () => {
  const r = {
    claim: async () => {
      throw new Error("must not claim");
    },
    finish: async () => {
      throw new Error("must not finish");
    },
  };
  const send = async () => {
    throw new Error("must not send");
  };
  for (const c of [
    {},
    { ...config, url: "https://evil.example/exec" },
    { ...config, url: "http://script.google.com/macros/s/test/exec" },
  ])
    assert.equal(
      (await deliverToSheets(r, "id", c, send)).status,
      "unavailable",
    );
});
test("skips completed, busy and old cases without a request", async () => {
  for (const state of ["sent", "processing", "not_queued"]) {
    const r = repo({ state });
    assert.equal(
      (
        await deliverToSheets(r, "id", config, async () => {
          throw new Error("unexpected send");
        })
      ).status,
      state,
    );
    assert.equal(r.finishes.length, 0);
  }
});
test("accepts a matching acknowledgement and duplicate acknowledgement", async () => {
  for (const duplicate of [false, true]) {
    const r = repo();
    const result = await deliverToSheets(
      r,
      "id",
      config,
      async (url, options) => {
        assert.equal(url, config.url);
        const body = JSON.parse(options.body);
        assert.equal(body.secret, config.secret);
        assert.equal(body.idKonseling, snapshot.kode);
        assert.equal(body.values.length, 17);
        assert.ok(options.signal);
        return Response.json({
          ok: true,
          idKonseling: snapshot.kode,
          duplicate,
        });
      },
    );
    assert.equal(result.status, "sent");
    assert.deepEqual(r.finishes[0], ["id", claimed.lease_id, true, null]);
  }
});
test("HTTP 200 alone, mismatching IDs, malformed JSON and lost responses do not mark sent", async () => {
  const responses = [
    async () => Response.json({ ok: false, error: "header_mismatch" }),
    async () => Response.json({ ok: true, idKonseling: "HC-other" }),
    async () => new Response("<html>Login</html>"),
    async () => {
      throw new DOMException("Timed out", "TimeoutError");
    },
  ];
  for (const send of responses) {
    const r = repo();
    const result = await deliverToSheets(r, "id", config, send);
    assert.equal(result.status, "failed");
    assert.equal(r.finishes[0][2], false);
    assert.doesNotMatch(r.finishes[0][3], /test-secret|<html>|HC-other/);
  }
});
test("an unavailable finish can be retried after its lease without claiming success", async () => {
  const r = repo();
  r.finish = async () => {
    throw new Error("connection lost");
  };
  assert.equal(
    (
      await deliverToSheets(r, "id", config, async () =>
        Response.json({ ok: true, idKonseling: snapshot.kode }),
      )
    ).status,
    "processing",
  );
});

test("Google login responses and invalid deployments have actionable errors without leaking HTML", async () => {
  const loginRedirect = new Response("<html>Private login page</html>");
  Object.defineProperty(loginRedirect, "url", {
    value: "https://accounts.google.com/ServiceLogin",
  });
  for (const [response, expected] of [
    [
      new Response("<html>Private login</html>", { status: 401 }),
      /meminta login Google/,
    ],
    [
      new Response("<html>Forbidden</html>", { status: 403 }),
      /meminta login Google/,
    ],
    [loginRedirect, /meminta login Google/],
    [new Response("<html>Missing</html>", { status: 404 }), /tidak ditemukan/],
    [new Response("<html>Script error</html>"), /non-JSON/],
    [
      new Response("<html>Fungsi skrip tidak ditemukan: doPost</html>"),
      /URL APPS_SCRIPT_URL tidak menemukan doPost/,
    ],
    [
      new Response("<html>Script function not found: doPost</html>"),
      /Perbarui deployment ke versi terbaru/,
    ],
    [Response.json({ error: "outage" }, { status: 503 }), /HTTP 503/],
  ]) {
    const r = repo();
    const result = await deliverToSheets(r, "id", config, async () => response);
    assert.equal(result.status, "failed");
    assert.match(result.message, expected);
    assert.doesNotMatch(result.message, /<html>|test-secret/);
    assert.equal(r.finishes[0][2], false);
  }
});

test("network errors and actual timeouts are reported separately", async () => {
  for (const [error, expected] of [
    [new DOMException("Deadline", "TimeoutError"), /batas waktu 10 detik/],
    [new TypeError("fetch failed"), /Koneksi.*tidak dapat dibuka/],
  ]) {
    const result = await deliverToSheets(repo(), "id", config, async () => {
      throw error;
    });
    assert.equal(result.status, "failed");
    assert.match(result.message, expected);
  }
});
