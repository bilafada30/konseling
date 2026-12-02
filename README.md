# Konseling Kerja

Dua aplikasi Next.js dalam satu repository:

| Folder | Pengguna | Akses |
| --- | --- | --- |
| `karyawan` | Foodpeople | Formulir tanpa login |
| `editor` | Tim TA | Email/password dan keanggotaan editor |
| `shared` | Kedua aplikasi | Pilihan formulir, tipe, validasi |
| `supabase` | Database bersama | Migrasi dan pengujian PostgreSQL |

HTML asli dipertahankan sebagai referensi. Data lama di localStorage tidak diimpor. Aplikasi tidak lagi memakai bilah pemilih peran atau akun demo.

## Menjalankan lokal

Gunakan Node.js 22.15 atau lebih baru dan pnpm 10.33.0 melalui Corepack.

```powershell
corepack pnpm install
Copy-Item karyawan/.env.example karyawan/.env.local
Copy-Item editor/.env.example editor/.env.local
```

Isi kedua `.env.local` dengan konfigurasi project Supabase yang sama. Buka terminal terpisah:

```powershell
corepack pnpm dev:karyawan
corepack pnpm dev:editor
```

Karyawan: `http://localhost:3000`. Editor: `http://localhost:3001`. Tanpa environment, formulir tetap dapat dibuka dan menampilkan pesan ketika penyimpanan belum tersedia; editor tidak membuka data privat.

Untuk dev tunnel, `allowedDevOrigins` Next.js mengikuti hostname dari `APP_ORIGIN` dan `ALLOWED_ORIGINS`; restart dev server setelah mengubah konfigurasi. Jika ingin pengujian tunnel tanpa koneksi HMR/Fast Refresh, hentikan dev server aplikasi terkait lalu jalankan `corepack pnpm preview:editor` (port 3001) atau `corepack pnpm preview:karyawan` (port 3000). Perintah preview membangun dan menjalankan mode produksi lokal, sehingga perubahan kode memerlukan build ulang.

## Menyiapkan Supabase

1. Buat project Supabase kosong, kemudian jalankan seluruh file `supabase/migrations` berurutan berdasarkan nama di SQL Editor, atau gunakan `supabase db push` pada project yang sudah dihubungkan. Migrasi pertama membuat tabel, sequence, fungsi transaksi, serta RLS. Untuk project yang sudah berjalan, terapkan hanya migrasi yang belum dijalankan. Migrasi `202612020001_single_followup.sql` mengizinkan rujukan tanpa catatan tambahan dan membatasi sesi baru ke satu pilihan tindak lanjut; riwayat lama dipertahankan.
2. Pada Authentication → Providers → Email, nonaktifkan pendaftaran publik. Buat akun tim TA melalui Authentication → Users → Add user. Gunakan akun email/password yang sudah dikonfirmasi.
3. Ambil UUID pengguna tersebut dan tambahkan sebagai editor melalui SQL Editor:

```sql
insert into public.editors(user_id)
values ('GANTI-DENGAN-UUID-PENGGUNA');
```

4. Isi `NEXT_PUBLIC_SUPABASE_URL` pada kedua aplikasi. Isi publishable key pada editor dan secret key pada karyawan. Publishable key lama bernama `anon` juga dapat dipakai; untuk server, legacy `service_role` dapat dipakai sebagai nilai `SUPABASE_SECRET_KEY`. Secret tidak boleh memakai awalan `NEXT_PUBLIC_`.
5. Atur Site URL Supabase ke URL editor dan tambahkan URL editor lokal pada daftar redirect yang dibutuhkan. Login memakai email/password langsung, tanpa OAuth atau pendaftaran publik.

Keanggotaan editor dikelola melalui SQL/admin Supabase. Pengguna yang sekadar terdaftar di Auth tidak otomatis mendapat akses. Hapus baris `public.editors` untuk mencabut izin data.

Karyawan hanya mengirim ke API server aplikasi. Tabel tidak dapat dibaca oleh publik. Persetujuan disimpan bersama waktu dan versi `2026-12-01`; pengajuan manual editor tidak mencatat persetujuan atas nama karyawan. Riwayat sesi dan status kasus disimpan dalam satu transaksi. Request ID dipakai untuk mencegah penyimpanan ganda ketika pengiriman yang sama dicoba kembali.

## GitHub dan dua project Vercel

Untuk dev tunnel atau reverse proxy, isi `APP_ORIGIN` pada environment aplikasi dengan origin publik yang tepat, misalnya `https://nama-tunnel.asse.devtunnels.ms`, tanpa `/api/login` atau path lain. Editor dan karyawan memiliki nilai masing-masing. Restart dev server setelah mengubah environment. Origin URL request tetap diterima untuk akses lokal langsung; header proxy tidak dipakai untuk menambahkan izin origin.

Jika proxy juga menulis ulang header `Origin` ke alamat lokal, tambahkan alamat tersebut secara eksplisit melalui `ALLOWED_ORIGINS`, misalnya `ALLOWED_ORIGINS=http://localhost:3001` untuk editor. Beberapa origin tambahan dapat dipisahkan koma. Daftar ini mencocokkan origin secara utuh dan tidak menerima wildcard.

1. Push seluruh folder ini ke satu repository GitHub, termasuk `shared`, `supabase`, `pnpm-workspace.yaml`, dan lockfile **root** `pnpm-lock.yaml`. Jangan commit `.env.local`, secret, `node_modules`, atau `.next`.
2. Import repository dua kali di Vercel. Pilih preset Next.js. Set Root Directory masing-masing ke `karyawan` dan `editor`.
3. Aktifkan **Include source files outside of the Root Directory in the Build Step** pada kedua project karena keduanya memakai package `shared`.
4. Gunakan pnpm dari `packageManager` di repository. Install Command: `pnpm install --frozen-lockfile`. Build Command: `pnpm build`, dijalankan dari Root Directory masing-masing aplikasi. Pakai Node.js 22.x.
5. Isi environment tiap project sesuai `.env.example`, menggunakan satu Supabase yang sama. Konfigurasi Preview dan Production secara sengaja; untuk uji coba terpisah, gunakan project Supabase pengujian.
6. Deploy, lalu uji pengajuan di URL karyawan dan buka kasusnya melalui URL editor. Sesuaikan Site URL Supabase ke domain editor yang dipakai.

Tidak perlu backend Express atau hosting server tambahan. Route Handler berjalan di Vercel, database dan Auth berada di Supabase. Integrasi ini tidak mengirim pesan WhatsApp otomatis; nomor WhatsApp tetap dipakai tim HC untuk konfirmasi sesuai alur HTML.

## Pemeriksaan

Integrasi salinan satu arah ke Google Sheets melalui Apps Script dijelaskan di [panduan spreadsheet](docs/spreadsheet.md). Terapkan migrasi antrean kedua dan isi environment integrasi sebelum mengaktifkan pengiriman. Apps Script serta manifest yang siap disalin tersedia di folder `apps-script`.

```powershell
corepack pnpm test
corepack pnpm lint
corepack pnpm build
corepack pnpm exec playwright test
```

Pengujian database memakai PostgreSQL lokal dalam PGlite dengan migrasi asli dan peran simulasi Supabase. Pengujian browser menjalankan kedua dev server dengan environment khusus, folder kompilasi `.next-test`, dan layanan Supabase tiruan yang meneruskan operasi ke database lokal; tidak memakai akun atau data sungguhan. Uji browser membutuhkan Microsoft Edge terpasang dan port 3200, 3201, serta 54329 yang kosong.

Setelah environment diisi, tetap lakukan uji integrasi pada Supabase dan Vercel nyata: login, pengajuan lintas perangkat, catatan sesi, pencabutan akses, serta ekspor. Status pemeriksaan lokal tersedia di `docs/verification.md`.
