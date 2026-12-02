import { NextResponse } from "next/server";
import { AccessError } from "./supabase";
import { hasSameOrigin } from "@konseling/domain/origin";

export function checkOrigin(request: Request) {
  if (
    !hasSameOrigin(request, process.env.APP_ORIGIN, process.env.ALLOWED_ORIGINS)
  ) {
    throw new AccessError(
      403,
      "Origin permintaan tidak sesuai dengan alamat aplikasi.",
      "origin_not_allowed",
    );
  }
}
export function failure(error: unknown) {
  return NextResponse.json(
    {
      error:
        error instanceof AccessError
          ? error.message
          : "Layanan belum dapat diakses. Coba lagi.",
      ...(error instanceof AccessError && error.code
        ? { code: error.code }
        : {}),
    },
    {
      status: error instanceof AccessError ? error.status : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
export async function readBody(request: Request) {
  const text = await request.text();
  if (text.length > 20000) throw new AccessError(413, "Data terlalu besar.");
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error();
    return body;
  } catch {
    throw new AccessError(400, "Data permintaan tidak valid.");
  }
}
