import { serverClient, AccessError } from "@/lib/supabase";
import { checkOrigin, failure } from "@/lib/http";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const client = await serverClient();
    const { error } = await client.auth.signOut();
    if (error) throw new AccessError(503, "Belum berhasil keluar. Coba lagi.");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
