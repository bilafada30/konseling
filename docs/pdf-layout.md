# Layout unduhan PDF

PDF pada Editor TA mengikuti fungsi `mkPdf` dari HTML referensi. Renderer terpisah di `editor/src/lib/pdf-document.ts`, sedangkan `documentModel` yang menyusun data tetap dipakai bersama DOCX dan pratinjau cetak.

Pratinjau cetak mengikuti `pvHtml` dari HTML yang sama: logo 40 px pada kanan atas, tanggal dokumen WITA, tabel label–nilai dengan latar label abu-abu, garis bagian, dan footer kerahasiaan. Tabel memakai lebar responsif dan tidak mewarisi batas minimum 640 px dari tabel dashboard. Toolbar tidak ikut dicetak; Escape menutup dialog dan mengembalikan fokus. Screenshot desktop dan ponsel tersedia di `artifacts/print-preview-desktop.png` dan `artifacts/print-preview-mobile.png`.

- A4 potret 595,28 × 841,89 pt; margin 48 pt.
- Judul 18 pt, tanggal ekspor 9 pt dengan kalender WITA.
- Logo PNG asli 40 × 40 pt pada kanan atas. Pengunduhan menunggu aset logo tersedia.
- Judul bagian 12 pt dan garis hitam; label tebal 9,5 pt pada kolom 140 pt; nilai 10,5 pt setelah jarak 8 pt.
- Garis abu-abu memisahkan baris; footer `Dokumen bersifat rahasia | Halaman X dari Y` ada pada setiap halaman.
- Row biasa dipindahkan utuh bila tidak muat. Nilai yang lebih tinggi dari satu halaman dipecah antarpages dengan label diulang. Judul bagian tidak ditinggalkan sendirian.
- Teks tetap berupa teks PDF yang dapat diseleksi. Normalisasi karakter mengikuti HTML asli dan batas dukungan Helvetica bawaan jsPDF.

## Verifikasi

Tes Node mengambil fungsi `fmtL`, `lat`, `model`, dan `mkPdf` langsung dari HTML sumber tanpa memodifikasinya. Acuan dan renderer baru memakai jsPDF yang sama serta waktu ekspor yang dibekukan pada zona Asia/Makassar.

```powershell
node --experimental-strip-types --test tests/pdf.test.mjs
python -m pip install --target artifacts/pdf-tools --no-deps pymupdf==1.26.7
python tests/verify-pdf.py
```

Lima contoh mencakup tanpa sesi, satu sesi, enam sesi, nilai kosong, dan panjang maksimum nama/jabatan/ringkasan/harapan/catatan sesi. Total sembilan halaman memiliki raster identik piksel demi piksel dengan acuan pada skala 1,5. PDF dan PNG pembanding berada di `artifacts/pdf`; ringkasan per halaman berada di `visual-comparison.json`.

Kasus tambahan berupa ringkasan maksimum dengan 470 baris `x`, penanda AWAL dan AKHIR, diperiksa di sepuluh halaman: semua baris tetap ada dan footer tidak tertimpa. Batas teks menggunakan toleransi 2 pt pada sisi kanan untuk perbedaan extent Helvetica standar terhadap tabel lebar jsPDF yang dibulatkan; garis kolom dan posisi acuan tetap sama.

Tes browser memastikan tombol Unduh PDF menghasilkan file dan menyimpannya sebagai `artifacts/pdf/browser-download.pdf`. Verifier juga memeriksa logo dan footer file tersebut jika tersedia. Artefak berisi data uji, bukan data karyawan asli, dan tidak di-commit.

## Unduhan Word

DOCX menggunakan geometri PDF yang sama: A4, margin 48 pt, logo 40 pt, judul 18 pt, judul bagian 12 pt, label tebal 9,5 pt pada kolom 140 pt, nilai 10,5 pt dengan jarak 8 pt, serta garis hitam dan abu-abu. Tanggal mengikuti WITA. Footer memakai field PAGE dan NUMPAGES agar mengikuti jumlah halaman Word. Arial dipakai sebagai padanan Helvetica yang tersedia pada Windows. Dokumen tetap dapat diedit.

Renderer ada di `editor/src/lib/docx-document.ts`. Logo disertakan di paket DOCX, tanpa tautan gambar eksternal. Teks multiline, Unicode, karakter XML, dan riwayat panjang diperiksa oleh `node --experimental-strip-types --test tests/docx.test.mjs`. Contoh ada di `artifacts/docx/layout.docx` dan `long.docx`; unduhan browser disimpan sebagai `browser-download.docx`. XML di dalam paket juga diperiksa dengan parser XML.

Pemenggalan teks dan jumlah halaman dapat berbeda dari PDF karena mesin tata letak Word dan font. Verifikasi visual melalui Microsoft Word belum berhasil dijalankan di lingkungan otomasi ini; kesamaan piksel tidak diklaim.
