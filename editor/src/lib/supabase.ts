import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export class AccessError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}
export async function serverClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key)
    throw new AccessError(
      503,
      "Supabase belum dikonfigurasi. Lengkapi variabel lingkungan aplikasi editor.",
    );
  const jar = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        try {
          values.forEach(({ name, value, options }) =>
            jar.set(name, value, options),
          );
        } catch {
          /* Server Components are read-only; proxy.ts refreshes their cookies. */
        }
      },
    },
  });
}
export async function requireEditor() {
  const client = await serverClient();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) throw new AccessError(401, "Silakan masuk kembali.");
  const { data, error: membershipError } = await client
    .from("editors")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (membershipError)
    throw new AccessError(503, "Hak akses belum dapat diperiksa. Coba lagi.");
  if (!data)
    throw new AccessError(403, "Akun ini tidak memiliki akses Editor TA.");
  return { client, user };
}
