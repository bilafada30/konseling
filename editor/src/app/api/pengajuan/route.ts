import { requireEditor, AccessError } from "@/lib/supabase";
import { checkOrigin, failure, readBody } from "@/lib/http";
import {
  STATUS,
  uuid,
  validatePengajuan,
  validateSesi,
} from "@konseling/domain";
import { NextResponse } from "next/server";
import { dispatchSheet } from "@/lib/sheets";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const { client } = await requireEditor();
    const cases = [];
    for (let start = 0; ; start += 500) {
      const { data, error } = await client
        .from("pengajuan")
        .select("*, riwayat:sesi(*)")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(start, start + 499);
      if (error)
        throw new AccessError(503, "Data pengajuan belum dapat dimuat.");
      const { data: delivery, error: deliveryError } = await client.rpc(
        "get_sheet_delivery",
        { p_ids: data.map((d) => d.id) },
      );
      const statuses = new Map(
        (delivery ?? []).map((row: { pengajuan_id: string }) => [
          row.pengajuan_id,
          row,
        ]),
      );
      cases.push(
        ...data.map((d) => ({
          ...d,
          sheet_delivery: deliveryError
            ? {
                status: "unavailable",
                attempts: 0,
                attempted_at: null,
                sent_at: null,
                last_error: null,
                lease_until: null,
              }
            : (statuses.get(d.id) ?? null),
        })),
      );
      if (data.length < 500) break;
    }
    return NextResponse.json(cases, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { client } = await requireEditor();
    const body = await readBody(request);
    let result;
    if (body.action === "create") {
      const errors = validatePengajuan(body.data, false);
      if (Object.keys(errors).length)
        return NextResponse.json(
          { error: "Periksa isian pengajuan.", errors },
          { status: 400 },
        );
      result = await client.rpc("submit_pengajuan", {
        p_data: body.data,
        p_employee: false,
      });
    } else {
      if (!uuid(body.id))
        throw new AccessError(400, "ID pengajuan tidak valid.");
      if (body.action === "session") {
        const errors = validateSesi(body.data);
        if (Object.keys(errors).length)
          return NextResponse.json(
            { error: "Periksa isian catatan sesi.", errors },
            { status: 400 },
          );
        result = await client.rpc("add_sesi", {
          p_id: body.id,
          p_data: body.data,
        });
      } else if (body.action === "status" && STATUS.includes(body.status)) {
        result = await client.rpc("set_status", {
          p_id: body.id,
          p_status: body.status,
        });
      } else if (body.action === "delete") {
        result = await client.rpc("delete_pengajuan", { p_id: body.id });
      } else throw new AccessError(400, "Tindakan tidak valid.");
    }
    if (result.error)
      throw new AccessError(
        result.error.code === "23505" ? 409 : 503,
        result.error.code === "23505"
          ? "Identitas pengiriman sudah digunakan untuk isi berbeda. Muat ulang untuk memulai isian baru."
          : "Perubahan belum dapat disimpan. Coba lagi.",
      );
    if (body.action === "create") await dispatchSheet(result.data.id);
    return NextResponse.json(
      { ok: true, data: result.data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
