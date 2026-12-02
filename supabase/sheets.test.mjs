import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

test("sheet outbox snapshots only new cases and protects claims, status and payload", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create schema auth;create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
      grant usage on schema auth to anon,authenticated,service_role;
      grant execute on function auth.uid(),auth.role() to anon,authenticated,service_role;`);
    const migrate = async (name) =>
      db.exec(
        await readFile(
          new URL(`./migrations/${name}`, import.meta.url),
          "utf8",
        ),
      );
    await migrate("202612010001_konseling.sql");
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
      nama: "Sheet test",
      wa: "081234567890",
      brand: "Selkop",
      jabatan: "Crew Outlet",
      topik: ["Pengembangan karir"],
      ringkasan: "Private summary",
      harapan: "Private expectation",
      tanggal: "2099-12-02",
      waktu: "Pagi",
      setuju: true,
    };
    const create = async (body = input, employee = true) =>
      (
        await db.query(
          "select public.submit_pengajuan($1::jsonb,$2) as value",
          [JSON.stringify(body), employee],
        )
      ).rows[0].value;
    await login("service_role");
    const legacy = await create();
    await db.exec("reset role");
    await migrate("202612010002_sheets_outbox.sql");
    assert.equal(
      (await db.query("select * from public.sheets_outbox")).rows.length,
      0,
    );
    await login("service_role");
    assert.equal((await create()).id, legacy.id);
    const fresh = await create({ ...input, request_id: randomUUID() });
    await login("authenticated", editor);
    const manual = await create(
      {
        ...input,
        request_id: randomUUID(),
        tanggal: "",
        wa: "",
        ringkasan: "",
        harapan: "",
      },
      false,
    );
    const statuses = (
      await db.query("select * from public.get_sheet_delivery($1::uuid[])", [
        [fresh.id, manual.id, legacy.id],
      ])
    ).rows;
    assert.equal(statuses.length, 2);
    assert.equal(statuses[0].status, "pending");
    assert.equal("payload" in statuses[0], false);
    await assert.rejects(db.query("select payload from public.sheets_outbox"));
    await assert.rejects(
      db.query("select public.claim_sheet_delivery($1)", [fresh.id]),
    );
    await login("authenticated", outsider);
    await assert.rejects(
      db.query("select * from public.get_sheet_delivery($1::uuid[])", [
        [fresh.id],
      ]),
    );
    await login("anon");
    await assert.rejects(db.query("select * from public.sheets_outbox"));
    await assert.rejects(
      db.query("select public.claim_sheet_delivery($1)", [fresh.id]),
    );
    await login("service_role");
    const claim = async (id) =>
      (await db.query("select public.claim_sheet_delivery($1) as value", [id]))
        .rows[0].value;
    const finish = async (id, lease, success, error = null) =>
      (
        await db.query(
          "select public.finish_sheet_delivery($1,$2,$3,$4) as value",
          [id, lease, success, error],
        )
      ).rows[0].value;
    assert.equal((await claim(legacy.id)).state, "not_queued");
    const first = await claim(fresh.id);
    assert.equal(first.state, "claimed");
    assert.equal(first.payload.nama, input.nama);
    assert.equal("wa" in first.payload, false);
    assert.equal("ringkasan" in first.payload, false);
    assert.equal((await claim(fresh.id)).state, "processing");
    assert.equal(await finish(fresh.id, randomUUID(), true), false);
    assert.equal(
      await finish(fresh.id, first.lease_id, false, "Failed to connect"),
      true,
    );
    const second = await claim(fresh.id);
    assert.notEqual(second.lease_id, first.lease_id);
    assert.equal(second.event_id, first.event_id);
    assert.equal(await finish(fresh.id, first.lease_id, true), false);
    assert.equal(await finish(fresh.id, second.lease_id, true), true);
    assert.equal((await claim(fresh.id)).state, "sent");
    const abandoned = await claim(manual.id);
    await db.exec("reset role");
    await db.query(
      "update public.sheets_outbox set lease_until=now()-interval '1 second' where pengajuan_id=$1",
      [manual.id],
    );
    await login("service_role");
    const reclaimed = await claim(manual.id);
    assert.notEqual(reclaimed.lease_id, abandoned.lease_id);
    await login("authenticated", editor);
    await db.query("select public.set_status($1,'Selesai')", [fresh.id]);
    const updated = (
      await db.query("select * from public.get_sheet_delivery($1::uuid[])", [
        [fresh.id],
      ])
    ).rows[0];
    assert.equal(updated.status, "sent");
    assert.equal(updated.attempts, 2);
    await db.exec("reset role");
    const snapshot = (
      await db.query(
        "select payload from public.sheets_outbox where pengajuan_id=$1",
        [fresh.id],
      )
    ).rows[0].payload;
    assert.deepEqual(snapshot, first.payload);
    const count = (
      await db.query("select count(*)::int as n from public.sheets_outbox")
    ).rows[0].n;
    await login("service_role");
    await assert.rejects(
      create({ ...input, request_id: randomUUID(), brand: "Unknown" }),
    );
    await db.exec("reset role");
    assert.equal(
      (await db.query("select count(*)::int as n from public.sheets_outbox"))
        .rows[0].n,
      count,
    );
    await login("authenticated", editor);
    await db.query("select public.delete_pengajuan($1)", [manual.id]);
    await login("service_role");
    assert.equal((await claim(manual.id)).state, "not_queued");
    assert.equal(await finish(manual.id, reclaimed.lease_id, true), false);
  } finally {
    await db.close();
  }
});
