import { test } from "node:test";
import assert from "node:assert/strict";
import { hasSameOrigin } from "./origin.ts";
const tunnel = "https://jvlthvxr-3001.asse.devtunnels.ms";
const check = (origin, config, headers = {}) =>
  hasSameOrigin(
    new Request("http://localhost:3001/api/login", {
      headers: { ...(origin ? { origin } : {}), ...headers },
    }),
    config,
  );
test("accepts direct local requests and explicit public origins", () => {
  assert.equal(check("http://localhost:3001"), true);
  assert.equal(check(tunnel, tunnel), true);
  assert.equal(check(tunnel, tunnel + "/"), true);
  assert.equal(check("http://localhost:3001", tunnel), true);
});
test("rejects foreign origins and does not trust forwarded headers", () => {
  for (const origin of [
    undefined,
    "null",
    "https://evil.example",
    tunnel + ".evil.example",
    tunnel + "/path",
  ])
    assert.equal(check(origin, tunnel), false);
  assert.equal(
    check(tunnel, undefined, {
      host: "jvlthvxr-3001.asse.devtunnels.ms",
      "x-forwarded-host": "jvlthvxr-3001.asse.devtunnels.ms",
      "x-forwarded-proto": "https",
    }),
    false,
  );
});
test("accepts an explicitly allowed internal origin rewritten by a tunnel", () => {
  const request = new Request("https://localhost:3001/api/login", {
    headers: { origin: "http://localhost:3001" },
  });
  assert.equal(hasSameOrigin(request, tunnel), false);
  assert.equal(hasSameOrigin(request, tunnel, "http://localhost:3001"), true);
  assert.equal(
    hasSameOrigin(
      new Request("https://localhost:3001/api/login", {
        headers: { origin: "https://evil.example" },
      }),
      tunnel,
      "http://localhost:3001",
    ),
    false,
  );
  assert.equal(
    hasSameOrigin(request, tunnel, "http://localhost:3001.evil.example"),
    false,
  );
});
test("rejects malformed public origin configurations", () => {
  for (const config of [
    tunnel + "/path",
    tunnel + "?foo=bar",
    "https://user:pass@jvlthvxr-3001.asse.devtunnels.ms",
    "javascript:alert(1)",
    "invalid",
    tunnel + ", https://evil.example",
  ])
    assert.equal(check(tunnel, config), false);
});
