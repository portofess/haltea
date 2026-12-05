# Panduan Deploy HALTEA ke Vercel + Supabase (PostgreSQL)

Aplikasi HALTEA kini mendukung penuh **Supabase (PostgreSQL)** untuk cloud production (Vercel) sekaligus **MySQL (XAMPP)** untuk pengembangan lokal.

## 1. Buat Database Gratis di Supabase
1. Buka [https://supabase.com](https://supabase.com) lalu login dan klik **New Project**.
2. Isi nama project (misal `haltea-franchise`), buat **Database Password** (catat password ini), pilih region terdekat (**Singapore**), lalu klik **Create new project**.
3. Setelah project aktif, buka menu **SQL Editor** di sidebar kiri -> klik **New query**.
4. Salin seluruh isi file [`supabase_schema.sql`](supabase_schema.sql) dari repository ini, tempel ke SQL Editor, lalu klik **Run**.
   - Script ini membuat seluruh tabel (`users`, `barang`, `stok_booth`, `menu`, `takaran`, `transaksi`, `hasil_prediksi`, `rekomendasi_belanja`, `absensi`, `jam_kerja`, `franchise_harga_bahan`, `franchise_orders`, `belanja_bahan`, `keuangan_manual`, dll.) beserta data awal akun default dan contoh bahan baku/menu.

## 2. Ambil Connection String Database (`DATABASE_URL`)
1. Di dashboard Supabase, klik tombol **Connect** di bagian atas halaman (atau **Project Settings -> Database**).
2. Pilih tab **Connection string** -> **Transaction pooler** (port `6543`, cocok untuk serverless Vercel).
3. Salin URI yang formatnya seperti:
   ```text
   postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres
   ```
4. Ganti `[YOUR-PASSWORD]` dengan password database yang Anda buat pada langkah 1.

## 3. Deploy ke Vercel
1. Login ke [https://vercel.com](https://vercel.com), klik **Add New -> Project**, lalu import repository GitHub `haltea`.
2. Di bagian **Environment Variables**, tambahkan 2 variabel berikut:
   - `DATABASE_URL` = connection string Supabase Transaction Pooler di atas
   - `JWT_SECRET` = string acak panjang minimal 32 karakter (contoh: hasil generate password manager)
3. Klik **Deploy** dan tunggu build selesai.

## 4. Verifikasi Login & Isolasi Multi-Booth
Setelah website Vercel aktif:
1. Login sebagai **Admin Gudang Pusat**:
   - Username: `admin`
   - Password awal: `admin123` (segera ubah melalui menu **Kelola Akun Pengguna** atau profil setelah login!)
2. Buat akun **Mitra** baru (misal Booth A, Booth B) beserta akun **Kasir** masing-masing (setiap Kasir wajib ditautkan ke `mitra_id` booth tempatnya bekerja).
3. Uji alur operasional standar kemitraan:
   - **Kasir / Mitra** mencatat transaksi POS -> stok berkurang hanya dari `stok_booth` milik booth tersebut, bukan gudang pusat.
   - **Mitra** mengajukan restok di **Belanja & Order Bahan** -> muncul di daftar order **Admin** (`Harga & Margin Franchise`).
   - **Admin** memproses order menjadi **Selesai (Dikirim)** dan **Lunas** -> stok gudang pusat berkurang, `stok_booth` milik mitra otomatis bertambah, dan nota lunas tercatat sebagai pemasukan kas **Gudang Pusat**.
   - **Mitra** melakukan belanja mandiri ke supplier luar -> dicatat sebagai pengeluaran booth mitra (bukan kas pusat).
   - **Prediksi Bahan Baku** pada **Admin** dapat melihat gabungan semua booth atau memilih filter per booth; pada **Mitra** otomatis menghitung riwayat penjualan & stok booth sendiri.
