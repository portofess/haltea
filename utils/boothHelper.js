import { query, isPostgres } from '../config/database.js';

export function resolveEffectiveMitraId(user, requestedMitraId = null) {
    if (!user) return null;
    if (user.role === 'mitra') return parseInt(user.id, 10);
    if (user.role === 'kasir') return user.mitra_id ? parseInt(user.mitra_id, 10) : null;
    if (user.role === 'admin' && requestedMitraId !== null && requestedMitraId !== '' && requestedMitraId !== 'all') {
        const parsed = parseInt(String(requestedMitraId).replace(/^mitra_/, ''), 10);
        return isNaN(parsed) ? null : parsed;
    }
    return null;
}

let multiBoothChecked = false;
export async function ensureMultiBoothSchema() {
    if (multiBoothChecked) return;
    multiBoothChecked = true;
    try {
        if (isPostgres) {
            await query(`
                CREATE TABLE IF NOT EXISTS stok_booth (
                    id SERIAL PRIMARY KEY,
                    mitra_id INT NOT NULL,
                    id_barang INT NOT NULL,
                    stok_booth DOUBLE PRECISION DEFAULT 0,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE (mitra_id, id_barang)
                )
            `).catch(() => {});
            await query('ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS total_bayar INT NULL').catch(() => {});
            await query('ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS mitra_id INT NULL').catch(() => {});
            await query('ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS kasir_id INT NULL').catch(() => {});
            await query('ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS nama_booth VARCHAR(120) NULL').catch(() => {});
            await query('ALTER TABLE absensi ADD COLUMN IF NOT EXISTS mitra_id INT NULL').catch(() => {});
            await query('ALTER TABLE absensi ADD COLUMN IF NOT EXISTS nama_booth VARCHAR(120) NULL').catch(() => {});
            await query('ALTER TABLE franchise_orders ADD COLUMN IF NOT EXISTS booth_stok_added SMALLINT NOT NULL DEFAULT 0').catch(() => {});
            await query(`
                CREATE TABLE IF NOT EXISTS import_batches (
                    id SERIAL PRIMARY KEY,
                    batch_name VARCHAR(255) NOT NULL,
                    backup_data TEXT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `).catch(() => {});
        } else {
            await query(`
                CREATE TABLE IF NOT EXISTS stok_booth (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    mitra_id INT NOT NULL,
                    id_barang INT NOT NULL,
                    stok_booth DOUBLE DEFAULT 0,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY uniq_mitra_barang (mitra_id, id_barang)
                )
            `).catch(() => {});
            await query('ALTER TABLE transaksi ADD COLUMN total_bayar INT NULL').catch(() => {});
            await query('ALTER TABLE transaksi ADD COLUMN mitra_id INT NULL').catch(() => {});
            await query('ALTER TABLE transaksi ADD COLUMN kasir_id INT NULL').catch(() => {});
            await query('ALTER TABLE transaksi ADD COLUMN nama_booth VARCHAR(120) NULL').catch(() => {});
            await query('ALTER TABLE absensi ADD COLUMN mitra_id INT NULL').catch(() => {});
            await query('ALTER TABLE absensi ADD COLUMN nama_booth VARCHAR(120) NULL').catch(() => {});
            await query('ALTER TABLE franchise_orders ADD COLUMN booth_stok_added TINYINT(1) NOT NULL DEFAULT 0').catch(() => {});
        }
    } catch {
        // Ignore if DB offline
    }
}

export async function upsertBoothStockDelta(mitraId, idBarang, deltaGram) {
    if (!mitraId || !idBarang) return;
    await ensureMultiBoothSchema();
    const delta = Number(deltaGram) || 0;
    const [existing] = await query(
        'SELECT id, stok_booth FROM stok_booth WHERE mitra_id = ? AND id_barang = ?',
        [mitraId, idBarang]
    ).catch(() => [[]]);

    if (existing && existing[0]) {
        const nextStok = Math.max(0, (parseFloat(existing[0].stok_booth) || 0) + delta);
        await query('UPDATE stok_booth SET stok_booth = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [nextStok, existing[0].id]);
    } else {
        const initStok = Math.max(0, delta);
        await query(
            'INSERT INTO stok_booth (mitra_id, id_barang, stok_booth) VALUES (?, ?, ?)',
            [mitraId, idBarang, initStok]
        );
    }
}

export async function resolveBarangMatchesForItems(items, masterHarga = []) {
    if (!Array.isArray(items) || items.length === 0) return [];
    const [barangRows] = await query('SELECT id, nama_barang FROM barang').catch(() => [[]]);
    const list = barangRows || [];

    return items.map(it => {
        const ref = (masterHarga || []).find(
            m => String(m.id) === String(it.bahan_id) ||
                (m.nama_bahan || '').toLowerCase() === String(it.nama_bahan || '').toLowerCase()
        );
        let barangId = it.barang_id || ref?.barang_id || null;
        if (!barangId) {
            const nama = (it.nama_bahan || ref?.nama_bahan || '').trim().toLowerCase();
            if (nama) {
                const exact = list.find(b => (b.nama_barang || '').toLowerCase() === nama);
                const fuzzy = exact || list.find(b =>
                    (b.nama_barang || '').toLowerCase().includes(nama) ||
                    nama.includes((b.nama_barang || '').toLowerCase())
                );
                if (fuzzy) barangId = fuzzy.id;
            }
        }
        return { item: it, barangId };
    });
}
