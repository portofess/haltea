---
name: monochrome-minimal-admin
description: Standar desain UI/UX Monochrome Minimalist Console (putih bersih, garis tipis, teks hitam arang, tombol gelap #0F172A, tanpa warna-warni mencolok) yang diterapkan merata untuk seluruh halaman Admin, Mitra, hingga Kasir.
---

# Monochrome Minimalist Admin Design Skill

Gaya desain ini mengacu pada estetika **Ultra-Clean Monochrome SaaS Console** (referensi: panel admin modern minimalis berlatar putih datar, border tipis `1px`, dan tombol aksi hitam arang `#0F172A`).

## 1. Prinsip Utama
- **Bebas warna-warni (No Rainbow UI)**: Hindari gradasi warna-warni, bayangan tebal (*heavy shadows*), kartu berwarna solid (merah/biru/hijau/kuning besar), maupun *background* sel tabel/input berwarna kuning/biru/hijau.
- **Hierarchy lewat Tipografi & Border**: Pisahkan elemen menggunakan ruang kosong (*whitespace*), garis tipis `1px solid #E5E7EB`, ketebalan font, dan kontras teks abu-abu vs hitam pekat.
- **Aksen Semantik Terbatas**: Warna hanya boleh muncul dalam ukuran kecil/halus (dot status, pill status ringkas, atau ikon hapus).

## 2. Design Tokens (Palet Warna)

| Peran | Hex / Tailwind | Penggunaan |
| :--- | :--- | :--- |
| **Canvas Utama** | `#FFFFFF` (`bg-white`) | Latar halaman utama, sidebar, kartu, dan tabel |
| **Surface Halus** | `#F8FAFC` / `#F3F4F6` (`bg-slate-50` / `bg-gray-100`) | Background item sidebar aktif, header tabel, hover baris |
| **Border Hairline** | `#E5E7EB` (`border-gray-200`) | Pemisah sidebar, header, kartu, baris tabel, input |
| **Primary Action** | `linear-gradient(135deg, #DC2626, #B91C1C)` | Tombol utama (`+ Buat Baru`, `Simpan`, `+ Tambah`, tab aktif) agar selaras dengan identitas brand HALTEA |
| **Primary Hover** | `linear-gradient(135deg, #B91C1C, #991B1B)` | State hover tombol utama |
| **Teks Sekunder** | `#64748B` (`text-slate-500`) | Subjudul, ikon/teks menu tidak aktif, keterangan kecil |
| **Teks Label** | `#94A3B8` (`text-slate-400`) | Label section (`MENU`), header tabel huruf kapital |
| **Status Sukses** | `#ECFDF5` bg / `#059669` text | Pill kecil (`Lunas`, `Selesai`, `Aktif`) & titik indikator online |
| **Status Proses / Pending** | `#FFFBEB` bg / `#B45309` text | Pill kecil (`Menunggu`, `Belum Lunas`, `Progress`) |
| **Status / Ikon Hapus** | `#EF4444` (`text-red-500`) | Hanya ikon tempat sampah/hapus & notifikasi error kecil |
| **Link Aksi** | `#2563EB` (`text-blue-600`) | Hanya untuk URL/tautan teks eksternal jika diperlukan |

## 3. Struktur Layout

1. **Sidebar Kiri (Desktop `240px–256px`)**:
   - Latar `#FFFFFF` dengan border kanan `1px solid #E5E7EB`.
   - Brand header di atas: kotak logo rounded `1px solid #E5E7EB`, nama brand bold `#0F172A`, subtitle kecil `#64748B`.
   - Label kategori `MENU` huruf kapital `10px–11px` tracking lebar `#94A3B8`.
   - Item navigasi: rounded-lg/xl, ikon `14px` rata tengah. Item aktif menggunakan latar `#F3F4F6` dengan teks & ikon `#0F172A` bold; tidak aktif `#64748B`.

2. **Top Header Bar (`56px–64px`)**:
   - Latar `#FFFFFF` dengan border bawah `1px solid #E5E7EB`.
   - Kiri: Breadcrumb minimalis `Role / Nama Halaman`.
   - Kanan: Indikator status (`• Sistem Aktif`) dan tombol aksi ringkas `#0F172A` jika dibutuhkan.

3. **Header Halaman**:
   - Kiri: Judul bold/uppercase (`16px–20px`, `#0F172A`) + subjudul 1 baris `#64748B`.
   - Kanan: Tombol aksi utama solid hitam arang `#0F172A` teks putih (`rounded-lg`).

4. **Kartu & Tabel Data**:
   - Wadah kartu: `bg-white border border-gray-200 rounded-xl shadow-none`.
   - Header tabel: `bg-slate-50/80 text-[10px] uppercase tracking-wider font-semibold text-slate-400 border-b border-gray-200`.
   - Baris tabel: padding lega (`py-3.5 px-4`), garis pemisah tipis `border-b border-gray-100`, teks primer `#0F172A` bold dengan subteks `#94A3B8` di bawahnya.
   - Angka uang: `tabular-nums font-bold text-slate-900`.
   - Tombol aksi baris: tombol gelap kecil `#0F172A` untuk aksi utama (misal `Cetak Nota`) dan ikon garis merah `fa-trash` tanpa background untuk hapus.

5. **Input Form & Kontrol (Pengganti Kode Warna Kuning/Biru/Hijau)**:
   - **Input Manual**: Putih bersih `bg-white border border-gray-300 text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900` (ditandai bintang `*` untuk wajib).
   - **Field Otomatis (Read-only)**: Abu-abu lembut `bg-slate-50 border border-gray-200 text-slate-700 font-semibold cursor-not-allowed`.
   - **Field Saran / Opsional Edit**: Putih dengan border putus-putus/tipis netral `bg-white border border-slate-300 text-slate-800 focus:border-slate-900`.

## 4. Konsistensi Lintas Role
Terapkan token dan komponen yang sama di **Admin Gudang**, **Mitra Booth**, dan **Kasir (POS)**:
- Login screen bersih putih/abu-abu netral dengan tombol utama `#0F172A`.
- Navigasi bawah mobile (bottom nav) berlatar putih dengan border atas `#E5E7EB`, ikon aktif `#0F172A`, non-aktif `#94A3B8`.
- Mode gelap (jika digunakan) mengikuti skala netral Zinc/Slate (`#09090B` / `#18181B` / `#27272A`) tanpa aksen pelangi.
