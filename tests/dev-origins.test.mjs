import { test } from "node:test";
import assert from "node:assert/strict";
import { developmentOrigins } from "../shared/dev-origins.mjs";

test("development origins use only explicit valid env hostnames", () => {
  assert.deepEqual(
    developmentOrigins({
      APP_ORIGIN: "https://jvlthvxr-3001.asse.devtunnels.ms/",
      ALLOWED_ORIGINS:
        "http://localhost:3001, https://jvlthvxr-3001.asse.devtunnels.ms",
    }),
    ["jvlthvxr-3001.asse.devtunnels.ms", "localhost"],
  );
  assert.deepEqual(developmentOrigins({}), []);
  for (const invalid of [
    "invalid",
    "https://example.test/path",
    "https://user:pass@example.test",
    "javascript:alert(1)",
    "https://example.test?key=value",
  ])
    assert.deepEqual(developmentOrigins({ APP_ORIGIN: invalid }), []);
});
