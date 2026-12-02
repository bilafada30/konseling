import { NextResponse } from "next/server";
import { requireEditor, AccessError } from "@/lib/supabase";
import { checkOrigin, failure, readBody } from "@/lib/http";
import { dispatchSheet } from "@/lib/sheets";
import { uuid } from "@konseling/domain";
import { inspectSheet } from "@/lib/inspect-sheet";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { client } = await requireEditor();
    const { id, action } = await readBody(request);
    if (!uuid(id)) throw new AccessError(400, "ID pengajuan tidak valid.");
    if (action === "inspect") {
      const { data: record, error: recordError } = await client
        .from("pengajuan")
        .select("kode")
        .eq("id", id)
        .maybeSingle();
      if (recordError)
        throw new AccessError(503, "Pengajuan belum dapat diperiksa.");
      if (!record) throw new AccessError(404, "Pengajuan tidak ditemukan.");
      try {
        return NextResponse.json(await inspectSheet(record.kode), {
          headers: { "Cache-Control": "no-store" },
        });
      } catch (error) {
        throw new AccessError(
          502,
          error instanceof Error &&
            (error.name === "TimeoutError" || error.name === "AbortError")
            ? "Pemeriksaan Apps Script melewati batas waktu. Coba lagi."
            : error instanceof Error
              ? error.message
              : "Pemeriksaan spreadsheet gagal.",
        );
      }
    }
    const { data, error } = await client.rpc("get_sheet_delivery", {
      p_ids: [id],
    });
    if (error)
      throw new AccessError(
        503,
        "Antrean spreadsheet belum tersedia. Periksa migrasi database.",
      );
    if (!data?.length)
      throw new AccessError(
        404,
        "Pengajuan ini tidak memiliki antrean pengiriman spreadsheet.",
      );
    if (data[0].status === "sent")
      return NextResponse.json({
        status: "sent",
        message: "Pengajuan sudah terkirim ke spreadsheet.",
      });
    const result = await dispatchSheet(id);
    return NextResponse.json(result, {
      status:
        result.status === "sent"
          ? 200
          : result.status === "processing"
            ? 409
            : result.status === "not_queued"
              ? 404
              : result.status === "failed"
                ? 502
                : 503,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return failure(error);
  }
}
