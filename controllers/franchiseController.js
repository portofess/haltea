import { query, isPostgres } from '../config/database.js';
import { getAuthUser } from '../utils/jwtHelper.js';
import { ensureMultiBoothSchema, upsertBoothStockDelta, resolveBarangMatchesForItems } from '../utils/boothHelper.js';

// ============================================================
// IN-MEMORY FALLBACK STORES (when MySQL is offline)
// ============================================================
let memHargaFranchise = [
    {
        id: 1,
        nama_bahan: 'Dark Choco',
        berat_paket_gram: 1000,
        harga_beli_supplier: 78000,
        harga_markup: 80000,
        jumlah_porsi: 22,
        harga_mitra_porsi: 4000,
        harga_half_kg: null,
        harga_quarter_kg: null,
        satuan: 'gr'
    },
    {
        id: 2,
        nama_bahan: 'Matcha',
        berat_paket_gram: 1000,
        harga_beli_supplier: 75000,
        harga_markup: 77000,
        jumlah_porsi: 22,
        harga_mitra_porsi: 4000,
        harga_half_kg: null,
        harga_quarter_kg: null,
        satuan: 'gr'
    },
    {
        id: 3,
        nama_bahan: 'Cappuchino',
        berat_paket_gram: 1000,
        harga_beli_supplier: 103800,
        harga_markup: 110000,
        jumlah_porsi: 22,
        harga_mitra_porsi: 5500,
        harga_half_kg: null,
        harga_quarter_kg: null,
        satuan: 'gr'
    }
];

let memOrders = [];
let memBelanja = [];
let memKeuanganManual = [];

let schemaInitialized = false;
async function ensureFranchiseTables() {
    if (schemaInitialized) return;
    schemaInitialized = true;
    try {
        await ensureMultiBoothSchema();
        if (isPostgres) {
            await query(`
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
                )
            `);
            await query(`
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
                )
            `);
            await query(`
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
                )
            `);
            await query(`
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
                )
            `);
        } else {
            await query(`
                CREATE TABLE IF NOT EXISTS franchise_harga_bahan (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    barang_id INT NULL DEFAULT NULL,
                    nama_bahan VARCHAR(150) NOT NULL,
                    berat_paket_gram INT NOT NULL DEFAULT 1000,
                    harga_beli_supplier DECIMAL(12,2) NOT NULL DEFAULT 0,
                    harga_markup DECIMAL(12,2) NOT NULL DEFAULT 0,
                    jumlah_porsi INT NOT NULL DEFAULT 22,
                    harga_mitra_porsi DECIMAL(12,2) NOT NULL DEFAULT 0,
                    harga_half_kg DECIMAL(12,2) NULL DEFAULT NULL,
                    harga_quarter_kg DECIMAL(12,2) NULL DEFAULT NULL,
                    satuan VARCHAR(20) NOT NULL DEFAULT 'gr',
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                )
            `);
            await query('ALTER TABLE franchise_harga_bahan ADD COLUMN barang_id INT NULL DEFAULT NULL').catch(() => {});
            await query(`
                CREATE TABLE IF NOT EXISTS franchise_orders (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    no_nota VARCHAR(60) NOT NULL,
                    tanggal DATE NOT NULL,
                    mitra_id INT NULL,
                    nama_mitra VARCHAR(150) NOT NULL,
                    items_json LONGTEXT NOT NULL,
                    total_mitra DECIMAL(14,2) NOT NULL DEFAULT 0,
                    total_modal_supplier DECIMAL(14,2) NOT NULL DEFAULT 0,
                    total_profit_stokis DECIMAL(14,2) NOT NULL DEFAULT 0,
                    ongkir DECIMAL(14,2) NOT NULL DEFAULT 0,
                    diskon DECIMAL(14,2) NOT NULL DEFAULT 0,
                    tampil_biaya_tambahan TINYINT(1) NOT NULL DEFAULT 0,
                    metode_bayar VARCHAR(30) NOT NULL DEFAULT 'transfer',
                    status_order VARCHAR(30) NOT NULL DEFAULT 'menunggu',
                    status_bayar VARCHAR(30) NOT NULL DEFAULT 'belum_lunas',
                    stok_deducted TINYINT(1) NOT NULL DEFAULT 0,
                    booth_stok_added TINYINT(1) NOT NULL DEFAULT 0,
                    catatan TEXT NULL,
                    created_by_role VARCHAR(20) DEFAULT 'admin',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `);
            await query('ALTER TABLE franchise_orders ADD COLUMN ongkir DECIMAL(14,2) NOT NULL DEFAULT 0').catch(() => {});
            await query('ALTER TABLE franchise_orders ADD COLUMN diskon DECIMAL(14,2) NOT NULL DEFAULT 0').catch(() => {});
            await query('ALTER TABLE franchise_orders ADD COLUMN tampil_biaya_tambahan TINYINT(1) NOT NULL DEFAULT 0').catch(() => {});
            await query("ALTER TABLE franchise_orders ADD COLUMN metode_bayar VARCHAR(30) NOT NULL DEFAULT 'transfer'").catch(() => {});
            await query('ALTER TABLE franchise_orders ADD COLUMN stok_deducted TINYINT(1) NOT NULL DEFAULT 0').catch(() => {});
            await query('ALTER TABLE franchise_orders ADD COLUMN booth_stok_added TINYINT(1) NOT NULL DEFAULT 0').catch(() => {});
            await query(`
                CREATE TABLE IF NOT EXISTS belanja_bahan (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    tanggal DATE NOT NULL,
                    owner_role VARCHAR(20) NOT NULL DEFAULT 'admin',
                    mitra_id INT NULL,
                    sumber VARCHAR(40) NOT NULL DEFAULT 'manual',
                    supplier_nama VARCHAR(150) NULL,
                    items_json LONGTEXT NOT NULL,
                    total_belanja DECIMAL(14,2) NOT NULL DEFAULT 0,
                    catatan TEXT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `);
            await query(`
                CREATE TABLE IF NOT EXISTS keuangan_manual (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    tanggal DATE NOT NULL,
                    scope VARCHAR(20) NOT NULL DEFAULT 'gudang',
                    mitra_id INT NULL,
                    tipe VARCHAR(20) NOT NULL DEFAULT 'keluar',
                    kategori VARCHAR(100) NOT NULL DEFAULT 'Operasional',
                    keterangan VARCHAR(255) NOT NULL,
                    nominal DECIMAL(14,2) NOT NULL DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `);
        }

        // Seed 3 initial rows if empty
        const [cnt] = await query('SELECT COUNT(*) as c FROM franchise_harga_bahan');
        if (cnt[0] && Number(cnt[0].c) === 0) {
            for (const row of memHargaFranchise) {
                await query(
                    `INSERT INTO franchise_harga_bahan (nama_bahan, berat_paket_gram, harga_beli_supplier, harga_markup, jumlah_porsi, harga_mitra_porsi, satuan)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [row.nama_bahan, row.berat_paket_gram, row.harga_beli_supplier, row.harga_markup, row.jumlah_porsi, row.harga_mitra_porsi, row.satuan]
                );
            }
        }
    } catch (e) {
        // Fallback to memory if DB unavailable
    }
}

function computeHargaDerived(row) {
    const berat = Math.max(1, Number(row.berat_paket_gram) || 1000);
    const beli = Number(row.harga_beli_supplier) || 0;
    const markup = Number(row.harga_markup) || beli;
    const porsi = Math.max(1, Number(row.jumlah_porsi) || 1);
    const mitraPorsi = Number(row.harga_mitra_porsi) || 0;
    const modalPorsi = markup / porsi;
    const marginPorsi = mitraPorsi - modalPorsi;
    const hargaPaketMitra = mitraPorsi * porsi;
    const totalUntungPaket = hargaPaketMitra - beli;
    const hargaHalfKg = row.harga_half_kg != null && row.harga_half_kg !== '' ? Number(row.harga_half_kg) : Math.round(hargaPaketMitra * 0.5);
    const hargaQuarterKg = row.harga_quarter_kg != null && row.harga_quarter_kg !== '' ? Number(row.harga_quarter_kg) : Math.round(hargaPaketMitra * 0.25);

    return {
        ...row,
        berat_paket_gram: berat,
        harga_beli_supplier: beli,
        harga_markup: markup,
        jumlah_porsi: porsi,
        harga_mitra_porsi: mitraPorsi,
        modal_porsi: Math.round(modalPorsi * 100) / 100,
        margin_porsi: Math.round(marginPorsi * 100) / 100,
        harga_paket_mitra: Math.round(hargaPaketMitra),
        total_untung_paket: Math.round(totalUntungPaket),
        harga_half_kg_calc: hargaHalfKg,
        harga_quarter_kg_calc: hargaQuarterKg
    };
}

// ============================================================
// 1. HARGA & MARGIN FRANCHISE
// ============================================================
export async function listHargaFranchise(req, res) {
    await ensureFranchiseTables();
    const auth = getAuthUser(req);
    const isAdmin = auth && auth.role === 'admin';

    let rows = [];
    try {
        const [dbRows] = await query('SELECT * FROM franchise_harga_bahan ORDER BY id ASC');
        rows = dbRows || [];
    } catch (e) {
        rows = memHargaFranchise;
    }

    const enriched = rows.map(computeHargaDerived);

    // SECURITY: Hide supplier purchase price & stockist margin from non-admin users (Mitra/Kasir)
    if (!isAdmin) {
        return res.json(enriched.map(r => ({
            id: r.id,
            nama_bahan: r.nama_bahan,
            berat_paket_gram: r.berat_paket_gram,
            jumlah_porsi: r.jumlah_porsi,
            harga_mitra_porsi: r.harga_mitra_porsi,
            harga_paket_mitra: r.harga_paket_mitra,
            harga_half_kg_calc: r.harga_half_kg_calc,
            harga_quarter_kg_calc: r.harga_quarter_kg_calc,
            satuan: r.satuan
        })));
    }

    return res.json(enriched);
}

export async function createHargaFranchise(req, res) {
    await ensureFranchiseTables();
    const {
        barang_id = null,
        nama_bahan = '',
        berat_paket_gram = 1000,
        harga_beli_supplier = 0,
        harga_markup = 0,
        jumlah_porsi = 22,
        harga_mitra_porsi = 0,
        harga_half_kg = null,
        harga_quarter_kg = null,
        satuan = 'gr'
    } = req.body || {};

    if (!nama_bahan.trim()) {
        return res.status(400).json({ error: 'Nama bahan baku wajib diisi' });
    }

    const barangIdVal = barang_id ? Number(barang_id) : null;
    const halfVal = harga_half_kg !== null && harga_half_kg !== '' ? Number(harga_half_kg) : null;
    const quarterVal = harga_quarter_kg !== null && harga_quarter_kg !== '' ? Number(harga_quarter_kg) : null;

    try {
        const [result] = await query(
            `INSERT INTO franchise_harga_bahan
             (barang_id, nama_bahan, berat_paket_gram, harga_beli_supplier, harga_markup, jumlah_porsi, harga_mitra_porsi, harga_half_kg, harga_quarter_kg, satuan)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [barangIdVal, nama_bahan.trim(), Number(berat_paket_gram) || 1000, Number(harga_beli_supplier) || 0, Number(harga_markup) || 0, Number(jumlah_porsi) || 22, Number(harga_mitra_porsi) || 0, halfVal, quarterVal, satuan]
        );
        return res.status(201).json({ success: true, id: result.insertId });
    } catch (e) {
        const item = {
            id: Date.now(),
            barang_id: barangIdVal,
            nama_bahan: nama_bahan.trim(),
            berat_paket_gram: Number(berat_paket_gram) || 1000,
            harga_beli_supplier: Number(harga_beli_supplier) || 0,
            harga_markup: Number(harga_markup) || 0,
            jumlah_porsi: Number(jumlah_porsi) || 22,
            harga_mitra_porsi: Number(harga_mitra_porsi) || 0,
            harga_half_kg: halfVal,
            harga_quarter_kg: quarterVal,
            satuan
        };
        memHargaFranchise.push(item);
        return res.status(201).json({ success: true, id: item.id, data: computeHargaDerived(item) });
    }
}

export async function updateHargaFranchise(req, res) {
    await ensureFranchiseTables();
    const { id } = req.params;
    const {
        barang_id = null,
        nama_bahan = '',
        berat_paket_gram = 1000,
        harga_beli_supplier = 0,
        harga_markup = 0,
        jumlah_porsi = 22,
        harga_mitra_porsi = 0,
        harga_half_kg = null,
        harga_quarter_kg = null,
        satuan = 'gr'
    } = req.body || {};

    const barangIdVal = barang_id ? Number(barang_id) : null;
    const halfVal = harga_half_kg !== null && harga_half_kg !== '' ? Number(harga_half_kg) : null;
    const quarterVal = harga_quarter_kg !== null && harga_quarter_kg !== '' ? Number(harga_quarter_kg) : null;

    try {
        await query(
            `UPDATE franchise_harga_bahan
             SET barang_id = ?, nama_bahan = ?, berat_paket_gram = ?, harga_beli_supplier = ?, harga_markup = ?, jumlah_porsi = ?, harga_mitra_porsi = ?, harga_half_kg = ?, harga_quarter_kg = ?, satuan = ?
             WHERE id = ?`,
            [barangIdVal, nama_bahan.trim(), Number(berat_paket_gram) || 1000, Number(harga_beli_supplier) || 0, Number(harga_markup) || 0, Number(jumlah_porsi) || 22, Number(harga_mitra_porsi) || 0, halfVal, quarterVal, satuan, id]
        );
        return res.json({ success: true });
    } catch (e) {
        const idx = memHargaFranchise.findIndex(x => String(x.id) === String(id));
        if (idx >= 0) {
            memHargaFranchise[idx] = {
                ...memHargaFranchise[idx],
                barang_id: barangIdVal,
                nama_bahan: nama_bahan.trim(),
                berat_paket_gram: Number(berat_paket_gram) || 1000,
                harga_beli_supplier: Number(harga_beli_supplier) || 0,
                harga_markup: Number(harga_markup) || 0,
                jumlah_porsi: Number(jumlah_porsi) || 22,
                harga_mitra_porsi: Number(harga_mitra_porsi) || 0,
                harga_half_kg: halfVal,
                harga_quarter_kg: quarterVal,
                satuan
            };
        }
        return res.json({ success: true });
    }
}

export async function deleteHargaFranchise(req, res) {
    await ensureFranchiseTables();
    const { id } = req.params;
    try {
        await query('DELETE FROM franchise_harga_bahan WHERE id = ?', [id]);
    } catch (e) {
        memHargaFranchise = memHargaFranchise.filter(x => String(x.id) !== String(id));
    }
    return res.json({ success: true });
}

// ============================================================
// 2. ORDER & NOTA MITRA + SINKRONISASI STOK GUDANG
// ============================================================
function isActiveStockOrder(statusOrder) {
    return statusOrder !== 'menunggu' && statusOrder !== 'dibatalkan';
}

async function getMasterHargaList() {
    try {
        const [dbRows] = await query('SELECT * FROM franchise_harga_bahan');
        return dbRows || [];
    } catch {
        return memHargaFranchise;
    }
}

function enrichOrderItems(items, masterHarga) {
    let subtotalItems = 0;
    let totalModalSupplier = 0;
    const enrichedItems = items.map(it => {
        const qty = Math.max(1, Number(it.qty) || 1);
        const beratGram = Math.max(1, Number(it.berat_gram) || 1000);
        const hargaSatuanMitra = Number(it.harga_satuan_mitra) || 0;
        const subtotalMitra = Math.round(hargaSatuanMitra * qty);

        const ref = masterHarga.find(
            m => String(m.id) === String(it.bahan_id) ||
                m.nama_bahan.toLowerCase() === String(it.nama_bahan || '').toLowerCase()
        );
        const refBerat = ref ? Math.max(1, Number(ref.berat_paket_gram) || 1000) : 1000;
        const refBeli = ref ? (Number(ref.harga_beli_supplier) || 0) : 0;
        const modalSubtotal = Math.round((beratGram / refBerat) * refBeli * qty);
        const profitMargin = subtotalMitra - modalSubtotal;

        subtotalItems += subtotalMitra;
        totalModalSupplier += modalSubtotal;

        return {
            bahan_id: it.bahan_id || (ref ? ref.id : null),
            barang_id: it.barang_id || (ref ? ref.barang_id : null) || null,
            nama_bahan: it.nama_bahan || (ref ? ref.nama_bahan : 'Bahan Baku'),
            kemasan_label: it.kemasan_label || `${beratGram} gr`,
            berat_gram: beratGram,
            qty,
            harga_satuan_mitra: hargaSatuanMitra,
            subtotal_mitra: subtotalMitra,
            modal_supplier_subtotal: modalSubtotal,
            profit_margin: profitMargin
        };
    });
    return { enrichedItems, subtotalItems, totalModalSupplier };
}

function isBoothCompletedOrder(statusOrder) {
    return statusOrder === 'selesai';
}

async function adjustWarehouseStock(items, masterHarga, direction) {
    // direction: -1 to deduct stock (order processed/completed), +1 to restore/add stock
    const matches = await resolveBarangMatchesForItems(items, masterHarga);
    for (const { item: it, barangId } of matches) {
        if (!barangId) continue;
        const qty = Math.max(0, Number(it.qty ?? it.qty_beli) || 0);
        const beratGram = Math.max(1, Number(it.berat_gram) || 1000);
        const deltaGram = qty * beratGram * direction;
        if (deltaGram === 0) continue;

        await query(
            'UPDATE barang SET stok_gudang = GREATEST(0, COALESCE(stok_gudang, 0) + ?) WHERE id = ?',
            [deltaGram, barangId]
        ).catch(() => {});
    }
}

async function adjustBoothStock(mitraId, items, masterHarga, direction) {
    if (!mitraId) return;
    const matches = await resolveBarangMatchesForItems(items, masterHarga);
    for (const { item: it, barangId } of matches) {
        if (!barangId) continue;
        const qty = Math.max(0, Number(it.qty ?? it.qty_beli) || 0);
        const beratGram = Math.max(1, Number(it.berat_gram) || 1000);
        const deltaGram = qty * beratGram * direction;
        if (deltaGram === 0) continue;
        await upsertBoothStockDelta(mitraId, barangId, deltaGram).catch(() => {});
    }
}

export async function listOrders(req, res) {
    await ensureFranchiseTables();
    const auth = req.user || getAuthUser(req);
    const isMitra = auth && auth.role === 'mitra';

    let rows = [];
    try {
        if (isMitra) {
            const [dbRows] = await query('SELECT * FROM franchise_orders WHERE mitra_id = ? ORDER BY tanggal DESC, id DESC', [auth.id]);
            rows = dbRows || [];
        } else {
            const [dbRows] = await query('SELECT * FROM franchise_orders ORDER BY tanggal DESC, id DESC');
            rows = dbRows || [];
        }
    } catch (e) {
        rows = isMitra ? memOrders.filter(o => String(o.mitra_id) === String(auth.id)) : memOrders;
    }

    const parsed = rows.map(r => {
        let items = [];
        try { items = typeof r.items_json === 'string' ? JSON.parse(r.items_json) : (r.items_json || []); } catch {}
        const base = {
            id: r.id,
            no_nota: r.no_nota,
            tanggal: r.tanggal instanceof Date ? r.tanggal.toISOString().slice(0, 10) : String(r.tanggal || '').slice(0, 10),
            mitra_id: r.mitra_id,
            nama_mitra: r.nama_mitra,
            items: isMitra ? items.map(({ modal_supplier_subtotal, profit_margin, ...safe }) => safe) : items,
            total_mitra: Number(r.total_mitra) || 0,
            ongkir: Number(r.ongkir) || 0,
            diskon: Number(r.diskon) || 0,
            tampil_biaya_tambahan: Boolean(r.tampil_biaya_tambahan),
            metode_bayar: r.metode_bayar || 'transfer',
            status_order: r.status_order || 'menunggu',
            status_bayar: r.status_bayar || 'belum_lunas',
            stok_deducted: Boolean(r.stok_deducted),
            catatan: r.catatan || '',
            created_by_role: r.created_by_role || 'admin'
        };
        if (!isMitra) {
            base.total_modal_supplier = Number(r.total_modal_supplier) || 0;
            base.total_profit_stokis = Number(r.total_profit_stokis) || 0;
        }
        return base;
    });

    return res.json(parsed);
}

export async function createOrder(req, res) {
    await ensureFranchiseTables();
    const auth = req.user || getAuthUser(req);
    const isMitra = auth && auth.role === 'mitra';
    const {
        tanggal = new Date().toISOString().slice(0, 10),
        mitra_id = null,
        nama_mitra = '',
        items = [],
        ongkir = 0,
        diskon = 0,
        tampil_biaya_tambahan = false,
        metode_bayar = 'transfer',
        status_order = 'selesai',
        status_bayar = 'belum_lunas',
        catatan = ''
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Minimal pilih 1 item bahan baku' });
    }

    const masterHarga = await getMasterHargaList();
    const { enrichedItems, subtotalItems, totalModalSupplier } = enrichOrderItems(items, masterHarga);

    const showExtra = !isMitra && Boolean(tampil_biaya_tambahan);
    const resolvedOngkir = showExtra ? Math.max(0, Number(ongkir) || 0) : 0;
    const resolvedDiskon = showExtra ? Math.max(0, Number(diskon) || 0) : 0;
    const totalMitra = Math.max(0, subtotalItems + resolvedOngkir - resolvedDiskon);
    const totalProfit = totalMitra - totalModalSupplier;

    const noNota = `HT-${tanggal.replace(/-/g, '')}-${String(Math.floor(100 + Math.random() * 900))}`;
    const resolvedMitraId = isMitra ? auth.id : (mitra_id ? Number(mitra_id) : null);
    const resolvedMitraName = isMitra ? (auth.nama_booth || auth.nama || 'Mitra') : (nama_mitra || 'Mitra HALTEA');
    const resolvedStatusOrder = isMitra ? 'menunggu' : status_order;
    const resolvedStatusBayar = isMitra ? 'belum_lunas' : status_bayar;
    const resolvedMetode = showExtra ? (metode_bayar || 'transfer') : 'transfer';
    const shouldDeduct = isActiveStockOrder(resolvedStatusOrder) ? 1 : 0;
    const shouldAddBooth = (resolvedMitraId && isBoothCompletedOrder(resolvedStatusOrder)) ? 1 : 0;

    try {
        const [result] = await query(
            `INSERT INTO franchise_orders
             (no_nota, tanggal, mitra_id, nama_mitra, items_json, total_mitra, total_modal_supplier, total_profit_stokis, ongkir, diskon, tampil_biaya_tambahan, metode_bayar, status_order, status_bayar, stok_deducted, booth_stok_added, catatan, created_by_role)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [noNota, tanggal, resolvedMitraId, resolvedMitraName, JSON.stringify(enrichedItems), totalMitra, totalModalSupplier, totalProfit, resolvedOngkir, resolvedDiskon, showExtra ? 1 : 0, resolvedMetode, resolvedStatusOrder, resolvedStatusBayar, shouldDeduct, shouldAddBooth, catatan, auth?.role || 'admin']
        );
        if (shouldDeduct) {
            await adjustWarehouseStock(enrichedItems, masterHarga, -1);
        }
        if (shouldAddBooth) {
            await adjustBoothStock(resolvedMitraId, enrichedItems, masterHarga, +1);
        }
        return res.status(201).json({
            success: true,
            id: result.insertId,
            no_nota: noNota,
            total_mitra: totalMitra,
            stok_deducted: Boolean(shouldDeduct),
            booth_stok_added: Boolean(shouldAddBooth),
            total_profit_stokis: isMitra ? undefined : totalProfit
        });
    } catch (e) {
        const newOrder = {
            id: Date.now(),
            no_nota: noNota,
            tanggal,
            mitra_id: resolvedMitraId,
            nama_mitra: resolvedMitraName,
            items_json: JSON.stringify(enrichedItems),
            total_mitra: totalMitra,
            total_modal_supplier: totalModalSupplier,
            total_profit_stokis: totalProfit,
            ongkir: resolvedOngkir,
            diskon: resolvedDiskon,
            tampil_biaya_tambahan: showExtra ? 1 : 0,
            metode_bayar: resolvedMetode,
            status_order: resolvedStatusOrder,
            status_bayar: resolvedStatusBayar,
            stok_deducted: shouldDeduct,
            catatan,
            created_by_role: auth?.role || 'admin'
        };
        memOrders.unshift(newOrder);
        return res.status(201).json({ success: true, id: newOrder.id, no_nota: noNota, total_mitra: totalMitra, stok_deducted: Boolean(shouldDeduct) });
    }
}

export async function updateOrder(req, res) {
    await ensureFranchiseTables();
    const { id } = req.params;
    const body = req.body || {};

    try {
        const [rows] = await query('SELECT * FROM franchise_orders WHERE id = ?', [id]);
        if (!rows[0]) return res.status(404).json({ error: 'Order tidak ditemukan' });
        const existing = rows[0];
        let oldItems = [];
        try { oldItems = typeof existing.items_json === 'string' ? JSON.parse(existing.items_json) : (existing.items_json || []); } catch {}

        const masterHarga = await getMasterHargaList();
        const hasNewItems = Array.isArray(body.items) && body.items.length > 0;
        const { enrichedItems, subtotalItems, totalModalSupplier } = hasNewItems
            ? enrichOrderItems(body.items, masterHarga)
            : {
                enrichedItems: oldItems,
                subtotalItems: oldItems.reduce((s, it) => s + (Number(it.subtotal_mitra) || 0), 0),
                totalModalSupplier: Number(existing.total_modal_supplier) || 0
            };

        const showExtra = body.tampil_biaya_tambahan !== undefined ? Boolean(body.tampil_biaya_tambahan) : Boolean(existing.tampil_biaya_tambahan);
        const resolvedOngkir = showExtra ? Math.max(0, Number(body.ongkir !== undefined ? body.ongkir : existing.ongkir) || 0) : 0;
        const resolvedDiskon = showExtra ? Math.max(0, Number(body.diskon !== undefined ? body.diskon : existing.diskon) || 0) : 0;
        const totalMitra = Math.max(0, subtotalItems + resolvedOngkir - resolvedDiskon);
        const totalProfit = totalMitra - totalModalSupplier;

        const nextTanggal = body.tanggal || (existing.tanggal instanceof Date ? existing.tanggal.toISOString().slice(0, 10) : String(existing.tanggal || '').slice(0, 10));
        const nextMitraId = body.mitra_id !== undefined ? (body.mitra_id ? Number(body.mitra_id) : null) : existing.mitra_id;
        const nextMitraName = body.nama_mitra !== undefined ? (body.nama_mitra || 'Mitra HALTEA') : existing.nama_mitra;
        const nextOrder = body.status_order || existing.status_order;
        const nextBayar = body.status_bayar || existing.status_bayar;
        const nextMetode = showExtra ? (body.metode_bayar || existing.metode_bayar || 'transfer') : 'transfer';
        const nextCatatan = body.catatan !== undefined ? body.catatan : (existing.catatan || '');

        const wasDeducted = Boolean(existing.stok_deducted);
        const shouldDeduct = isActiveStockOrder(nextOrder);
        const wasBoothAdded = Boolean(existing.booth_stok_added);
        const shouldAddBooth = Boolean(nextMitraId && isBoothCompletedOrder(nextOrder));

        // Reconcile warehouse & booth stock cleanly without double-deduction
        if (wasDeducted) {
            await adjustWarehouseStock(oldItems, masterHarga, +1);
        }
        if (shouldDeduct) {
            await adjustWarehouseStock(enrichedItems, masterHarga, -1);
        }
        if (wasBoothAdded && existing.mitra_id) {
            await adjustBoothStock(existing.mitra_id, oldItems, masterHarga, -1);
        }
        if (shouldAddBooth) {
            await adjustBoothStock(nextMitraId, enrichedItems, masterHarga, +1);
        }

        await query(
            `UPDATE franchise_orders
             SET tanggal = ?, mitra_id = ?, nama_mitra = ?, items_json = ?, total_mitra = ?, total_modal_supplier = ?, total_profit_stokis = ?, ongkir = ?, diskon = ?, tampil_biaya_tambahan = ?, metode_bayar = ?, status_order = ?, status_bayar = ?, stok_deducted = ?, booth_stok_added = ?, catatan = ?
             WHERE id = ?`,
            [nextTanggal, nextMitraId, nextMitraName, JSON.stringify(enrichedItems), totalMitra, totalModalSupplier, totalProfit, resolvedOngkir, resolvedDiskon, showExtra ? 1 : 0, nextMetode, nextOrder, nextBayar, shouldDeduct ? 1 : 0, shouldAddBooth ? 1 : 0, nextCatatan, id]
        );
        return res.json({ success: true, total_mitra: totalMitra, stok_deducted: shouldDeduct, booth_stok_added: shouldAddBooth });
    } catch (e) {
        const ord = memOrders.find(x => String(x.id) === String(id));
        if (ord) {
            Object.assign(ord, body);
        }
        return res.json({ success: true });
    }
}

export async function updateOrderStatus(req, res) {
    await ensureFranchiseTables();
    const { id } = req.params;
    const { status_order, status_bayar, metode_bayar } = req.body || {};

    try {
        const [rows] = await query('SELECT * FROM franchise_orders WHERE id = ?', [id]);
        if (!rows[0]) return res.status(404).json({ error: 'Order tidak ditemukan' });
        const existing = rows[0];
        const nextOrder = status_order || existing.status_order;
        const nextBayar = status_bayar || existing.status_bayar;
        const nextMetode = metode_bayar || existing.metode_bayar || 'transfer';

        const wasDeducted = Boolean(existing.stok_deducted);
        const shouldDeduct = isActiveStockOrder(nextOrder);
        const wasBoothAdded = Boolean(existing.booth_stok_added);
        const shouldAddBooth = Boolean(existing.mitra_id && isBoothCompletedOrder(nextOrder));
        let items = [];
        try { items = typeof existing.items_json === 'string' ? JSON.parse(existing.items_json) : (existing.items_json || []); } catch {}

        if (wasDeducted !== shouldDeduct || wasBoothAdded !== shouldAddBooth) {
            const masterHarga = await getMasterHargaList();
            if (wasDeducted !== shouldDeduct) {
                await adjustWarehouseStock(items, masterHarga, shouldDeduct ? -1 : +1);
            }
            if (wasBoothAdded !== shouldAddBooth && existing.mitra_id) {
                await adjustBoothStock(existing.mitra_id, items, masterHarga, shouldAddBooth ? +1 : -1);
            }
        }

        await query(
            'UPDATE franchise_orders SET status_order = ?, status_bayar = ?, metode_bayar = ?, stok_deducted = ?, booth_stok_added = ? WHERE id = ?',
            [nextOrder, nextBayar, nextMetode, shouldDeduct ? 1 : 0, shouldAddBooth ? 1 : 0, id]
        );
        return res.json({ success: true, status_order: nextOrder, status_bayar: nextBayar, stok_deducted: shouldDeduct, booth_stok_added: shouldAddBooth });
    } catch (e) {
        const ord = memOrders.find(x => String(x.id) === String(id));
        if (ord) {
            if (status_order) ord.status_order = status_order;
            if (status_bayar) ord.status_bayar = status_bayar;
            if (metode_bayar) ord.metode_bayar = metode_bayar;
            ord.stok_deducted = isActiveStockOrder(ord.status_order) ? 1 : 0;
        }
        return res.json({ success: true });
    }
}

export async function deleteOrder(req, res) {
    await ensureFranchiseTables();
    const { id } = req.params;
    try {
        const [rows] = await query('SELECT * FROM franchise_orders WHERE id = ?', [id]);
        if (rows[0]) {
            let items = [];
            try { items = typeof rows[0].items_json === 'string' ? JSON.parse(rows[0].items_json) : (rows[0].items_json || []); } catch {}
            const masterHarga = await getMasterHargaList();
            if (Boolean(rows[0].stok_deducted)) {
                await adjustWarehouseStock(items, masterHarga, +1);
            }
            if (Boolean(rows[0].booth_stok_added) && rows[0].mitra_id) {
                await adjustBoothStock(rows[0].mitra_id, items, masterHarga, -1);
            }
        }
        await query('DELETE FROM franchise_orders WHERE id = ?', [id]);
    } catch (e) {
        memOrders = memOrders.filter(x => String(x.id) !== String(id));
    }
    return res.json({ success: true });
}

// ============================================================
// 3. BELANJA BAHAN BAKU
// ============================================================
export async function listBelanja(req, res) {
    await ensureFranchiseTables();
    const auth = req.user || getAuthUser(req);
    const isMitra = auth && auth.role === 'mitra';

    let rows = [];
    try {
        if (isMitra) {
            const [dbRows] = await query("SELECT * FROM belanja_bahan WHERE owner_role = 'mitra' AND mitra_id = ? ORDER BY tanggal DESC, id DESC", [auth.id]);
            rows = dbRows || [];
        } else {
            const [dbRows] = await query("SELECT * FROM belanja_bahan WHERE owner_role = 'admin' ORDER BY tanggal DESC, id DESC");
            rows = dbRows || [];
        }
    } catch (e) {
        rows = isMitra
            ? memBelanja.filter(b => b.owner_role === 'mitra' && String(b.mitra_id) === String(auth.id))
            : memBelanja.filter(b => b.owner_role === 'admin');
    }

    return res.json(rows.map(r => {
        let items = [];
        try { items = typeof r.items_json === 'string' ? JSON.parse(r.items_json) : (r.items_json || []); } catch {}
        return {
            id: r.id,
            tanggal: r.tanggal instanceof Date ? r.tanggal.toISOString().slice(0, 10) : String(r.tanggal || '').slice(0, 10),
            owner_role: r.owner_role,
            mitra_id: r.mitra_id,
            sumber: r.sumber,
            supplier_nama: r.supplier_nama || '',
            items,
            total_belanja: Number(r.total_belanja) || 0,
            catatan: r.catatan || ''
        };
    }));
}

export async function createBelanja(req, res) {
    await ensureFranchiseTables();
    const auth = req.user || getAuthUser(req);
    const ownerRole = auth?.role === 'mitra' ? 'mitra' : 'admin';
    const mitraId = ownerRole === 'mitra' ? auth.id : null;
    const {
        tanggal = new Date().toISOString().slice(0, 10),
        sumber = 'manual',
        supplier_nama = '',
        items = [],
        catatan = ''
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Daftar belanja tidak boleh kosong' });
    }

    let totalBelanja = 0;
    const cleanItems = items.map(it => {
        const qtyBeli = Math.max(0, Number(it.qty_beli) || 0);
        const beratGram = Math.max(1, Number(it.berat_gram) || 1000);
        const hargaAktual = Math.max(0, Number(it.harga_aktual) || 0);
        const subtotal = Math.round(qtyBeli * hargaAktual);
        totalBelanja += subtotal;
        return {
            barang_id: it.barang_id || null,
            bahan_id: it.bahan_id || null,
            nama_bahan: it.nama_bahan || 'Bahan Baku',
            kemasan_label: it.kemasan_label || `${beratGram} gr`,
            satuan: it.satuan || 'Paket',
            berat_gram: beratGram,
            total_gram: Math.round(qtyBeli * beratGram),
            qty_saran: Number(it.qty_saran) || 0,
            qty_beli: qtyBeli,
            harga_estimasi: Number(it.harga_estimasi) || 0,
            harga_aktual: hargaAktual,
            harga_per_gram: Math.round((hargaAktual / beratGram) * 100) / 100,
            subtotal
        };
    });

    try {
        const [result] = await query(
            `INSERT INTO belanja_bahan (tanggal, owner_role, mitra_id, sumber, supplier_nama, items_json, total_belanja, catatan)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [tanggal, ownerRole, mitraId, sumber, supplier_nama, JSON.stringify(cleanItems), totalBelanja, catatan]
        );

        // Automatically increase Gudang stock (admin) or Booth stock (mitra)
        const masterHarga = await getMasterHargaList();
        if (ownerRole === 'admin') {
            await adjustWarehouseStock(cleanItems, masterHarga, +1);
        } else if (ownerRole === 'mitra' && mitraId) {
            await adjustBoothStock(mitraId, cleanItems, masterHarga, +1);
        }

        return res.status(201).json({ success: true, id: result.insertId, total_belanja: totalBelanja });
    } catch (e) {
        const item = {
            id: Date.now(),
            tanggal,
            owner_role: ownerRole,
            mitra_id: mitraId,
            sumber,
            supplier_nama,
            items_json: JSON.stringify(cleanItems),
            total_belanja: totalBelanja,
            catatan
        };
        memBelanja.unshift(item);
        return res.status(201).json({ success: true, id: item.id, total_belanja: totalBelanja });
    }
}

export async function deleteBelanja(req, res) {
    await ensureFranchiseTables();
    const { id } = req.params;
    try {
        await query('DELETE FROM belanja_bahan WHERE id = ?', [id]);
    } catch (e) {
        memBelanja = memBelanja.filter(x => String(x.id) !== String(id));
    }
    return res.json({ success: true });
}

// ============================================================
// 4. KEUANGAN MANUAL (BIAYA OPERASIONAL / PEMASUKAN LAIN)
// ============================================================
export async function listKeuanganManual(req, res) {
    await ensureFranchiseTables();
    const auth = req.user || getAuthUser(req);
    const isMitra = auth && auth.role === 'mitra';

    let rows = [];
    try {
        if (isMitra) {
            const [dbRows] = await query("SELECT * FROM keuangan_manual WHERE scope = 'booth' AND mitra_id = ? ORDER BY tanggal DESC, id DESC", [auth.id]);
            rows = dbRows || [];
        } else {
            const [dbRows] = await query("SELECT * FROM keuangan_manual WHERE scope = 'gudang' ORDER BY tanggal DESC, id DESC");
            rows = dbRows || [];
        }
    } catch (e) {
        rows = isMitra
            ? memKeuanganManual.filter(k => k.scope === 'booth' && String(k.mitra_id) === String(auth.id))
            : memKeuanganManual.filter(k => k.scope === 'gudang');
    }

    return res.json(rows.map(r => ({
        id: r.id,
        tanggal: r.tanggal instanceof Date ? r.tanggal.toISOString().slice(0, 10) : String(r.tanggal || '').slice(0, 10),
        scope: r.scope,
        mitra_id: r.mitra_id,
        tipe: r.tipe,
        kategori: r.kategori,
        keterangan: r.keterangan,
        nominal: Number(r.nominal) || 0
    })));
}

export async function createKeuanganManual(req, res) {
    await ensureFranchiseTables();
    const auth = req.user || getAuthUser(req);
    const isMitra = auth && auth.role === 'mitra';
    const scope = isMitra ? 'booth' : 'gudang';
    const mitraId = isMitra ? auth.id : null;

    const {
        tanggal = new Date().toISOString().slice(0, 10),
        tipe = 'keluar',
        kategori = 'Operasional',
        keterangan = '',
        nominal = 0
    } = req.body || {};

    if (!keterangan.trim() || Number(nominal) <= 0) {
        return res.status(400).json({ error: 'Keterangan dan nominal wajib diisi' });
    }

    try {
        const [result] = await query(
            `INSERT INTO keuangan_manual (tanggal, scope, mitra_id, tipe, kategori, keterangan, nominal)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [tanggal, scope, mitraId, tipe === 'masuk' ? 'masuk' : 'keluar', kategori.trim() || 'Operasional', keterangan.trim(), Number(nominal)]
        );
        return res.status(201).json({ success: true, id: result.insertId });
    } catch (e) {
        const row = {
            id: Date.now(),
            tanggal,
            scope,
            mitra_id: mitraId,
            tipe: tipe === 'masuk' ? 'masuk' : 'keluar',
            kategori: kategori.trim() || 'Operasional',
            keterangan: keterangan.trim(),
            nominal: Number(nominal)
        };
        memKeuanganManual.unshift(row);
        return res.status(201).json({ success: true, id: row.id });
    }
}

export async function deleteKeuanganManual(req, res) {
    await ensureFranchiseTables();
    const { id } = req.params;
    try {
        await query('DELETE FROM keuangan_manual WHERE id = ?', [id]);
    } catch (e) {
        memKeuanganManual = memKeuanganManual.filter(x => String(x.id) !== String(id));
    }
    return res.json({ success: true });
}
