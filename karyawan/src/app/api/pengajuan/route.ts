import { createClient } from "@supabase/supabase-js";
import { validatePengajuan } from "@konseling/domain";
import { NextResponse } from "next/server";
import { hasSameOrigin } from "@konseling/domain/origin";
import { deliverToSheets, sheetsRepository } from "@konseling/domain/sheets";

export async function POST(request: Request) {
  if (
    !hasSameOrigin(request, process.env.APP_ORIGIN, process.env.ALLOWED_ORIGINS)
  )
    return NextResponse.json(
      { error: "Permintaan tidak diizinkan." },
      { status: 403 },
    );
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret)
    return NextResponse.json(
      { error: "Layanan pengajuan belum dikonfigurasi. Hubungi tim HC." },
      { status: 503 },
    );
  try {
    const body = await request.text();
    if (body.length > 16000)
      return NextResponse.json(
        { error: "Data pengajuan terlalu besar." },
        { status: 413 },
      );
    const data: unknown = JSON.parse(body);
    const errors = validatePengajuan(data);
    if (Object.keys(errors).length)
      return NextResponse.json(
        { error: "Periksa kembali isian pengajuan.", errors },
        { status: 400 },
      );
    const supabase = createClient(url, secret, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: result, error } = await supabase.rpc("submit_pengajuan", {
      p_data: data,
      p_employee: true,
    });
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "23505"
              ? "Pengiriman ini sudah digunakan. Muat ulang untuk membuat pengajuan berbeda."
              : "Pengajuan belum dapat disimpan. Coba lagi; isian kamu tetap tersedia.",
        },
        { status: error.code === "23505" ? 409 : 503 },
      );
    await deliverToSheets(sheetsRepository(supabase), result.id, {
      url: process.env.APPS_SCRIPT_URL,
      secret: process.env.APPS_SCRIPT_SECRET,
    });
    return NextResponse.json(
      { kode: result.kode },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Permintaan tidak dapat diproses. Periksa koneksi dan coba lagi.",
      },
      { status: 400 },
    );
  }
}
