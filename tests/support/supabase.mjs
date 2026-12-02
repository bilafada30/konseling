// Local test transport only; production apps use their configured Supabase URL.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { appsScriptService } from "./apps-script.mjs";
const script = await appsScriptService();
const db = new PGlite();
const editor = "00000000-0000-4000-8000-000000000001",
  outsider = "00000000-0000-4000-8000-000000000002";
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
grant usage on schema auth to anon,authenticated,service_role;grant execute on function auth.uid(),auth.role() to anon,authenticated,service_role;`);
await db.exec(
  await readFile(
    new URL(
      "../../supabase/migrations/202612010001_konseling.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
await db.query("insert into auth.users values ($1),($2)", [editor, outsider]);
await db.query("insert into public.editors(user_id) values ($1)", [editor]);
await db.exec(
  await readFile(
    new URL(
      "../../supabase/migrations/202612010002_sheets_outbox.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
await db.exec(
  await readFile(
    new URL(
      "../../supabase/migrations/202612020001_single_followup.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
const user = (id) => ({
  id,
  aud: "authenticated",
  role: "authenticated",
  email: id === editor ? "editor@example.test" : "outsider@example.test",
  email_confirmed_at: new Date().toISOString(),
  created_at: new Date().toISOString(),
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
});
const token = (id) =>
  [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
      "base64url",
    ),
    Buffer.from(
      JSON.stringify({
        sub: id,
        aud: "authenticated",
        role: "authenticated",
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    ).toString("base64url"),
    "local-test-signature",
  ].join(".");
// Token signatures are fixed; expiration is read from the received token instead of regenerated.
function identity(req) {
  try {
    const value = (req.headers.authorization || "").replace(/^Bearer /, "");
    const payload = JSON.parse(
      Buffer.from(value.split(".")[1], "base64url").toString(),
    );
    return value.endsWith(".local-test-signature") &&
      [editor, outsider].includes(payload.sub)
      ? payload.sub
      : null;
  } catch {
    return null;
  }
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost:54329");
  let data = "";
  for await (const chunk of req) data += chunk;
  const body = data ? JSON.parse(data) : {};
  const send = (status, value) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  };
  try {
    if (url.pathname === "/health") return send(200, { ok: true });
    if (url.pathname === "/apps-script") return send(200, script.post(body));
    if (url.pathname === "/test/sheet-mode") {
      script.setMode(body.mode);
      return send(200, { ok: true });
    }
    if (url.pathname === "/test/sheet-rows") return send(200, script.rows());
    if (url.pathname === "/auth/v1/token") {
      if (body.email === "unconfirmed@example.test")
        return send(400, {
          msg: "Email not confirmed",
          error_code: "email_not_confirmed",
        });
      if (body.email === "unavailable@example.test")
        return send(503, {
          msg: "Auth unavailable",
          error_code: "unexpected_failure",
        });
      const id =
        body.email === "editor@example.test"
          ? editor
          : body.email === "outsider@example.test"
            ? outsider
            : null;
      if (!id || body.password !== "local-test-password")
        return send(400, {
          msg: "Invalid login credentials",
          error_code: "invalid_credentials",
        });
      return send(200, {
        access_token: token(id),
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: "local-refresh-" + id,
        user: user(id),
      });
    }
    if (url.pathname === "/auth/v1/user") {
      const id = identity(req);
      return id ? send(200, user(id)) : send(401, { msg: "Invalid token" });
    }
    if (url.pathname === "/auth/v1/logout") return send(200, {});
    const id = identity(req),
      role = id
        ? "authenticated"
        : req.headers.apikey === "local-service-secret"
          ? "service_role"
          : "anon";
    const result = await db.transaction(async (tx) => {
      await tx.query(
        "select set_config('request.jwt.claim.role',$1,true),set_config('request.jwt.claim.sub',$2,true)",
        [role, id ?? ""],
      );
      await tx.exec(`set local role ${role}`);
      if (url.pathname === "/rest/v1/editors")
        return (
          await tx.query(
            "select user_id from public.editors where user_id=$1",
            [url.searchParams.get("user_id")?.replace("eq.", "") ?? id],
          )
        ).rows;
      if (url.pathname === "/rest/v1/pengajuan")
        return (
          await tx.query(
            `select p.*,coalesce((select jsonb_agg(to_jsonb(s)) from public.sesi s where s.pengajuan_id=p.id),'[]'::jsonb) as riwayat from public.pengajuan p order by p.created_at desc,p.id desc limit $1 offset $2`,
            [
              Number(url.searchParams.get("limit") ?? 500),
              Number(url.searchParams.get("offset") ?? 0),
            ],
          )
        ).rows.map((row) => ({
          ...row,
          tanggal:
            row.tanggal instanceof Date
              ? row.tanggal.toISOString().slice(0, 10)
              : row.tanggal,
        }));
      const fn = url.pathname.split("/").pop();
      if (fn === "get_sheet_delivery")
        return (
          await tx.query(
            "select * from public.get_sheet_delivery($1::uuid[])",
            [body.p_ids],
          )
        ).rows;
      if (fn === "claim_sheet_delivery")
        return (
          await tx.query("select public.claim_sheet_delivery($1) as value", [
            body.p_id,
          ])
        ).rows[0].value;
      if (fn === "finish_sheet_delivery")
        return (
          await tx.query(
            "select public.finish_sheet_delivery($1,$2,$3,$4) as value",
            [body.p_id, body.p_lease, body.p_success, body.p_error],
          )
        ).rows[0].value;
      if (fn === "submit_pengajuan")
        return (
          await tx.query(
            "select public.submit_pengajuan($1::jsonb,$2) as value",
            [JSON.stringify(body.p_data), body.p_employee],
          )
        ).rows[0].value;
      if (fn === "add_sesi")
        return (
          await tx.query("select public.add_sesi($1,$2::jsonb) as value", [
            body.p_id,
            JSON.stringify(body.p_data),
          ])
        ).rows[0].value;
      if (fn === "set_status") {
        await tx.query("select public.set_status($1,$2)", [
          body.p_id,
          body.p_status,
        ]);
        return null;
      }
      if (fn === "delete_pengajuan") {
        await tx.query("select public.delete_pengajuan($1)", [body.p_id]);
        return null;
      }
      throw new Error("Unknown test endpoint");
    });
    return send(200, result);
  } catch (error) {
    return send(400, {
      message: error.message,
      code: error.code ?? "TEST_ERROR",
    });
  }
});
server.listen(54329, "127.0.0.1", () =>
  console.log("Local Supabase test transport ready"),
);
process.on("SIGTERM", () => server.close(() => db.close()));
