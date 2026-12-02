import "server-only";
import { createClient } from "@supabase/supabase-js";
import {
  deliverToSheets,
  sheetsRepository,
  type SheetResult,
} from "@konseling/domain/sheets";

export async function dispatchSheet(id: string): Promise<SheetResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret)
    return {
      status: "unavailable",
      message: "Konfigurasi server untuk pengiriman spreadsheet belum lengkap.",
    };
  try {
    const client = createClient(url, secret, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return await deliverToSheets(sheetsRepository(client), id, {
      url: process.env.APPS_SCRIPT_URL,
      secret: process.env.APPS_SCRIPT_SECRET,
    });
  } catch {
    return {
      status: "unavailable",
      message: "Layanan pengiriman spreadsheet belum tersedia.",
    };
  }
}
