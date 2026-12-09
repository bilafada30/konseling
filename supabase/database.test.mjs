import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";

test("migration enforces roles, idempotency, transaction rollback, codes and cascade deletion", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claim.role',true) $$;
      grant usage on schema auth to anon,authenticated,service_role;
      grant execute on function auth.uid(),auth.role() to anon,authenticated,service_role;`);
    await db.exec(
      await readFile(
        new URL("./migrations/202612010001_konseling.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "./migrations/202612020001_single_followup.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "./migrations/202612050001_realtime_pengajuan.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const editor = randomUUID(),
      outsider = randomUUID();
    await db.query("insert into auth.users values ($1),($2)", [
      editor,
      outsider,
    ]);
    await db.query("insert into public.editors(user_id) values ($1)", [editor]);
    const login = async (role, uid = "") => {
      await db.exec("reset role");
      await db.query(
        "select set_config('request.jwt.claim.role',$1,false),set_config('request.jwt.claim.sub',$2,false)",
        [role, uid],
      );
      await db.exec(`set role ${role}`);
    };
    const input = {
      request_id: randomUUID(),
      nama: "Database Test",
      wa: "081234567890",
      brand: "Selkop",
      jabatan: "Crew Outlet",
      topik: ["Pengembangan karir"],
      ringkasan: "Pengujian database lokal",
      harapan: "Langkah yang jelas",
      tanggal: "2099-12-02",
      waktu: "Pagi",
      setuju: true,
    };
    await login("anon");
    await assert.rejects(db.query("select * from public.pengajuan"));
    await assert.rejects(
      db.query("select public.submit_pengajuan($1::jsonb,true)", [
        JSON.stringify(input),
      ]),
    );
    await login("authenticated", outsider);
    assert.equal(
      (await db.query("select * from public.pengajuan")).rows.length,
      0,
    );
    await assert.rejects(
      db.query("select public.submit_pengajuan($1::jsonb,false)", [
        JSON.stringify(input),
      ]),
    );
    await login("service_role");
    const create = async (data) =>
      (
        await db.query(
          "select public.submit_pengajuan($1::jsonb,true) as result",
          [JSON.stringify(data)],
        )
      ).rows[0].result;
    await assert.rejects(create({ ...input, setuju: false }));
    const result = await create(input);
    assert.deepEqual(await create(input), result);
    await assert.rejects(create({ ...input, nama: "Different Content" }));
    await db.exec("reset role");
    const stored = (
      await db.query("select * from public.pengajuan where id=$1", [result.id])
    ).rows[0];
    assert.ok(stored.consent_at);
    assert.equal(stored.consent_version, "2026-12-01");
    assert.equal(stored.status, "Baru");
    await db.exec("select setval('public.pengajuan_sequence',999)");
    await login("service_role");
    assert.match(
      (await create({ ...input, request_id: randomUUID() })).kode,
      /^HC-1000\d{4}$/,
    );
    await login("authenticated", outsider);
    assert.equal(
      (await db.query("select * from public.pengajuan")).rows.length,
      0,
    );
    for (const sql of [
      "select public.set_status($1,'Selesai')",
      "select public.delete_pengajuan($1)",
    ])
      await assert.rejects(db.query(sql, [result.id]));
    await login("authenticated", editor);
    assert.equal(
      (await db.query("select * from public.pengajuan")).rows.length,
      2,
    );
    await assert.rejects(
      db.query("update public.pengajuan set status='Selesai'"),
    );
    const session = {
      request_id: randomUUID(),
      tgl: "2026-12-02",
      konselor: "Tim TA",
      jenis: "Pertama",
      jenisDesk: "",
      catatan: [{ k: "Permasalahan utama", teks: "Catatan pengujian sesi" }],
      tl: ["Memerlukan rujukan atau penanganan khusus"],
      rujukDetail: "",
      next: "",
    };
    const add = async (data) =>
      (
        await db.query("select public.add_sesi($1,$2::jsonb) as id", [
          result.id,
          JSON.stringify(data),
        ])
      ).rows[0].id;
    await assert.rejects(
      add({
        ...session,
        tl: [...session.tl, "Memerlukan sesi konseling lanjutan"],
      }),
    );
    assert.equal(
      (
        await db.query("select status from public.pengajuan where id=$1", [
          result.id,
        ])
      ).rows[0].status,
      "Baru",
    );
    assert.equal((await db.query("select * from public.sesi")).rows.length, 0);
    const sessionId = await add(session);
    assert.equal(await add(session), sessionId);
    assert.equal(
      (
        await db.query("select status from public.pengajuan where id=$1", [
          result.id,
        ])
      ).rows[0].status,
      "Dirujuk",
    );
    await assert.rejects(add({ ...session, konselor: "Different Counselor" }));
    await db.query("select public.set_status($1,'Dijadwalkan')", [result.id]);
    await db.query("select public.delete_pengajuan($1)", [result.id]);
    assert.equal((await db.query("select * from public.sesi")).rows.length, 0);
  } finally {
    await db.close();
  }
});
