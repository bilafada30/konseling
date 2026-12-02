export function loginError(error: { code?: string; status?: number }) {
  if (error.code === "invalid_credentials")
    return {
      status: 401,
      code: "invalid_credentials",
      message:
        "Email atau password salah. Pastikan akun sudah dibuat di Supabase Authentication pada project ini.",
    };
  if (error.code === "email_not_confirmed")
    return {
      status: 403,
      code: "email_not_confirmed",
      message:
        "Email akun belum dikonfirmasi. Konfirmasi email terlebih dahulu atau hubungi admin Supabase.",
    };
  if (error.code === "user_banned")
    return {
      status: 403,
      code: "user_banned",
      message:
        "Akun ini dinonaktifkan. Hubungi admin untuk memeriksa akses akun.",
    };
  if (error.status === 429 || error.code === "over_request_rate_limit")
    return {
      status: 429,
      code: "login_rate_limited",
      message:
        "Terlalu banyak percobaan masuk. Tunggu beberapa saat lalu coba lagi.",
    };
  if (error.code === "email_provider_disabled")
    return {
      status: 503,
      code: "email_provider_disabled",
      message:
        "Login email belum diaktifkan pada project Supabase. Hubungi admin.",
    };
  if (error.status === 401 || error.status === 403)
    return {
      status: 503,
      code: "auth_configuration_error",
      message:
        "Konfigurasi layanan login ditolak. Periksa URL dan publishable key Supabase editor, lalu restart server.",
    };
  return {
    status: 503,
    code: "auth_unavailable",
    message:
      "Layanan login Supabase belum dapat diakses. Periksa koneksi lalu coba lagi.",
  };
}
