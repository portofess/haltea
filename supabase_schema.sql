-- ============================================================
-- HALTEA MULTI-BOOTH & FRANCHISE — SUPABASE (POSTGRESQL) SCHEMA
-- Jalankan isi file ini sekali di Supabase Dashboard -> SQL Editor
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'kasir',
    nama VARCHAR(255),
    mitra_id INT NULL,
    nama_booth VARCHAR(120) NULL,
    avatar TEXT NULL,
    is_active SMALLINT NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS barang (
    id SERIAL PRIMARY KEY,
    kode_barang VARCHAR(100) NOT NULL UNIQUE,
    nama_barang VARCHAR(255) NOT NULL,
    satuan VARCHAR(50) NOT NULL DEFAULT 'Pack',
    satuan_beli VARCHAR(50) DEFAULT 'Pack',
    satuan_resep VARCHAR(50) DEFAULT 'gram',
    faktor_konversi DOUBLE PRECISION DEFAULT 1,
    stok_gudang DOUBLE PRECISION DEFAULT 0,
    harga_beli NUMERIC(15,2) DEFAULT 0.00,
    lead_time_hari INT DEFAULT 2
);

CREATE TABLE IF NOT EXISTS stok_booth (
    id SERIAL PRIMARY KEY,
    mitra_id INT NOT NULL,
    id_barang INT NOT NULL REFERENCES barang(id) ON DELETE CASCADE,
    stok_booth DOUBLE PRECISION DEFAULT 0,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (mitra_id, id_barang)
);

CREATE TABLE IF NOT EXISTS menu (
    id SERIAL PRIMARY KEY,
    nama_menu VARCHAR(255) NOT NULL UNIQUE,
    keterangan TEXT,
    harga INT DEFAULT 0,
    aktif INT DEFAULT 1,
    gambar TEXT
);

CREATE TABLE IF NOT EXISTS takaran (
    id SERIAL PRIMARY KEY,
    id_menu INT NOT NULL REFERENCES menu(id) ON DELETE CASCADE,
    id_barang INT NOT NULL REFERENCES barang(id) ON DELETE CASCADE,
    gramasi DOUBLE PRECISION NOT NULL DEFAULT 0,
    UNIQUE (id_menu, id_barang)
);

CREATE TABLE IF NOT EXISTS transaksi (
    id SERIAL PRIMARY KEY,
    tanggal VARCHAR(50) NOT NULL,
    id_menu INT NOT NULL REFERENCES menu(id) ON DELETE CASCADE,
    jumlah INT NOT NULL DEFAULT 0,
    total_bayar INT NULL,
    mitra_id INT NULL,
    kasir_id INT NULL,
    nama_booth VARCHAR(120) NULL,
    sumber VARCHAR(50) DEFAULT 'pos',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hasil_prediksi (
    id SERIAL PRIMARY KEY,
    id_menu INT NULL,
    nama_menu VARCHAR(255),
    prediksi_cup INT DEFAULT 0,
    alpha_terpilih DOUBLE PRECISION DEFAULT 0.5,
    wmape DOUBLE PRECISION DEFAULT 0,
    is_valid INT DEFAULT 0,
    tgl_prediksi TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rekomendasi_belanja (
    id SERIAL PRIMARY KEY,
    id_prediksi INT NULL REFERENCES hasil_prediksi(id) ON DELETE CASCADE,
    id_barang INT NOT NULL REFERENCES barang(id) ON DELETE CASCADE,
    prediksi_kebutuhan DOUBLE PRECISION DEFAULT 0,
    stok_gudang DOUBLE PRECISION DEFAULT 0,
    kebutuhan_belanja DOUBLE PRECISION DEFAULT 0,
    tgl_prediksi TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS meta (
    "key" VARCHAR(255) PRIMARY KEY,
    "value" TEXT
);

CREATE TABLE IF NOT EXISTS riwayat_import_transaksi (
    id SERIAL PRIMARY KEY,
    nama_batch VARCHAR(255) NOT NULL,
    file_source VARCHAR(255),
    total_transaksi INT DEFAULT 0,
    keterangan TEXT,
    data_json TEXT,
    tgl_import TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS import_batches (
    id SERIAL PRIMARY KEY,
    batch_name VARCHAR(255) NOT NULL,
    backup_data TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS absensi (
    id SERIAL PRIMARY KEY,
    tanggal DATE NOT NULL,
    nama_staff VARCHAR(100) NOT NULL,
    mitra_id INT NULL,
    nama_booth VARCHAR(120) NULL,
    jam_masuk VARCHAR(20) DEFAULT '-',
    jam_pulang VARCHAR(20) DEFAULT '-',
    status VARCHAR(50) DEFAULT 'Hadir',
    keterangan TEXT,
    foto TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS jam_kerja (
    id SERIAL PRIMARY KEY,
    jam_masuk VARCHAR(20) DEFAULT '08:00:00',
    jam_pulang VARCHAR(20) DEFAULT '16:00:00',
    toleransi_menit INT DEFAULT 10
);

CREATE TABLE IF NOT EXISTS franchise_harga_bahan (
    id SERIAL PRIMARY KEY,
    barang_id INT NULL,
    nama_bahan VARCHAR(150) NOT NULL,
    berat_paket_gram INT NOT NULL DEFAULT 1000,
    harga_beli_supplier NUMERIC(12,2) NOT NULL DEFAULT 0,
    harga_markup NUMERIC(12,2) NOT NULL DEFAULT 0,
    jumlah_porsi INT NOT NULL DEFAULT 22,
    harga_mitra_porsi NUMERIC(12,2) NOT NULL DEFAULT 0,
    harga_half_kg NUMERIC(12,2) NULL,
    harga_quarter_kg NUMERIC(12,2) NULL,
    satuan VARCHAR(20) NOT NULL DEFAULT 'gr',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS franchise_orders (
    id SERIAL PRIMARY KEY,
    no_nota VARCHAR(60) NOT NULL,
    tanggal DATE NOT NULL,
    mitra_id INT NULL,
    nama_mitra VARCHAR(150) NOT NULL,
    items_json TEXT NOT NULL,
    total_mitra NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_modal_supplier NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_profit_stokis NUMERIC(14,2) NOT NULL DEFAULT 0,
    ongkir NUMERIC(14,2) NOT NULL DEFAULT 0,
    diskon NUMERIC(14,2) NOT NULL DEFAULT 0,
    tampil_biaya_tambahan SMALLINT NOT NULL DEFAULT 0,
    metode_bayar VARCHAR(30) NOT NULL DEFAULT 'transfer',
    status_order VARCHAR(30) NOT NULL DEFAULT 'menunggu',
    status_bayar VARCHAR(30) NOT NULL DEFAULT 'belum_lunas',
    stok_deducted SMALLINT NOT NULL DEFAULT 0,
    booth_stok_added SMALLINT NOT NULL DEFAULT 0,
    catatan TEXT NULL,
    created_by_role VARCHAR(20) DEFAULT 'admin',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS belanja_bahan (
    id SERIAL PRIMARY KEY,
    tanggal DATE NOT NULL,
    owner_role VARCHAR(20) NOT NULL DEFAULT 'admin',
    mitra_id INT NULL,
    sumber VARCHAR(40) NOT NULL DEFAULT 'manual',
    supplier_nama VARCHAR(150) NULL,
    items_json TEXT NOT NULL,
    total_belanja NUMERIC(14,2) NOT NULL DEFAULT 0,
    catatan TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS keuangan_manual (
    id SERIAL PRIMARY KEY,
    tanggal DATE NOT NULL,
    scope VARCHAR(20) NOT NULL DEFAULT 'gudang',
    mitra_id INT NULL,
    tipe VARCHAR(20) NOT NULL DEFAULT 'keluar',
    kategori VARCHAR(100) NOT NULL DEFAULT 'Operasional',
    keterangan VARCHAR(255) NOT NULL,
    nominal NUMERIC(14,2) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- DATA AWAL (OPSIONAL — AMAN DIJALANKAN BERULANG)
-- ============================================================
INSERT INTO users (username, password, role, nama, mitra_id, nama_booth)
VALUES
    ('admin', 'admin123', 'admin', 'Admin Gudang Pusat', NULL, 'Gudang Pusat HALTEA'),
    ('mitra', 'mitra123', 'mitra', 'Mitra Booth Pusat', NULL, 'HALTEA Booth Pusat')
ON CONFLICT (username) DO NOTHING;

INSERT INTO users (username, password, role, nama, mitra_id, nama_booth)
SELECT 'kasir', 'kasir123', 'kasir', 'Kasir Booth Pusat', id, 'HALTEA Booth Pusat'
FROM users WHERE username = 'mitra'
ON CONFLICT (username) DO NOTHING;

INSERT INTO meta ("key", "value")
VALUES ('alpha_setting', '0.50'), ('prediction_interval_days', '7')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO jam_kerja (jam_masuk, jam_pulang, toleransi_menit)
SELECT '08:00:00', '16:00:00', 10
WHERE NOT EXISTS (SELECT 1 FROM jam_kerja);

INSERT INTO franchise_harga_bahan (nama_bahan, berat_paket_gram, harga_beli_supplier, harga_markup, jumlah_porsi, harga_mitra_porsi, satuan)
SELECT 'Dark Choco', 1000, 78000, 80000, 22, 4000, 'gr'
WHERE NOT EXISTS (SELECT 1 FROM franchise_harga_bahan WHERE nama_bahan = 'Dark Choco');

INSERT INTO franchise_harga_bahan (nama_bahan, berat_paket_gram, harga_beli_supplier, harga_markup, jumlah_porsi, harga_mitra_porsi, satuan)
SELECT 'Matcha', 1000, 75000, 77000, 22, 4000, 'gr'
WHERE NOT EXISTS (SELECT 1 FROM franchise_harga_bahan WHERE nama_bahan = 'Matcha');

INSERT INTO franchise_harga_bahan (nama_bahan, berat_paket_gram, harga_beli_supplier, harga_markup, jumlah_porsi, harga_mitra_porsi, satuan)
SELECT 'Cappuchino', 1000, 103800, 110000, 22, 5500, 'gr'
WHERE NOT EXISTS (SELECT 1 FROM franchise_harga_bahan WHERE nama_bahan = 'Cappuchino');
