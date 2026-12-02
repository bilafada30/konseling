# Verifikasi lokal

Tanggal: 1 Desember 2026. Dua aplikasi telah dipisah; HTML referensi tidak diubah. Kredensial pengguna tidak ditimpa.

## Pemeriksaan otomatis

| Pemeriksaan | Hasil | Bukti |
| --- | --- | --- |
| TypeScript dan production build | PASS | `corepack pnpm build`, berhasil untuk editor dan karyawan |
| ESLint | PASS | `corepack pnpm lint`, tanpa error atau warning |
| Validasi, database, Auth, origin, spreadsheet, dan PDF | PASS | `corepack pnpm test`, 34 pengujian lolos |
| Browser Microsoft Edge | PASS | `corepack pnpm exec playwright test`, 6 skenario lolos termasuk kirim ulang spreadsheet |

Database pengujian adalah PGlite yang menjalankan migrasi asli dengan role `anon`, `authenticated`, dan `service_role`, serta fungsi Auth pengujian. Browser mengakses API aplikasi sebenarnya melalui layanan Supabase tiruan lokal. Tidak ada permintaan pengujian ke Supabase produksi.

## Alur yang diperiksa

- Pengajuan karyawan dari persetujuan hingga konfirmasi, termasuk kembali antar langkah, jabatan lainnya, validasi, dan pengajuan ulang.
- Isian tetap tersedia setelah koneksi pengiriman gagal; halaman tidak menampilkan konfirmasi sukses palsu.
- Kasus yang dikirim karyawan terbaca pada sesi browser editor terpisah.
- Password salah, akun non-editor, dan permintaan API tanpa sesi ditolak; logout menutup akses API.
- Pengajuan manual, sesi pertama/lanjutan, catatan rujukan wajib, perubahan status, rekapan, serta muat ulang data.
- Konfirmasi hapus dan batal hapus; penghapusan kasus menghapus sesi terkait melalui foreign key.
- PDF yang diunduh mempunyai header PDF; paket DOCX dapat dibuka sebagai ZIP dan XML-nya memuat catatan sesi.
- Pratinjau cetak terbuka, Escape menutupnya, dan media cetak menyembunyikan toolbar sambil mempertahankan dokumen.
- Layout desktop 1440 px, tablet 768 px, dan ponsel 390 px; mode gelap, reduced motion, dan navigasi Tab diperiksa.
- Database: publik tidak dapat membaca kasus; akun tanpa izin tidak dapat membuat, mengubah status, atau menghapus; penulisan langsung oleh authenticated ditolak.
- Request ID yang sama tidak menyimpan pengajuan/sesi dua kali; isi berbeda dengan ID sama ditolak. Kode setelah sequence 999 tidak terpotong.
- Kegagalan penyimpanan sesi tidak mengubah status kasus.

## Delivery Gate Anti Slop untuk refactor

Integrasi spreadsheet: PASS untuk alur lokal yang diuji. Bagian Spreadsheet mengikuti token warna, tipografi, dan komponen tombol editor yang sudah ada. Tombol pengiriman ulang memanggil API yang memeriksa izin editor, menampilkan kegagalan, dan berubah menjadi status terkirim setelah berhasil. Screenshot `artifacts/spreadsheet-delivery.png` sudah diperiksa. Tidak ada aset atau klaim produk baru; fokus, ukuran tombol, dan kondisi disabled mengikuti stylesheet editor. ENERGY 2 / RHYTHM 2 / MOTION 1 dipertahankan.

- **Hard Gate: PASS** untuk perubahan yang diuji. Bilah pratinjau dan autentikasi demo tidak ada di source aplikasi; validasi, error, empty state, keyboard, build, dan alur browser diperiksa. Tidak ada klaim produk atau aset merek baru.
- **Purpose Gate: PASS.** Warna, font, gradasi latar, bentuk pilihan, dan aksen berasal dari HTML sumber. Gradasi tetap membedakan area panduan dan panel; kuning menandai pilihan serta progres.
- **Liveliness: PASS.** ENERGY 2 / RHYTHM 2 / MOTION 1 mengikuti sumber: judul utama menjadi titik fokus, sidebar menjelaskan progres, dan animasi pendek menjaga pergantian langkah. Reduced motion menonaktifkan animasi.
- **Craftsmanship: PASS** pada skenario lokal. Data dan validasi dipisahkan dari komponen; operasi database memakai transaksi dan RLS. Screenshot diperiksa di `artifacts/employee-desktop.png`, `employee-mobile.png`, `employee-dark.png`, `employee-success.png`, `editor-case.png`, dan `editor-tablet.png`.

## Batas verifikasi

Pratinjau cetak juga disesuaikan dengan `pvHtml` pada HTML referensi. Logo, tanggal WITA, tabel dua kolom, garis bagian, dan footer kerahasiaan diperiksa melalui browser pada desktop dan ponsel 390 px. Tes memastikan tidak ada overflow horizontal, toolbar disembunyikan saat cetak, dokumen tetap terlihat, serta Escape menutup dialog. TypeScript dan lint komponen pratinjau lolos. Screenshot kedua viewport sudah diperiksa.

Layout unduhan PDF: lima contoh dengan total sembilan halaman dibandingkan terhadap fungsi PDF HTML asli menggunakan data, versi jsPDF, dan waktu ekspor yang sama; seluruh raster identik. Enam tes PDF, verifikasi batas halaman/470 baris catatan, TypeScript, lint editor, dan pengujian unduhan browser lolos. Logo yang dipakai identik dengan aset pada HTML. Rincian dan perintah pembanding ada di `docs/pdf-layout.md`; DOCX dan pratinjau cetak tidak diubah untuk pekerjaan ini.

Perubahan tampilan pengiriman: bagian Spreadsheet disembunyikan ketika status `sent`, dan notifikasi sukses pengiriman tidak ditampilkan. Status gagal serta tombol kirim ulang tetap tersedia. Regresi browser `spreadsheet failure` lolos untuk alur gagal → kirim ulang → terkirim tanpa panel/notifikasi; TypeScript dan lint kedua komponen editor yang berubah lolos.

Pemeriksaan HMR melalui browser headless pada URL tunnel editor: setelah halaman login selesai dimuat, observasi 12 detik menghasilkan 0 navigasi ulang, 0 error/penutupan WebSocket HMR, dan 3 frame HMR diterima. `allowedDevOrigins` kini mengambil hostname eksplisit dari environment, tanpa wildcard. Build kedua aplikasi dan lint lolos. Perintah `preview:editor` dan `preview:karyawan` tersedia untuk pengujian tunnel memakai mode produksi lokal tanpa HMR.

Pemeriksaan deployment Apps Script berikutnya: akses sudah tidak meminta login, tetapi POST ber-secret sengaja salah masih mendapat HTML `Fungsi skrip tidak ditemukan: doPost`. Ini memeriksa versi Web App di URL environment, bukan kode di editor Apps Script. Screenshot pengguna mengonfirmasi fungsi ada di editor; versi deployment atau URL project perlu diperbarui. Tidak ada secret yang benar atau data karyawan dikirim dalam pemeriksaan ini.

Diagnosis deployment Apps Script pengguna: GET dialihkan ke `accounts.google.com` dan POST dengan secret sengaja salah menghasilkan HTTP 401 dengan HTML, sebelum script memeriksa secret. Tidak ada baris atau data karyawan yang dikirim dalam diagnosis. Akses deployment perlu mengizinkan request anonim melalui pengaturan Anyone / Execute as Me. Penanganan respons sekarang membedakan izin Google, HTTP error, balasan non-JSON, kegagalan jaringan, dan timeout. Dua tes regresi tambahan untuk klasifikasi ini lolos.

Integrasi Apps Script diuji dengan migrasi antrean asli pada PGlite, serta `Code.gs` asli di lingkungan simulasi layanan Google. Browser memakai API Next.js yang sebenarnya; hanya transport Google dan Supabase yang diarahkan ke layanan lokal. Skenario mencakup secret salah, header salah, input mirip formula, ID duplikat, respons terputus setelah penulisan, lease kedaluwarsa, pembatasan akses, serta pengiriman ulang dari editor. Spreadsheet nyata dan deployment Web App Google belum diuji atau diubah oleh pengujian ini. Pemasangan memerlukan migrasi kedua dan deployment Apps Script sesuai `docs/spreadsheet.md`.

Tunnel karyawan port 3000 juga diperiksa langsung: `ALLOWED_ORIGINS=http://localhost:3000` ditambahkan pada `karyawan/.env`, dengan `APP_ORIGIN` publik yang sudah tersedia tetap dipertahankan. POST formulir kosong melalui tunnel menghasilkan 400 `Periksa kembali isian pengajuan.`; origin asing menghasilkan 403. Tidak ada pengajuan yang dibuat saat pemeriksaan ini.

Konfigurasi tunnel: `APP_ORIGIN` pada `editor/.env` berisi origin publik pengguna. Diagnostik dev tunnel menunjukkan header Origin ditulis ulang menjadi `http://localhost:3001`, sementara URL request server memakai `https://localhost:3001`. Karena itu `ALLOWED_ORIGINS=http://localhost:3001` ditambahkan sebagai izin eksplisit. Log diagnostik sementara sudah dihapus. Pemeriksaan langsung melalui tunnel dengan body kosong kini menghasilkan 400 `Isi email dan password.`, yang membuktikan origin diterima; origin asing tetap ditolak dengan 403 `origin_not_allowed`. Tidak ada password pengguna yang dicoba. Pengujian origin dan lint lolos.

Pemeriksaan login lanjutan pada 1 Desember 2026: GET read-only ke `/auth/v1/settings` Supabase pengguna menghasilkan HTTP 200 dan provider email aktif. Pemeriksaan ini tidak membaca akun, mencoba password pengguna, atau mengubah data. Pesan login sekarang membedakan kredensial salah (401), email belum dikonfirmasi (403), pembatasan percobaan (429), dan masalah konfigurasi/koneksi layanan (503). TypeScript, lint editor, 7 tes lokal, dan 2 regresi browser login lolos. Penyebab login akun pengguna belum dapat dipastikan tanpa kode error dari percobaan berikutnya.

Deployment GitHub/Vercel, koneksi ke Supabase nyata, konfigurasi email Auth, dan konkurensi antar koneksi PostgreSQL produksi belum diuji. PGlite menjalankan operasi lokal pada satu koneksi; jaminan kode unik memakai sequence dan constraint database, tetapi uji beban konkurensi produksi tetap terpisah. PDF/DOCX diuji struktur file dan isi, belum melalui aplikasi Microsoft Word fisik.

Setelah environment dan migrasi diterapkan, lakukan satu pengajuan di URL karyawan, buka melalui akun editor yang sudah diberi izin, simpan sesi, lalu unduh dokumen pada deployment nyata. Petunjuk ada di README utama.


Pagination Pengajuan memakai 10 hasil per halaman setelah seluruh filter diterapkan. API tetap memuat seluruh data dengan urutan terbaru. Tes browser memakai 23 record untuk memeriksa pembagian 10/10/3, rentang angka, batas navigasi, detail yang tetap terbuka, reset halaman saat filter berubah, perpindahan setelah penghapusan/penambahan, serta penyesuaian halaman saat data menyusut atau kosong. Tampilan desktop dan ponsel dengan dark mode diperiksa pada `artifacts/pagination-desktop.png` dan `artifacts/pagination-mobile-dark.png`. TypeScript, lint komponen editor, dan tiga tes browser pagination/filter/alur pengajuan lolos.
