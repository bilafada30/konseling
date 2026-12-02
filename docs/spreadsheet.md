# Pengiriman pengajuan baru ke Google Sheets

Integrasi ini mengirim satu kali snapshot pengajuan awal, baik dari karyawan maupun pengajuan manual editor. Supabase tetap sumber data utama. Perubahan status/sesi tidak memperbarui sheet. Kolom penanganan yang belum tersedia di aplikasi tetap kosong untuk diisi manual oleh HC.

## 1. Terapkan migrasi antrean

Pada project Supabase yang sama dengan aplikasi, jalankan `supabase/migrations/202612010002_sheets_outbox.sql` melalui SQL Editor atau `supabase db push` jika memakai CLI yang sudah terhubung.

Migrasi pertama `202612010001_konseling.sql` harus sudah diterapkan. Jangan jalankan ulang migrasi pertama pada database yang sudah berisi tabel aplikasi. Migrasi kedua tidak mengimpor pengajuan lama. Pengajuan baru sejak migrasi kedua diterapkan otomatis memiliki antrean meskipun konfigurasi Apps Script belum diisi.

Antrean berisi data awal yang dibutuhkan spreadsheet saja, tanpa nomor WhatsApp, ringkasan pribadi, atau catatan sesi. Antrean tidak dapat dibaca publik. Editor hanya mendapat status pengiriman melalui fungsi yang memeriksa keanggotaan editor.

## 2. Buat Apps Script

1. Buka spreadsheet tujuan, pilih **Extensions → Apps Script**.
2. Ganti isi `Code.gs` dengan isi [Code.gs](../apps-script/Code.gs) di repository ini.
3. Di Project Settings, aktifkan tampilan manifest `appsscript.json`, lalu salin isi [manifest](../apps-script/appsscript.json).
4. Pada **Project Settings → Script Properties**, tambahkan:

| Property | Isi |
| --- | --- |
| `SPREADSHEET_ID` | Bagian URL di antara `/d/` dan `/edit` |
| `SHEET_NAME` | Nama tab tujuan, misalnya `Konseling` |
| `APPS_SCRIPT_SECRET` | Secret acak panjang, sama dengan environment server |

Secret dapat dibuat secara lokal:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

5. Jalankan fungsi `setupSheet` dari editor Apps Script dan setujui izin memakai akun pemilik spreadsheet. Fungsi membuat header jika tab kosong; header yang sudah berisi data tidak ditimpa.
6. Deploy → **New deployment → Web app**. Pilih **Execute as: Me** dan akses **Anyone**, supaya server aplikasi dapat memanggil tanpa login interaktif Google. Endpoint memeriksa secret pada setiap pengiriman. Bila kebijakan Google Workspace tidak mengizinkan akses ini, deployment perlu disesuaikan oleh administrator sebelum integrasi dapat dipakai.
7. Salin URL deployment yang berakhir `/exec`, bukan URL `/dev`. Saat mengganti kode script, terbitkan versi baru melalui Manage deployments.

8. Buka URL `/exec` tersebut di browser. Versi script repository ini memiliki pemeriksaan `doGet` tanpa membaca/menulis data. Hasil yang diharapkan:

```json
{"ok":true,"service":"konseling-sheet","version":"2026-12-02.2","acceptsPost":true}
```

Jika hasil berbeda, fungsi tidak ditemukan, atau diarahkan ke login Google, periksa URL dan versi deployment sebelum menguji pengiriman. Status deployment **Aktif** menunjukkan deployment tersedia; versi yang dipilih tetap harus diperbarui ke **Versi baru** sesudah perubahan kode disimpan.

## 3. Isi environment aplikasi

Pada **kedua aplikasi**, isi `.env` atau environment Vercel:

```env
APPS_SCRIPT_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
APPS_SCRIPT_SECRET=secret-yang-sama-dengan-script-properties
```

Editor juga memerlukan key server dari project Supabase yang sama untuk mencoba pengiriman dan mencatat hasil:

```env
SUPABASE_SECRET_KEY=secret-key-supabase
```

Jangan memakai awalan `NEXT_PUBLIC_` pada ketiga variabel tersebut. Publishable key editor tetap digunakan untuk login dan pemeriksaan izin. Isi `.env` lokal lalu restart dev server; untuk Vercel, set variabel pada project editor dan karyawan lalu redeploy. Jangan commit file `.env` atau secret ke GitHub.

## Kolom yang dikirim

Header di baris pertama harus berurutan persis:

Letakkan header pada `A1:R1` di tab yang namanya sama dengan `SHEET_NAME` pada Script Properties. Format tebal tidak berpengaruh. Pemeriksaan menoleransi spasi berlebih, baris baru, dan karakter zero-width; nama serta urutan kolom tetap harus sesuai. Jika `setupSheet` gagal, pesan error menyebut nama tab, alamat sel, judul yang diharapkan, dan isi yang terbaca. Perbaiki sel tersebut tanpa menggeser atau menimpa data lama, lalu jalankan `setupSheet` lagi. Setelah mengubah kode Apps Script, perbarui deployment Web App ke versi baru agar `doPost` memakai pemeriksaan yang sama.

| No | ID Konseling | Tanggal Pengajuan | Nama Karyawan | Brand / Unit | Posisi | Kategori Konseling | Jalur Konseling | Prioritas | PIC HC | Jadwal Konseling | Status Konseling | Perlu Tindak Lanjut | Target Evaluasi | Status Tindak Lanjut | Tanggal Selesai | Link Dokumen | Indikator Tenggat |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

- `No`: satu lebih besar dari nomor tertinggi yang sudah ada.
- `ID Konseling`: kode pengajuan, menjadi kunci pencegahan duplikasi. Pertahankan kolom ini saat mengedit sheet.
- `Tanggal Pengajuan`: waktu pembuatan pengajuan dalam WITA.
- Nama, brand, posisi, dan kategori berasal dari pengajuan; beberapa topik dipisahkan titik koma.
- `Jadwal Konseling`: tanggal dan pilihan waktu dengan keterangan `(permintaan)`, bukan konfirmasi jadwal. Kosong jika tanggal belum diisi.
- `Status Konseling`: `Baru` sesuai snapshot pengajuan pertama.
- Kolom lain dibiarkan kosong. Pengiriman ulang tidak mengubah baris yang sudah ada, termasuk isian manual HC.

## Perilaku pengiriman dan kirim ulang

Setelah transaksi pengajuan berhasil, server menunggu satu percobaan pengiriman dengan batas 10 detik untuk request Apps Script. Kegagalan spreadsheet tidak membatalkan pengajuan. Di detail Editor TA, bagian **Spreadsheet** menampilkan status dan tombol **Kirim ulang spreadsheet** untuk antrean yang belum berhasil. Setelah terkirim, bagian ini disembunyikan dan tidak ada notifikasi sukses spreadsheet.

Jika konfigurasi belum ada, antrean tetap menunggu tanpa menambah percobaan. Jika proses pengiriman terputus, kunci antrean kedaluwarsa setelah 60 detik. Muat ulang detail setelah satu menit untuk mencoba kembali. Tidak ada scheduler otomatis pada versi ini.

Apps Script memegang lock ketika mencari ID dan menambahkan baris. Jika request sebelumnya sudah menulis tetapi respons terputus, pengiriman ulang menemukan ID yang sama dan membalas sukses tanpa menambahkan baris baru. Server memeriksa isi JSON `ok` dan ID balasan, bukan hanya HTTP 200.

Menghapus pengajuan menghapus antreannya; baris yang sudah diterima spreadsheet tetap dikelola manual. Pengiriman yang sudah berlangsung tidak dapat ditarik kembali. Data lama tanpa antrean ditandai sebagai tidak memiliki antrean dan tidak dikirim.

## Uji setelah pemasangan

Jika balasan Google berbunyi **Fungsi skrip tidak ditemukan: doPost** atau **Script function not found: doPost**, URL deployment menunjuk ke versi tanpa entrypoint tersebut. Salin seluruh `apps-script/Code.gs` termasuk `function doPost(e)` di tingkat teratas, simpan, lalu pilih **Deploy → Manage deployments → Edit → Version: New version → Deploy**. Menyimpan kode saja tidak memperbarui versi Web App yang sudah diterbitkan. Gunakan URL `/exec` dari deployment yang diperbarui; bila URL berubah, perbarui kedua aplikasi.

Jika pesan menyatakan deployment meminta login Google, buka **Deploy → Manage deployments → Edit** dan pastikan **Execute as: Me** serta **Who has access: Anyone**. Pilihan **Anyone with Google account** masih meminta login interaktif dan tidak dapat dipakai oleh request server ini. Deploy perubahan; bila URL deployment berubah, perbarui `APPS_SCRIPT_URL` di kedua aplikasi dan restart/redeploy. Balasan HTML atau redirect ke `accounts.google.com` adalah masalah akses/deployment, bukan tanda bahwa secret sudah diperiksa oleh `doPost`.

1. Kirim satu pengajuan baru dan pastikan hanya ada satu baris dengan waktu WITA dan 18 kolom yang tepat.
2. Isi kolom PIC/prioritas secara manual, lalu pastikan percobaan ulang tidak menimpanya.
3. Ubah status atau catat sesi di editor; spreadsheet tetap berisi snapshot awal.
4. Gunakan secret yang sengaja berbeda sementara pada lingkungan pengujian. Pengajuan harus tetap tersimpan dan editor menampilkan kegagalan yang dapat dicoba ulang setelah secret diperbaiki.
5. Uji kembali di domain Vercel sesudah deployment. Pengujian lokal repository memakai layanan tiruan, bukan spreadsheet atau data sungguhan.

## Status terkirim tetapi baris tidak terlihat

Gunakan kode Apps Script versi `2026-12-02.2` dan deploy sebagai versi baru, lalu cek URL `/exec` menampilkan versi tersebut. Di detail pengajuan editor, buka **Status spreadsheet ? Periksa baris di spreadsheet**. Pemeriksaan mencari ID Konseling langsung di kolom B pada spreadsheet dan tab dari Script Properties, lalu memberikan nomor baris dan tautan langsung ke tujuan sebenarnya. Operasi ini tidak menulis ulang atau mengubah antrean Supabase. Jika tidak ditemukan, status `sent` merupakan catatan balasan pengiriman sebelumnya, bukan bukti baris masih ada pada konfigurasi tujuan sekarang. Jika ditemukan di baris jauh di bawah, `getLastRow()` sebelumnya dapat mencakup isi/formula bawaan di baris lain; tautan hasil pemeriksaan langsung menuju barisnya. Periksa pula filter/hidden rows di Google Sheets.

## Penempatan baris pada template dengan dropdown

Mulai versi `2026-12-02.2`, pengajuan baru memakai baris pertama dengan kolom B?D (ID Konseling, Tanggal Pengajuan, Nama Karyawan) kosong. Dropdown, nilai bawaan kategori/penanganan, dan nomor urut template di kolom lain tidak membuat baris dianggap sudah menjadi pengajuan. Jika salah satu identitas B?D sudah berisi data, baris dilewati. Penomoran mengambil nomor terbesar dari baris yang memiliki identitas, bukan nomor template pada baris kosong.

Kolom yang kosong dalam payload aplikasi tidak ditulis: nilai bawaan dropdown, formula, dan isian manual di kolom tersebut dipertahankan. Validasi dropdown tidak dihapus. Pemeriksaan duplikat tetap mencari ID di semua baris. Data yang sebelumnya berada jauh di bawah tidak dipindahkan otomatis; perubahan ini berlaku untuk pengiriman baru setelah deployment diperbarui.
