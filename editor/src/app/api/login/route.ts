import { serverClient, AccessError } from "@/lib/supabase";
import { checkOrigin, failure, readBody } from "@/lib/http";
import { NextResponse } from "next/server";
import { loginError } from "@/lib/login-error";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { email, password } = await readBody(request);
    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      email.length > 254 ||
      password.length > 1024 ||
      !email.trim() ||
      !password
    )
      throw new AccessError(400, "Isi email dan password.");
    const client = await serverClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      const failure = loginError(error);
      throw new AccessError(failure.status, failure.message, failure.code);
    }
    if (!data.user)
      throw new AccessError(
        503,
        "Layanan login tidak mengembalikan akun. Coba lagi.",
        "auth_unavailable",
      );
    const { data: membership, error: membershipError } = await client
      .from("editors")
      .select("user_id")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (membershipError || !membership) {
      await client.auth.signOut();
      throw new AccessError(
        membershipError ? 503 : 403,
        membershipError
          ? "Hak akses belum dapat diperiksa."
          : "Akun ini tidak memiliki akses Editor TA.",
      );
    }
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
