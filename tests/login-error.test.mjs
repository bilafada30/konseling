import { test } from "node:test";
import assert from "node:assert/strict";
import { loginError } from "../editor/src/lib/login-error.ts";

test("only invalid credentials are reported as wrong email/password", () => {
  assert.equal(
    loginError({ code: "invalid_credentials", status: 400 }).status,
    401,
  );
  for (const error of [
    { status: 401 },
    { status: 403 },
    { status: 500 },
    { status: 0 },
    {},
  ]) {
    const result = loginError(error);
    assert.equal(result.status, 503);
    assert.doesNotMatch(result.message, /Email atau password salah/);
  }
});
test("unconfirmed email, disabled accounts and rate limits have actionable errors", () => {
  assert.deepEqual(
    [
      loginError({ code: "email_not_confirmed" }).status,
      loginError({ code: "user_banned" }).status,
      loginError({ status: 429 }).status,
      loginError({ code: "email_provider_disabled" }).status,
    ],
    [403, 403, 429, 503],
  );
  assert.match(
    loginError({ code: "email_not_confirmed" }).message,
    /belum dikonfirmasi/,
  );
});
