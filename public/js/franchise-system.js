// ============================================================
// HALTEA FRANCHISE, BELANJA & KEUANGAN TERPADU (3-ROLE SYSTEM)
// Mendukung: Admin (Gudang Pusat), Mitra (Booth), & Kasir
// ============================================================

(function () {
    'use strict';

    // ----- Helpers -----
    const rp = (n) => {
        const val = Math.round(Number(n) || 0);
        const sign = val < 0 ? '-' : '';
        return sign + 'Rp ' + Math.abs(val).toLocaleString('id-ID');
    };
    const todayISO = () => new Date().toISOString().slice(0, 10);
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

    // Clean White Minimalist Input Classes (tanpa warna-warni membingungkan)
    const CLS_WAJIB = 'bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-gray-900 dark:focus:border-gray-400';
    const CLS_AUTO = 'bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-semibold cursor-not-allowed';
    const CLS_EDITABLE = 'bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-gray-900 dark:focus:border-gray-400';

    function renderColorLegend() {
        return '';
    }

    function getRole() {
        return (window.currentUser && window.currentUser.role) || 'kasir';
    }
    function getUser() {
        return window.currentUser || { id: 1, role: 'admin', nama: 'Admin Gudang Pusat' };
    }

    // Local state
    let stateHarga = [];
    let stateOrders = [];
    let stateBelanja = [];
    let stateKeuManual = [];
    let stateMitraUsers = [];
    let stateBarangList = [];
    let notaDraftItems = [];
    let belanjaDraftItems = [];
    let activeHargaTab = 'daftar';
    let activeBelanjaTab = 'utama';
    let activeKeuTab = 'ringkasan';
    let activeKeuPeriod = 'this_month';

    // Clean Order & Report Tab State
    let orderForm = {
        editId: null,
        editNoNota: '',
        mitra_id: '',
        nama_mitra: '',
        tanggal: todayISO(),
        status_order: 'diproses',
        status_bayar: 'belum_lunas',
        metode_bayar: 'transfer',
        tampil_biaya_tambahan: false,
        ongkir: 0,
        diskon: 0,
        catatan: '',
        items: []
    };
    let orderFilter = {
        mode: 'all', // all | today | date | range
        date: todayISO(),
        start: '',
        end: '',
        mitra: 'all',
        status_order: 'all',
        status_bayar: 'all',
        search: ''
    };
    let laporanFilter = {
        mode: 'this_month', // this_month | today | last_7_days | range | all
        start: '',
        end: '',
        mitra: 'all',
        section: 'all' // all | tanggal | mitra | bahan
    };

    // ----- Data Fetchers -----
    async function fetchHargaFranchise() {
        const res = await apiFetch('/api/franchise/harga');
        stateHarga = res && res.ok ? await res.json() : [];
        return stateHarga;
    }
    async function fetchOrders() {
        const res = await apiFetch('/api/franchise/orders');
        stateOrders = res && res.ok ? await res.json() : [];
        return stateOrders;
    }
    async function fetchBelanja() {
        const res = await apiFetch('/api/belanja');
        stateBelanja = res && res.ok ? await res.json() : [];
        return stateBelanja;
    }
    async function fetchKeuManual() {
        const res = await apiFetch('/api/keuangan/manual');
        stateKeuManual = res && res.ok ? await res.json() : [];
        return stateKeuManual;
    }
    async function fetchMitraUsers() {
        try {
            const res = await apiFetch('/api/users');
            const users = res && res.ok ? await res.json() : [];
            stateMitraUsers = Array.isArray(users) ? users.filter(u => u.role === 'mitra') : [];
        } catch {
            stateMitraUsers = [];
        }
        return stateMitraUsers;
    }
    async function fetchBarangList() {
        try {
            const res = await apiFetch('/api/barang');
            const rows = res && res.ok ? await res.json() : [];
            stateBarangList = Array.isArray(rows) ? rows : [];
        } catch {
            stateBarangList = [];
        }
        return stateBarangList;
    }

    // Price helper for any packaging (1000g, 500g, 250g, or custom grams)
    function calcHargaKemasan(bahan, beratGram) {
        if (!bahan) return 0;
        const baseGram = Math.max(1, Number(bahan.berat_paket_gram) || 1000);
        const fullPrice = Number(bahan.harga_paket_mitra) || ((Number(bahan.harga_mitra_porsi) || 0) * (Number(bahan.jumlah_porsi) || 22));
        if (beratGram === 1000 && baseGram === 1000) return Math.round(fullPrice);
        if (beratGram === 500 && baseGram === 1000 && bahan.harga_half_kg_calc) return Math.round(Number(bahan.harga_half_kg_calc));
        if (beratGram === 250 && baseGram === 1000 && bahan.harga_quarter_kg_calc) return Math.round(Number(bahan.harga_quarter_kg_calc));
        return Math.round((beratGram / baseGram) * fullPrice);
    }

    function calcBeliKemasan(bahan, beratGram) {
        if (!bahan) return 0;
        const baseGram = Math.max(1, Number(bahan.berat_paket_gram) || 1000);
        const beli = Number(bahan.harga_beli_supplier) || 0;
        return Math.round((beratGram / baseGram) * beli);
    }

    function formatKemasanLabel(gram) {
        const g = Number(gram) || 1000;
        if (g === 1000) return '1 kg (1000 gr)';
        if (g === 500) return '½ kg (500 gr)';
        if (g === 250) return '¼ kg (250 gr)';
        return `Custom (${g} gr)`;
    }

    // ============================================================
    // 1. HALAMAN HARGA & MARGIN FRANCHISE (ADMIN ONLY)
    // ============================================================
    async function loadHargaFranchisePage() {
        const container = document.getElementById('page-harga-franchise');
        if (!container) return;

        if (getRole() !== 'admin') {
            container.innerHTML = `<div class="p-8 text-center text-red-600 font-bold">Halaman ini khusus Admin Gudang Pusat.</div>`;
            return;
        }

        await Promise.all([fetchHargaFranchise(), fetchOrders(), fetchMitraUsers(), fetchBarangList()]);
        renderHargaFranchisePage();
    }

    function renderHargaFranchisePage() {
        const container = document.getElementById('page-harga-franchise');
        if (!container) return;

        const isMinimalistTab = activeHargaTab === 'orders' || activeHargaTab === 'laporan';
        const totalBahan = stateHarga.length;
        const avgMarginPorsi = totalBahan
            ? Math.round(stateHarga.reduce((s, b) => s + (Number(b.margin_porsi) || 0), 0) / totalBahan)
            : 0;
        const totalNotaPending = stateOrders.filter(o => o.status_order === 'menunggu').length;
        const totalProfitAll = stateOrders.filter(o => o.status_order !== 'dibatalkan').reduce((s, o) => s + (Number(o.total_profit_stokis) || 0), 0);

        const tabBtnCls = (tab) => {
            const active = activeHargaTab === tab;
            if (isMinimalistTab) {
                return active
                    ? 'bg-gray-900 text-white border border-gray-900'
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50';
            }
            return active
                ? 'bg-red-600 text-white shadow-md shadow-red-500/20'
                : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700';
        };

        let bodyHtml = '';
        if (activeHargaTab === 'daftar') bodyHtml = renderTabDaftarHarga();
        else if (activeHargaTab === 'nota') bodyHtml = renderTabNotaMitra();
        else if (activeHargaTab === 'orders') bodyHtml = renderTabOrdersMinimal();
        else if (activeHargaTab === 'laporan') bodyHtml = renderTabLaporanOrderMinimal();

        // Render unified Franchise child tabs into the attached header sub-navigation bar
        const subnavBar = document.getElementById('top-subnav-bar');
        if (subnavBar) {
            subnavBar.classList.remove('hidden');
            subnavBar.innerHTML = `
                <button type="button" onclick="FranchiseApp.switchHargaTab('daftar')" class="subnav-tab ${activeHargaTab === 'daftar' ? 'active' : ''}">
                    <i class="fas fa-table text-[11px]"></i><span>Harga & Margin</span>
                </button>
                <button type="button" onclick="FranchiseApp.switchHargaTab('orders')" class="subnav-tab ${activeHargaTab === 'orders' ? 'active' : ''}">
                    <i class="fas fa-clipboard-list text-[11px]"></i><span>Order & Nota Mitra</span>
                    ${totalNotaPending > 0 ? `<span class="px-1.5 py-0.2 text-[10px] rounded-full bg-red-100 text-red-700 font-bold">${totalNotaPending}</span>` : ''}
                </button>
                <button type="button" onclick="FranchiseApp.switchHargaTab('laporan')" class="subnav-tab ${activeHargaTab === 'laporan' ? 'active' : ''}">
                    <i class="fas fa-chart-bar text-[11px]"></i><span>Rekap Order</span>
                </button>
                <button type="button" onclick="FranchiseApp.switchHargaTab('nota')" class="subnav-tab ${activeHargaTab === 'nota' ? 'active' : ''}">
                    <i class="fas fa-receipt text-[11px]"></i><span>Cetak Nota</span>
                </button>
                <button type="button" onclick="showPage('belanja_bahan')" class="subnav-tab">
                    <i class="fas fa-truck-loading text-[11px]"></i><span>Belanja Supplier</span>
                </button>`;
        }

        container.innerHTML = `
        <div class="mb-5">
            <h1 class="text-lg sm:text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2 flex-wrap">
                ${isMinimalistTab ? '<i class="fas fa-layer-group text-gray-700 dark:text-gray-200"></i>' : '<i class="fas fa-tags text-gray-700 dark:text-gray-200"></i>'}
                <span class="whitespace-nowrap">${isMinimalistTab ? (activeHargaTab === 'orders' ? 'Input & Daftar Order Franchise' : 'Laporan Khusus Order Franchise') : 'Rincian Harga & Margin Franchise'}</span>
                ${!isMinimalistTab ? '<span class="whitespace-nowrap inline-flex items-center text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300 border border-red-200/70 dark:border-red-800/50">Khusus Admin</span>' : ''}
            </h1>
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                ${activeHargaTab === 'orders'
                    ? 'Catat order mitra per tanggal dan sinkronkan stok gudang otomatis.'
                    : activeHargaTab === 'laporan'
                    ? 'Rekap order franchise per tanggal, mitra/booth, dan pemakaian varian bahan.'
                    : activeHargaTab === 'nota'
                    ? 'Buat & cetak nota permintaan bahan baku untuk mitra.'
                    : 'Harga beli supplier, margin stokis per porsi/paket, dan simulasi kemasan.'}
            </p>
        </div>

        ${isMinimalistTab ? '' : `
        ${renderColorLegend()}

        <!-- KPI Ringkas -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <div class="glass-stat rounded-2xl p-4" style="--accent:#ef4444">
                <p class="text-[11px] font-semibold text-gray-400 uppercase">Total Bahan Franchise</p>
                <h3 class="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mt-1">${totalBahan} Bahan</h3>
                <p class="text-[10px] text-gray-400">Aktif dijual ke mitra</p>
            </div>
            <div class="glass-stat rounded-2xl p-4" style="--accent:#10b981">
                <p class="text-[11px] font-semibold text-gray-400 uppercase">Rata-rata Untung / Porsi</p>
                <h3 class="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">${rp(avgMarginPorsi)}</h3>
                <p class="text-[10px] text-gray-400">Margin bersih stokis</p>
            </div>
            <div class="glass-stat rounded-2xl p-4" style="--accent:#f59e0b">
                <p class="text-[11px] font-semibold text-gray-400 uppercase">Order Mitra Menunggu</p>
                <h3 class="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">${totalNotaPending} Order</h3>
                <p class="text-[10px] text-gray-400">Perlu diproses & cetak nota</p>
            </div>
            <div class="glass-stat rounded-2xl p-4" style="--accent:#3b82f6">
                <p class="text-[11px] font-semibold text-gray-400 uppercase">Total Profit Stokis</p>
                <h3 class="text-xl sm:text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">${rp(totalProfitAll)}</h3>
                <p class="text-[10px] text-gray-400">Dari seluruh nota mitra</p>
            </div>
        </div>`}

        <div id="harga-franchise-tab-body">
            ${bodyHtml}
        </div>`;
    }

    function renderTabDaftarHarga() {
        const rowsHtml = stateHarga.length === 0
            ? `<tr><td colspan="11" class="py-10 text-center text-gray-400">Belum ada data bahan baku franchise. Klik "Tambah Bahan Baku" untuk mulai.</td></tr>`
            : stateHarga.map((b, i) => {
                const beratPaket = Math.max(1, Number(b.berat_paket_gram) || 1000);
                const porsi = Math.max(1, Number(b.jumlah_porsi) || 1);
                const gramPerPorsi = Math.round((beratPaket / porsi) * 10) / 10;
                const beliPerGram = Math.round(((Number(b.harga_beli_supplier) || 0) / beratPaket) * 10) / 10;
                const markupPerGram = Math.round(((Number(b.harga_markup) || 0) / beratPaket) * 10) / 10;
                const jualPerGram = Math.round(((Number(b.harga_paket_mitra) || 0) / beratPaket) * 10) / 10;
                return `
                <tr class="hover:bg-gray-50/70 dark:hover:bg-gray-800/40 transition border-b border-gray-100 dark:border-gray-800">
                    <td class="px-3 py-3 text-center text-gray-400 font-mono text-xs">${i + 1}</td>
                    <td class="px-3 py-3 font-bold text-gray-900 dark:text-white">
                        <div>${esc(b.nama_bahan)}</div>
                        <div class="text-[10px] text-gray-400 font-normal">Paket: ${beratPaket.toLocaleString('id-ID')} gr (${gramPerPorsi} gr/sachet)</div>
                    </td>
                    <td class="px-3 py-3 text-right font-semibold text-gray-900 dark:text-gray-100">
                        <div>${rp(b.harga_beli_supplier)}</div>
                        <div class="text-[10px] text-gray-400 font-normal">${rp(beliPerGram)}/gr</div>
                    </td>
                    <td class="px-3 py-3 text-right font-semibold text-gray-900 dark:text-gray-100">
                        <div>${rp(b.harga_markup)}</div>
                        <div class="text-[10px] text-gray-400 font-normal">${rp(markupPerGram)}/gr</div>
                    </td>
                    <td class="px-3 py-3 text-center font-bold text-gray-900 dark:text-gray-100">${porsi}</td>
                    <td class="px-3 py-3 text-right text-gray-700 dark:text-gray-300 font-semibold">${rp(b.modal_porsi)}</td>
                    <td class="px-3 py-3 text-right font-bold text-gray-900 dark:text-gray-100">
                        <div>${rp(b.harga_mitra_porsi)}</div>
                        <div class="text-[10px] text-gray-400 font-normal">${rp(jualPerGram)}/gr</div>
                    </td>
                    <td class="px-3 py-3 text-right text-gray-900 dark:text-gray-100 font-bold">${rp(b.margin_porsi)}</td>
                    <td class="px-3 py-3 text-right text-gray-900 dark:text-white font-bold">
                        <div>${rp(b.harga_paket_mitra)}</div>
                        <div class="text-[10px] text-gray-500 font-normal">Untung: ${rp(b.total_untung_paket)}</div>
                    </td>
                    <td class="px-3 py-3 text-xs text-gray-700 dark:text-gray-300">
                        <div class="flex flex-col gap-0.5 text-[11px]">
                            <span><b>1 kg:</b> ${rp(b.harga_paket_mitra)}</span>
                            <span><b>½ kg:</b> ${rp(b.harga_half_kg_calc)}</span>
                            <span><b>¼ kg:</b> ${rp(b.harga_quarter_kg_calc)}</span>
                        </div>
                    </td>
                    <td class="px-3 py-3 text-center whitespace-nowrap">
                        <button onclick="FranchiseApp.openHargaModal(${b.id})" class="px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 font-semibold text-xs mr-1 cursor-pointer" title="Edit">
                            <i class="fas fa-pen"></i>
                        </button>
                        <button onclick="FranchiseApp.deleteHarga(${b.id}, '${esc(b.nama_bahan)}')" class="px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-500 hover:text-gray-900 hover:bg-gray-50 font-semibold text-xs cursor-pointer" title="Hapus">
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                </tr>`;
            }).join('');

        return `
        <div class="bg-white dark:bg-gray-900 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 mb-5">
            <div class="p-4 border-b border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h3 class="font-bold text-gray-900 dark:text-white text-sm">Tabel Rincian Harga Bahan Baku Franchise</h3>
                    <p class="text-[11px] text-gray-500">Klik tombol edit untuk mengatur harga per paket, per gram, maupun simulasi gramasi custom (misal 650 gr).</p>
                </div>
                <button onclick="FranchiseApp.openHargaModal(null)" class="bg-gray-900 hover:bg-black text-white font-semibold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto">
                    <i class="fas fa-plus"></i> Tambah Bahan Baku
                </button>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-xs">
                    <thead>
                        <tr class="text-[11px] uppercase text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-700">
                            <th class="px-3 py-3 text-center w-10">No</th>
                            <th class="px-3 py-3 text-left">Bahan Baku</th>
                            <th class="px-3 py-3 text-right">Beli Supplier</th>
                            <th class="px-3 py-3 text-right">Harga Markup</th>
                            <th class="px-3 py-3 text-center">Isi Porsi</th>
                            <th class="px-3 py-3 text-right">Modal / Porsi</th>
                            <th class="px-3 py-3 text-right">Harga Mitra / Porsi</th>
                            <th class="px-3 py-3 text-right">Untung / Porsi</th>
                            <th class="px-3 py-3 text-right">Harga Paket Mitra</th>
                            <th class="px-3 py-3 text-left">Kemasan (1kg / ½ / ¼)</th>
                            <th class="px-3 py-3 text-center">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
        </div>

        <!-- Kalkulator Cepat Custom Gram & Sachet -->
        <div class="bg-white dark:bg-gray-900 rounded-2xl p-4 sm:p-5 border border-gray-200 dark:border-gray-800">
            <div class="flex items-center gap-2 mb-3">
                <i class="fas fa-calculator text-gray-700 dark:text-gray-300"></i>
                <h3 class="font-bold text-sm text-gray-900 dark:text-white">Simulasi Cepat Gramasi Custom & Kelipatan (1 kg, ½ kg, ¼ kg, 650 gr, atau Pcs Sachet)</h3>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Pilih Bahan Baku</label>
                    <select id="sim-bahan-id" onchange="FranchiseApp.updateSimulasiGram('gram')" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_WAJIB}">
                        ${stateHarga.map(b => `<option value="${b.id}">${esc(b.nama_bahan)}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Berat Custom (Gram)</label>
                    <input type="number" id="sim-gram-input" value="650" min="1" oninput="FranchiseApp.updateSimulasiGram('gram')" class="w-full rounded-xl px-3 py-2 text-xs font-bold ${CLS_WAJIB}">
                    <div class="flex flex-wrap gap-1 mt-1.5">
                        <button type="button" onclick="FranchiseApp.setSimGram(250)" class="px-2 py-0.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-[10px] font-semibold cursor-pointer">250 gr</button>
                        <button type="button" onclick="FranchiseApp.setSimGram(500)" class="px-2 py-0.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-[10px] font-semibold cursor-pointer">500 gr</button>
                        <button type="button" onclick="FranchiseApp.setSimGram(650)" class="px-2 py-0.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-[10px] font-semibold cursor-pointer">650 gr</button>
                        <button type="button" onclick="FranchiseApp.setSimGram(1000)" class="px-2 py-0.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-[10px] font-semibold cursor-pointer">1 kg</button>
                    </div>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Atau Jumlah Sachet (Pcs)</label>
                    <input type="number" id="sim-pcs-input" value="14" min="0.1" step="0.1" oninput="FranchiseApp.updateSimulasiGram('pcs')" class="w-full rounded-xl px-3 py-2 text-xs font-bold ${CLS_WAJIB}">
                    <p id="sim-per-gram-info" class="text-[10px] text-gray-400 mt-1.5">Harga jual: Rp 0/gr</p>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Harga Jual ke Mitra</label>
                    <div id="sim-harga-mitra" class="w-full rounded-xl px-3 py-2 text-xs ${CLS_AUTO}">Rp 0</div>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Modal & Untung Stokis</label>
                    <div id="sim-untung-stokis" class="w-full rounded-xl px-3 py-2 text-xs ${CLS_AUTO}">Rp 0</div>
                </div>
            </div>
        </div>`;
    }

    function updateSimulasiGram(source = 'gram') {
        const id = document.getElementById('sim-bahan-id')?.value;
        const bahan = stateHarga.find(b => String(b.id) === String(id)) || stateHarga[0];
        if (!bahan) return;
        const beratPaket = Math.max(1, Number(bahan.berat_paket_gram) || 1000);
        const isiPorsi = Math.max(1, Number(bahan.jumlah_porsi) || 22);
        const gramPerPorsi = beratPaket / isiPorsi;

        const elGram = document.getElementById('sim-gram-input');
        const elPcs = document.getElementById('sim-pcs-input');
        let gram = Number(elGram?.value) || 0;

        if (source === 'pcs' && elPcs && elGram) {
            const pcs = Math.max(0, Number(elPcs.value) || 0);
            gram = Math.round(pcs * gramPerPorsi);
            elGram.value = gram;
        } else if (elPcs) {
            const estPcs = Math.round((gram / gramPerPorsi) * 10) / 10;
            elPcs.value = estPcs;
        }

        const hargaMitra = calcHargaKemasan(bahan, gram);
        const modalBeli = calcBeliKemasan(bahan, gram);
        const hargaMarkup = Math.round((gram / beratPaket) * (Number(bahan.harga_markup) || Number(bahan.harga_beli_supplier) || 0));
        const untung = hargaMitra - modalBeli;
        const jualPerGram = Math.round(((Number(bahan.harga_paket_mitra) || 0) / beratPaket) * 10) / 10;
        const estPorsi = Math.round((gram / gramPerPorsi) * 10) / 10;

        const elHarga = document.getElementById('sim-harga-mitra');
        const elUntung = document.getElementById('sim-untung-stokis');
        const elInfo = document.getElementById('sim-per-gram-info');
        if (elHarga) elHarga.textContent = `${rp(hargaMitra)} (±${estPorsi} pcs)`;
        if (elUntung) elUntung.textContent = `Untung ${rp(untung)} (Markup ${rp(hargaMarkup)})`;
        if (elInfo) elInfo.textContent = `Jual: ${rp(jualPerGram)}/gr · ${Math.round(gramPerPorsi * 10) / 10} gr/pcs`;
    }

    // ----- Modal Tambah / Edit Harga Bahan Franchise -----
    function openHargaModal(id) {
        const b = id ? stateHarga.find(x => String(x.id) === String(id)) : null;
        let modal = document.getElementById('modal-franchise-harga');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modal-franchise-harga';
            modal.className = 'fixed inset-0 bg-black/60 modal-backdrop z-50 flex items-center justify-center p-4 hidden';
            document.body.appendChild(modal);
        }

        const beratInit = b ? (Number(b.berat_paket_gram) || 1000) : 1000;
        const porsiInit = b ? (Number(b.jumlah_porsi) || 22) : 22;
        const gramPorsiInit = Math.round((beratInit / porsiInit) * 100) / 100;

        modal.innerHTML = `
        <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl">
            <div class="flex items-start justify-between pb-3.5 border-b border-gray-200 dark:border-gray-800 mb-5">
                <div>
                    <h3 class="font-bold text-base sm:text-lg text-gray-900 dark:text-white">${b ? 'Edit' : 'Tambah'} Harga Bahan Baku</h3>
                    <p class="text-xs text-gray-500 mt-0.5">Cukup ikuti 3 langkah di bawah — modal, untung Rp, dan margin % dihitung otomatis.</p>
                </div>
                <button onclick="document.getElementById('modal-franchise-harga').classList.add('hidden')" class="w-8 h-8 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-500 hover:text-gray-900 flex items-center justify-center cursor-pointer shrink-0"><i class="fas fa-times"></i></button>
            </div>

            <form onsubmit="FranchiseApp.saveHargaForm(event)" class="space-y-5">
                <input type="hidden" id="fh-id" value="${b ? b.id : ''}">

                <!-- LANGKAH 1 -->
                <div class="space-y-3">
                    <div class="flex items-center gap-2">
                        <span class="w-5 h-5 rounded-full bg-red-600 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">1</span>
                        <h4 class="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">Data Bahan Baku</h4>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div class="sm:col-span-2">
                            <label class="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">Nama Bahan *</label>
                            <input type="text" id="fh-nama" required value="${b ? esc(b.nama_bahan) : ''}" placeholder="Contoh: Dark Choco" class="w-full rounded-xl px-3.5 py-2 text-sm font-semibold ${CLS_WAJIB}">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">Isi 1 Paket (gram) *</label>
                            <input type="number" id="fh-berat" required min="1" value="${beratInit}" oninput="FranchiseApp.previewHargaModal('berat')" class="w-full rounded-xl px-3.5 py-2 text-sm font-semibold ${CLS_WAJIB}">
                            <p class="text-[10px] text-gray-400 mt-1">1000 gr = 1 kg</p>
                        </div>
                    </div>
                </div>

                <!-- LANGKAH 2 -->
                <div class="space-y-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                    <div class="flex items-center gap-2">
                        <span class="w-5 h-5 rounded-full bg-red-600 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">2</span>
                        <h4 class="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">Harga Beli & Harga Jual ke Mitra</h4>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">Harga Beli di Supplier (Rp) *</label>
                            <input type="number" id="fh-beli" required min="0" value="${b ? b.harga_beli_supplier : ''}" placeholder="Contoh: 78000" oninput="FranchiseApp.previewHargaModal()" class="w-full rounded-xl px-3.5 py-2 text-sm font-semibold ${CLS_WAJIB}">
                            <p class="text-[10px] text-gray-400 mt-1">Uang yang dibayar ke supplier per 1 paket.</p>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">Harga Dasar / Tambah Ongkir (Rp)</label>
                            <input type="number" id="fh-markup" min="0" value="${b ? b.harga_markup : ''}" placeholder="Kosongkan = sama dgn harga beli" oninput="FranchiseApp.previewHargaModal()" class="w-full rounded-xl px-3.5 py-2 text-sm font-semibold ${CLS_WAJIB}">
                            <p class="text-[10px] text-gray-400 mt-1">Opsional. Misal 80000 untuk tutup ongkir/plastik.</p>
                        </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">1 Paket Jadi Berapa Porsi? *</label>
                            <input type="number" id="fh-porsi" required min="1" step="any" value="${porsiInit}" oninput="FranchiseApp.previewHargaModal('porsi')" class="w-full rounded-xl px-3.5 py-2 text-sm font-semibold ${CLS_WAJIB}">
                            <p class="text-[10px] text-gray-400 mt-1">Contoh: 22 cup / sachet.</p>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">Takaran / Porsi (gr)</label>
                            <input type="number" id="fh-gram-porsi" min="0.1" step="any" value="${gramPorsiInit}" oninput="FranchiseApp.previewHargaModal('gram_porsi')" class="w-full rounded-xl px-3.5 py-2 text-sm font-semibold ${CLS_AUTO}">
                            <p class="text-[10px] text-gray-400 mt-1">Terisi otomatis dari berat ÷ porsi.</p>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">Harga Jual Mitra / Porsi *</label>
                            <input type="number" id="fh-mitra-porsi" required min="0" value="${b ? b.harga_mitra_porsi : ''}" placeholder="Contoh: 4000" oninput="FranchiseApp.previewHargaModal()" class="w-full rounded-xl px-3.5 py-2 text-sm font-bold ${CLS_WAJIB}">
                            <p class="text-[10px] text-gray-400 mt-1">Harga tagih ke mitra per 1 porsi.</p>
                        </div>
                    </div>
                </div>

                <!-- LANGKAH 3: HASIL OTOMATIS -->
                <div class="space-y-2.5 pt-4 border-t border-gray-100 dark:border-gray-800">
                    <div class="flex items-center gap-2">
                        <span class="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">3</span>
                        <h4 class="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">Hasil Hitungan Otomatis (Anda Tidak Perlu Isi)</h4>
                    </div>
                    <input type="hidden" id="fh-prev-modal-porsi" value="Rp 0">
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div class="p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
                            <span class="text-[10px] font-semibold uppercase text-gray-400 block">Modal / Porsi</span>
                            <div id="fh-prev-modal-porsi-text" class="text-sm font-bold text-gray-900 dark:text-white mt-0.5">Rp 0</div>
                        </div>
                        <div class="p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
                            <span class="text-[10px] font-semibold uppercase text-gray-400 block">Untung / Porsi</span>
                            <div id="fh-prev-margin-porsi" class="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">Rp 0</div>
                        </div>
                        <div class="p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
                            <span class="text-[10px] font-semibold uppercase text-gray-400 block">Harga Jual 1 Paket</span>
                            <div id="fh-prev-paket-mitra" class="text-sm font-bold text-gray-900 dark:text-white mt-0.5">Rp 0</div>
                        </div>
                        <div class="p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-emerald-50/70 dark:bg-emerald-950/30">
                            <span class="text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300 block">Untung 1 Paket</span>
                            <div id="fh-prev-untung-paket" class="text-sm font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">Rp 0</div>
                        </div>
                    </div>
                    <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-500 px-1">
                        <span>Beli/gr: <strong id="fh-prev-beli-gram" class="text-gray-700 dark:text-gray-200">Rp 0</strong></span>
                        <span>Jual/gr: <strong id="fh-prev-jual-gram" class="text-gray-700 dark:text-gray-200">Rp 0</strong></span>
                        <span>Untung/gr: <strong id="fh-prev-untung-gram" class="text-gray-700 dark:text-gray-200">Rp 0</strong></span>
                        <span class="hidden" id="fh-prev-markup-gram">Rp 0</span>
                    </div>
                </div>

                <!-- PENGATURAN OPSIONAL (TERLIPAT AGAR RAPI) -->
                <details class="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                    <summary class="px-4 py-2.5 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer select-none flex items-center justify-between">
                        <span><i class="fas fa-sliders mr-1.5 text-gray-400"></i>Pengaturan Tambahan (Opsional: Stok Gudang, Harga ½ & ¼ kg)</span>
                        <i class="fas fa-chevron-down text-[10px] text-gray-400"></i>
                    </summary>
                    <div class="px-4 pb-4 pt-2 border-t border-gray-100 dark:border-gray-800 space-y-3">
                        <div>
                            <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Sambungkan ke Stok Gudang (biar stok otomatis terpotong saat order)</label>
                            <select id="fh-barang-id" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_EDITABLE}">
                                <option value="">-- Otomatis Cocokkan Nama Bahan --</option>
                                ${stateBarangList.map(br => `<option value="${br.id}" ${b && String(b.barang_id) === String(br.id) ? 'selected' : ''}>${esc(br.nama_barang)} (Stok: ${Number(br.stok_gudang || 0).toLocaleString('id-ID')} ${esc(br.satuan_resep || 'gr')})</option>`).join('')}
                            </select>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Harga Khusus ½ kg (Kosong = otomatis 50%)</label>
                                <input type="number" id="fh-half" min="0" value="${b && b.harga_half_kg != null ? b.harga_half_kg : ''}" placeholder="Otomatis setengah harga" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_EDITABLE}">
                            </div>
                            <div>
                                <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Harga Khusus ¼ kg (Kosong = otomatis 25%)</label>
                                <input type="number" id="fh-quarter" min="0" value="${b && b.harga_quarter_kg != null ? b.harga_quarter_kg : ''}" placeholder="Otomatis seperempat harga" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_EDITABLE}">
                            </div>
                        </div>
                    </div>
                </details>

                <!-- SIMULASI CUSTOM GRAMASI (TERLIPAT AGAR RAPI) -->
                <details class="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                    <summary class="px-4 py-2.5 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer select-none flex items-center justify-between">
                        <span><i class="fas fa-calculator mr-1.5 text-gray-400"></i>Cek Simulasi Harga Custom Gram / Kelipatan (Opsional)</span>
                        <i class="fas fa-chevron-down text-[10px] text-gray-400"></i>
                    </summary>
                    <div class="px-4 pb-4 pt-3 border-t border-gray-100 dark:border-gray-800 space-y-3">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Cek Gramasi Custom (gram)</label>
                                <input type="number" id="fh-sim-gram" value="500" min="1" oninput="FranchiseApp.previewHargaModal('sim_gram')" class="w-full rounded-xl px-3 py-2 text-xs font-bold ${CLS_WAJIB}">
                                <div class="flex flex-wrap gap-1 mt-1.5">
                                    <button type="button" onclick="FranchiseApp.setModalSimGram(250)" class="px-2 py-0.5 rounded border border-gray-200 text-[10px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">250 gr</button>
                                    <button type="button" onclick="FranchiseApp.setModalSimGram(500)" class="px-2 py-0.5 rounded border border-gray-200 text-[10px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">500 gr</button>
                                    <button type="button" onclick="FranchiseApp.setModalSimGram(650)" class="px-2 py-0.5 rounded border border-gray-200 text-[10px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">650 gr</button>
                                    <button type="button" onclick="FranchiseApp.setModalSimGram(1000)" class="px-2 py-0.5 rounded border border-gray-200 text-[10px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">1 kg</button>
                                </div>
                            </div>
                            <div>
                                <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Atau Dikali Jumlah Porsi / Sachet</label>
                                <input type="number" id="fh-sim-pcs" value="10" min="0.1" step="0.1" oninput="FranchiseApp.previewHargaModal('sim_pcs')" class="w-full rounded-xl px-3 py-2 text-xs font-bold ${CLS_WAJIB}">
                            </div>
                        </div>
                        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 text-xs">
                            <div><span class="text-[10px] text-gray-400 block">Est. Isi</span><strong id="fh-sim-est-pcs">-</strong></div>
                            <div><span class="text-[10px] text-gray-400 block">Modal</span><strong id="fh-sim-beli">Rp 0</strong></div>
                            <div><span class="text-[10px] text-gray-400 block">Dasar</span><strong id="fh-sim-markup">Rp 0</strong></div>
                            <div><span class="text-[10px] text-gray-400 block">Jual Mitra</span><strong id="fh-sim-jual">Rp 0</strong></div>
                            <div><span class="text-[10px] text-gray-400 block">Untung</span><strong id="fh-sim-untung">Rp 0</strong></div>
                        </div>
                        <div class="overflow-x-auto border border-gray-200 dark:border-gray-800 rounded-xl">
                            <table class="w-full text-[11px]">
                                <thead>
                                    <tr class="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-700 text-gray-500 uppercase">
                                        <th class="px-2.5 py-1.5 text-left">Berat</th>
                                        <th class="px-2.5 py-1.5 text-center">Est. Porsi</th>
                                        <th class="px-2.5 py-1.5 text-right">Beli</th>
                                        <th class="px-2.5 py-1.5 text-right">Dasar</th>
                                        <th class="px-2.5 py-1.5 text-right">Jual Mitra</th>
                                        <th class="px-2.5 py-1.5 text-right">Untung</th>
                                    </tr>
                                </thead>
                                <tbody id="fh-kelipatan-tbody"></tbody>
                            </table>
                        </div>
                    </div>
                </details>

                <div class="flex justify-end gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                    <button type="button" onclick="document.getElementById('modal-franchise-harga').classList.add('hidden')" class="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer">Batal</button>
                    <button type="submit" class="bg-red-600 hover:bg-red-700 text-white font-semibold px-5 py-2 rounded-lg text-xs cursor-pointer">
                        <i class="fas fa-save mr-1"></i> Simpan Harga Bahan
                    </button>
                </div>
            </form>
        </div>`;

        modal.classList.remove('hidden');
        previewHargaModal('init');
    }

    function previewHargaModal(trigger = '') {
        const berat = Math.max(1, Number(document.getElementById('fh-berat')?.value) || 1000);
        const beli = Number(document.getElementById('fh-beli')?.value) || 0;
        const markup = Number(document.getElementById('fh-markup')?.value) || beli;
        const elPorsi = document.getElementById('fh-porsi');
        const elGramPorsi = document.getElementById('fh-gram-porsi');

        let porsi = Math.max(0.1, Number(elPorsi?.value) || 1);
        if (trigger === 'gram_porsi' && elGramPorsi && elPorsi) {
            const gp = Math.max(0.1, Number(elGramPorsi.value) || 1);
            porsi = Math.round((berat / gp) * 100) / 100;
            elPorsi.value = porsi;
        } else if (elGramPorsi && (trigger === 'porsi' || trigger === 'berat' || trigger === 'init')) {
            elGramPorsi.value = Math.round((berat / porsi) * 100) / 100;
        }

        const mitraPorsi = Number(document.getElementById('fh-mitra-porsi')?.value) || 0;
        const modalPorsi = markup / porsi;
        const marginPorsi = mitraPorsi - modalPorsi;
        const paketMitra = mitraPorsi * porsi;
        const untungPaket = paketMitra - beli;

        const beliPerGram = beli / berat;
        const markupPerGram = markup / berat;
        const jualPerGram = paketMitra / berat;
        const untungPerGram = jualPerGram - beliPerGram;
        const gramPerSachet = berat / porsi;

        const marginPorsiPct = mitraPorsi > 0 ? Math.round((marginPorsi / mitraPorsi) * 1000) / 10 : 0;
        const marginPaketPct = paketMitra > 0 ? Math.round((untungPaket / paketMitra) * 1000) / 10 : 0;

        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        const elModal = document.getElementById('fh-prev-modal-porsi');
        if (elModal) elModal.value = rp(modalPorsi);
        setTxt('fh-prev-modal-porsi-text', rp(modalPorsi));
        setTxt('fh-prev-margin-porsi', `${rp(marginPorsi)} (${marginPorsiPct}%)`);
        setTxt('fh-prev-paket-mitra', `${rp(paketMitra)} (${berat} gr)`);
        setTxt('fh-prev-untung-paket', `${rp(untungPaket)} (${marginPaketPct}%)`);
        setTxt('fh-prev-jual-gram', `${rp(Math.round(jualPerGram * 10) / 10)}/gr`);
        setTxt('fh-prev-beli-gram', `${rp(Math.round(beliPerGram * 10) / 10)}/gr`);
        setTxt('fh-prev-markup-gram', `${rp(Math.round(markupPerGram * 10) / 10)}/gr`);
        setTxt('fh-prev-untung-gram', `${rp(Math.round(untungPerGram * 10) / 10)}/gr`);

        // Custom Gramasi / Pcs Simulation inside Modal
        const elSimGram = document.getElementById('fh-sim-gram');
        const elSimPcs = document.getElementById('fh-sim-pcs');
        let simGram = Number(elSimGram?.value) || 650;
        if (trigger === 'sim_pcs' && elSimPcs && elSimGram) {
            const pcsVal = Math.max(0, Number(elSimPcs.value) || 0);
            simGram = Math.round(pcsVal * gramPerSachet);
            elSimGram.value = simGram;
        } else if (elSimPcs) {
            elSimPcs.value = Math.round((simGram / gramPerSachet) * 10) / 10;
        }

        const simEstPcs = Math.round((simGram / gramPerSachet) * 10) / 10;
        const simBeli = Math.round(beliPerGram * simGram);
        const simMarkup = Math.round(markupPerGram * simGram);
        const simJual = Math.round(jualPerGram * simGram);
        const simUntung = simJual - simBeli;

        setTxt('fh-sim-est-pcs', `${simEstPcs} pcs (${simGram} gr)`);
        setTxt('fh-sim-beli', rp(simBeli));
        setTxt('fh-sim-markup', rp(simMarkup));
        setTxt('fh-sim-jual', rp(simJual));
        setTxt('fh-sim-untung', rp(simUntung));

        // Reference table for multiples
        const tbody = document.getElementById('fh-kelipatan-tbody');
        if (tbody) {
            const weights = [100, 250, 500, 650, 750, 1000, 2000];
            if (!weights.includes(simGram) && simGram > 0) weights.push(simGram);
            weights.sort((a, b) => a - b);
            tbody.innerHTML = weights.map(g => {
                const pcs = Math.round((g / gramPerSachet) * 10) / 10;
                const bSup = Math.round(beliPerGram * g);
                const mUp = Math.round(markupPerGram * g);
                const jMit = Math.round(jualPerGram * g);
                const unt = jMit - bSup;
                const label = g >= 1000 && g % 1000 === 0 ? `${g / 1000} kg (${g.toLocaleString('id-ID')} gr)` : `${g.toLocaleString('id-ID')} gr`;
                return `
                <tr class="border-b border-gray-100 dark:border-gray-800 ${g === simGram ? 'bg-gray-50 dark:bg-gray-800/50 font-semibold' : ''}">
                    <td class="px-2.5 py-1.5 text-gray-900 dark:text-gray-100">${label}</td>
                    <td class="px-2.5 py-1.5 text-center text-gray-600 dark:text-gray-300">${pcs} pcs</td>
                    <td class="px-2.5 py-1.5 text-right text-gray-600 dark:text-gray-300">${rp(bSup)}</td>
                    <td class="px-2.5 py-1.5 text-right text-gray-600 dark:text-gray-300">${rp(mUp)}</td>
                    <td class="px-2.5 py-1.5 text-right font-semibold text-gray-900 dark:text-white">${rp(jMit)}</td>
                    <td class="px-2.5 py-1.5 text-right font-semibold text-gray-900 dark:text-white">${rp(unt)}</td>
                </tr>`;
            }).join('');
        }
    }

    async function saveHargaForm(e) {
        e.preventDefault();
        const id = document.getElementById('fh-id').value;
        const payload = {
            barang_id: document.getElementById('fh-barang-id')?.value ? Number(document.getElementById('fh-barang-id').value) : null,
            nama_bahan: document.getElementById('fh-nama').value.trim(),
            berat_paket_gram: Number(document.getElementById('fh-berat').value) || 1000,
            harga_beli_supplier: Number(document.getElementById('fh-beli').value) || 0,
            harga_markup: Number(document.getElementById('fh-markup').value) || 0,
            jumlah_porsi: Math.max(1, Math.round(Number(document.getElementById('fh-porsi').value) || 22)),
            harga_mitra_porsi: Number(document.getElementById('fh-mitra-porsi').value) || 0,
            harga_half_kg: document.getElementById('fh-half').value !== '' ? Number(document.getElementById('fh-half').value) : null,
            harga_quarter_kg: document.getElementById('fh-quarter').value !== '' ? Number(document.getElementById('fh-quarter').value) : null
        };

        const url = id ? `/api/franchise/harga/${id}` : '/api/franchise/harga';
        const method = id ? 'PUT' : 'POST';
        const res = await apiFetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (res && res.ok) {
            document.getElementById('modal-franchise-harga').classList.add('hidden');
            showToast('Harga bahan baku franchise berhasil disimpan!', 'success');
            await fetchHargaFranchise();
            renderHargaFranchisePage();
            updateSimulasiGram();
        } else {
            showToast('Gagal menyimpan harga bahan baku', 'error');
        }
    }

    async function deleteHarga(id, nama) {
        if (!confirm(`Hapus bahan "${nama}" dari daftar harga franchise?`)) return;
        const res = await apiFetch(`/api/franchise/harga/${id}`, { method: 'DELETE' });
        if (res && res.ok) {
            showToast(`"${nama}" dihapus.`, 'success');
            await fetchHargaFranchise();
            renderHargaFranchisePage();
        }
    }

    // ----- Tab B: Buat & Cetak Nota Mitra -----
    function renderTabNotaMitra() {
        const mitraOptions = stateMitraUsers.map(m => `<option value="${m.id}" data-nama="${esc(m.nama_booth || m.nama)}">${esc(m.nama_booth || m.nama)} (${esc(m.username)})</option>`).join('');
        const totalDraft = notaDraftItems.reduce((s, it) => s + (it.harga_satuan_mitra * it.qty), 0);

        const draftRows = notaDraftItems.length === 0
            ? `<tr><td colspan="6" class="py-6 text-center text-gray-400 text-xs">Belum ada item di nota. Klik tombol "+ Tambah Bahan" di atas.</td></tr>`
            : notaDraftItems.map((it, idx) => `
                <tr class="border-b border-gray-100 dark:border-gray-800">
                    <td class="px-3 py-2 font-bold text-gray-900 dark:text-white">${esc(it.nama_bahan)}</td>
                    <td class="px-3 py-2 text-xs">
                        <span class="px-2 py-0.5 rounded-lg bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 font-semibold">${esc(it.kemasan_label)}</span>
                    </td>
                    <td class="px-3 py-2 text-center">
                        <input type="number" min="1" value="${it.qty}" onchange="FranchiseApp.updateNotaDraftQty(${idx}, this.value)" class="w-16 text-center rounded-lg px-2 py-1 text-xs font-bold ${CLS_WAJIB}">
                    </td>
                    <td class="px-3 py-2 text-right">
                        <input type="number" min="0" value="${it.harga_satuan_mitra}" onchange="FranchiseApp.updateNotaDraftPrice(${idx}, this.value)" class="w-28 text-right rounded-lg px-2 py-1 text-xs font-bold ${CLS_EDITABLE}">
                    </td>
                    <td class="px-3 py-2 text-right font-extrabold text-emerald-700 dark:text-emerald-300">${rp(it.harga_satuan_mitra * it.qty)}</td>
                    <td class="px-3 py-2 text-center">
                        <button type="button" onclick="FranchiseApp.removeNotaDraft(${idx})" class="text-red-500 hover:text-red-700 cursor-pointer"><i class="fas fa-times"></i></button>
                    </td>
                </tr>`).join('');

        const historyRows = stateOrders.length === 0
            ? `<tr><td colspan="8" class="py-8 text-center text-gray-400">Belum ada nota / order mitra.</td></tr>`
            : stateOrders.map(o => `
                <tr class="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                    <td class="px-3 py-2.5 font-mono font-bold text-xs text-gray-900 dark:text-white">${esc(o.no_nota)}</td>
                    <td class="px-3 py-2.5 text-xs text-gray-500">${esc(o.tanggal)}</td>
                    <td class="px-3 py-2.5 font-bold text-xs text-gray-900 dark:text-white">${esc(o.nama_mitra)}</td>
                    <td class="px-3 py-2.5 text-xs text-gray-600 dark:text-gray-300">${(o.items || []).map(x => `${esc(x.nama_bahan)} (${esc(x.kemasan_label)} ×${x.qty})`).join(', ')}</td>
                    <td class="px-3 py-2.5 text-right font-extrabold text-gray-900 dark:text-white">${rp(o.total_mitra)}</td>
                    <td class="px-3 py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400">${rp(o.total_profit_stokis || 0)}</td>
                    <td class="px-3 py-2.5 text-center">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${o.status_bayar === 'lunas' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'}">
                            ${o.status_bayar === 'lunas' ? 'LUNAS' : 'BELUM LUNAS'}
                        </span>
                    </td>
                    <td class="px-3 py-2.5 text-center whitespace-nowrap">
                        <button onclick="FranchiseApp.printNota(${o.id})" class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold mr-1 cursor-pointer"><i class="fas fa-print mr-1"></i>Nota</button>
                        ${o.status_bayar !== 'lunas' ? `<button onclick="FranchiseApp.markOrderLunas(${o.id})" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer">Lunasi</button>` : ''}
                    </td>
                </tr>`).join('');

        return `
        <div class="glass-stat rounded-3xl p-4 sm:p-5 border border-gray-200/80 dark:border-gray-800 mb-5">
            <h3 class="font-bold text-sm sm:text-base text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                <i class="fas fa-file-invoice text-red-600"></i> Form Buat Nota Permintaan Mitra
            </h3>
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-4">
                <div>
                    <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Pilih Mitra *</label>
                    <select id="nota-mitra-select" onchange="FranchiseApp.onSelectMitraNota()" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_WAJIB}">
                        <option value="">-- Ketik Nama Mitra Manual --</option>
                        ${mitraOptions}
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Nama Mitra / Booth *</label>
                    <input type="text" id="nota-mitra-nama" placeholder="Contoh: Mitra Booth Pusat" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_WAJIB}">
                </div>
                <div>
                    <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Tanggal Nota *</label>
                    <input type="date" id="nota-tanggal" value="${todayISO()}" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_WAJIB}">
                </div>
                <div>
                    <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Status Pembayaran *</label>
                    <select id="nota-status-bayar" class="w-full rounded-xl px-3 py-2 text-xs font-bold ${CLS_WAJIB}">
                        <option value="lunas">Lunas (Langsung Masuk Kas)</option>
                        <option value="belum_lunas">Belum Lunas / Tempo</option>
                    </select>
                </div>
            </div>

            <!-- Bar Tambah Item Bahan & Pilihan Kemasan -->
            <div class="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 mb-4">
                <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div class="sm:col-span-4">
                        <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Pilih Bahan Baku</label>
                        <select id="nota-add-bahan" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_WAJIB}">
                            ${stateHarga.map(b => `<option value="${b.id}">${esc(b.nama_bahan)} (1kg: ${rp(b.harga_paket_mitra)})</option>`).join('')}
                        </select>
                    </div>
                    <div class="sm:col-span-4">
                        <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Kemasan (1kg / ½kg / ¼kg / Custom Gram)</label>
                        <div class="flex gap-1.5">
                            <select id="nota-add-kemasan" onchange="FranchiseApp.toggleCustomGram('nota')" class="w-full rounded-xl px-2.5 py-2 text-xs font-bold ${CLS_EDITABLE}">
                                <option value="1000">1 kg (1000 gr)</option>
                                <option value="500">½ kg (500 gr)</option>
                                <option value="250">¼ kg (250 gr)</option>
                                <option value="custom">Custom (Gram)...</option>
                            </select>
                            <input type="number" id="nota-add-custom-gram" placeholder="gr" min="1" value="300" class="hidden w-24 rounded-xl px-2.5 py-2 text-xs font-bold ${CLS_WAJIB}">
                        </div>
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Jumlah (Qty)</label>
                        <input type="number" id="nota-add-qty" value="1" min="1" class="w-full rounded-xl px-3 py-2 text-xs font-bold text-center ${CLS_WAJIB}">
                    </div>
                    <div class="sm:col-span-2">
                        <button type="button" onclick="FranchiseApp.addNotaDraftItem()" class="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-3 rounded-xl text-xs cursor-pointer shadow-sm">
                            <i class="fas fa-plus mr-1"></i> Tambah
                        </button>
                    </div>
                </div>
            </div>

            <div class="overflow-x-auto mb-4">
                <table class="w-full text-xs">
                    <thead>
                        <tr class="bg-gray-50 dark:bg-gray-800/50 text-gray-500 uppercase text-[11px]">
                            <th class="px-3 py-2 text-left">Bahan Baku</th>
                            <th class="px-3 py-2 text-left">Kemasan</th>
                            <th class="px-3 py-2 text-center">Qty</th>
                            <th class="px-3 py-2 text-right">Harga Mitra (Bisa Edit)</th>
                            <th class="px-3 py-2 text-right">Subtotal (Otomatis)</th>
                            <th class="px-3 py-2 text-center w-10"></th>
                        </tr>
                    </thead>
                    <tbody>${draftRows}</tbody>
                </table>
            </div>

            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-gray-200 dark:border-gray-800">
                <div class="flex items-center gap-2">
                    <span class="text-xs font-bold text-gray-500 uppercase">Total Tagihan Mitra:</span>
                    <span class="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">${rp(totalDraft)}</span>
                </div>
                <button type="button" onclick="FranchiseApp.submitNotaMitra()" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer">
                    <i class="fas fa-print"></i> Simpan & Cetak Nota Mitra
                </button>
            </div>
        </div>

        <!-- Riwayat Nota Mitra -->
        <div class="glass-table rounded-3xl overflow-hidden border border-gray-200/80 dark:border-gray-800">
            <div class="p-4 border-b border-gray-100 dark:border-gray-800">
                <h3 class="font-bold text-sm text-gray-900 dark:text-white">Riwayat Nota & Permintaan Mitra</h3>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-xs">
                    <thead>
                        <tr class="bg-gray-50 dark:bg-gray-800/50 text-gray-500 uppercase text-[11px]">
                            <th class="px-3 py-2.5 text-left">No. Nota</th>
                            <th class="px-3 py-2.5 text-left">Tanggal</th>
                            <th class="px-3 py-2.5 text-left">Mitra</th>
                            <th class="px-3 py-2.5 text-left">Rincian Item</th>
                            <th class="px-3 py-2.5 text-right">Total Nota</th>
                            <th class="px-3 py-2.5 text-right">Profit Stokis</th>
                            <th class="px-3 py-2.5 text-center">Bayar</th>
                            <th class="px-3 py-2.5 text-center">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>${historyRows}</tbody>
                </table>
            </div>
        </div>`;
    }

    function toggleCustomGram(prefix) {
        const sel = document.getElementById(`${prefix}-add-kemasan`);
        const inp = document.getElementById(`${prefix}-add-custom-gram`);
        if (!sel || !inp) return;
        if (sel.value === 'custom') inp.classList.remove('hidden');
        else inp.classList.add('hidden');
    }

    function addNotaDraftItem() {
        const bahanId = document.getElementById('nota-add-bahan')?.value;
        const kemVal = document.getElementById('nota-add-kemasan')?.value;
        const customGram = Number(document.getElementById('nota-add-custom-gram')?.value) || 300;
        const qty = Math.max(1, Number(document.getElementById('nota-add-qty')?.value) || 1);
        const bahan = stateHarga.find(b => String(b.id) === String(bahanId));
        if (!bahan) return showToast('Tambahkan data harga bahan baku terlebih dahulu.', 'warn');

        const beratGram = kemVal === 'custom' ? Math.max(1, customGram) : Number(kemVal);
        const hargaSatuan = calcHargaKemasan(bahan, beratGram);

        notaDraftItems.push({
            bahan_id: bahan.id,
            nama_bahan: bahan.nama_bahan,
            berat_gram: beratGram,
            kemasan_label: formatKemasanLabel(beratGram),
            qty,
            harga_satuan_mitra: hargaSatuan
        });
        renderHargaFranchisePage();
    }

    async function submitNotaMitra() {
        if (notaDraftItems.length === 0) return showToast('Tambahkan minimal 1 bahan ke nota.', 'warn');
        const sel = document.getElementById('nota-mitra-select');
        const namaMitra = (document.getElementById('nota-mitra-nama')?.value || '').trim();
        if (!namaMitra) return showToast('Isi nama Mitra / Booth tujuan nota.', 'warn');

        const payload = {
            tanggal: document.getElementById('nota-tanggal')?.value || todayISO(),
            mitra_id: sel?.value ? Number(sel.value) : null,
            nama_mitra: namaMitra,
            status_order: 'selesai',
            status_bayar: document.getElementById('nota-status-bayar')?.value || 'lunas',
            items: notaDraftItems
        };

        const res = await apiFetch('/api/franchise/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (res && res.ok) {
            const data = await res.json();
            notaDraftItems = [];
            showToast(`Nota ${data.no_nota} berhasil dibuat!`, 'success');
            await fetchOrders();
            renderHargaFranchisePage();
            printNota(data.id);
        } else {
            showToast('Gagal menyimpan nota mitra', 'error');
        }
    }

    function printNota(orderId) {
        const order = stateOrders.find(o => String(o.id) === String(orderId));
        if (!order) return;

        const showExtra = Boolean(order.tampil_biaya_tambahan);
        const subtotalItems = (order.items || []).reduce((s, it) => s + (Number(it.subtotal_mitra) || 0), 0);
        const ongkir = showExtra ? (Number(order.ongkir) || 0) : 0;
        const diskon = showExtra ? (Number(order.diskon) || 0) : 0;
        const metodeLabel = (order.metode_bayar || 'transfer').toUpperCase();

        // Clean customer-facing invoice (NO supplier price, NO stockist margin!)
        const itemsHtml = (order.items || []).map((it, idx) => `
            <tr style="border-bottom:1px dashed #d1d5db;">
                <td style="padding:8px 6px;">${idx + 1}. ${esc(it.nama_bahan)}<br><small style="color:#6b7280;">Kemasan: ${esc(it.kemasan_label)}</small></td>
                <td style="padding:8px 6px; text-align:center;">${it.qty}</td>
                <td style="padding:8px 6px; text-align:right;">${rp(it.harga_satuan_mitra)}</td>
                <td style="padding:8px 6px; text-align:right; font-weight:700;">${rp(it.subtotal_mitra)}</td>
            </tr>`).join('');

        const extraRowsHtml = showExtra ? `
            <div style="font-size:12px; color:#374151; margin-bottom:10px; border-top:1px solid #e5e7eb; padding-top:8px;">
                <div style="display:flex; justify-content:space-between; margin-bottom:4px;"><span>Subtotal Item</span><span>${rp(subtotalItems)}</span></div>
                ${ongkir > 0 ? `<div style="display:flex; justify-content:space-between; margin-bottom:4px;"><span>Ongkos Kirim</span><span>+ ${rp(ongkir)}</span></div>` : ''}
                ${diskon > 0 ? `<div style="display:flex; justify-content:space-between; margin-bottom:4px;"><span>Diskon</span><span>- ${rp(diskon)}</span></div>` : ''}
                <div style="display:flex; justify-content:space-between;"><span>Metode Bayar</span><span>${esc(metodeLabel)}</span></div>
            </div>` : '';

        const waExtraText = showExtra
            ? (ongkir > 0 ? `Ongkir: ${rp(ongkir)}%0A` : '') +
              (diskon > 0 ? `Diskon: -${rp(diskon)}%0A` : '') +
              `Metode Bayar: ${metodeLabel}%0A`
            : '';

        const waText = `*NOTA PERMINTAAN BAHAN BAKU HALTEA*%0A` +
            `No. Nota: ${order.no_nota}%0A` +
            `Tanggal: ${order.tanggal}%0A` +
            `Mitra: ${order.nama_mitra}%0A` +
            `Status: ${order.status_bayar === 'lunas' ? 'LUNAS' : 'BELUM LUNAS'}%0A` +
            `------------------------%0A` +
            (order.items || []).map(it => `- ${it.nama_bahan} (${it.kemasan_label}) x${it.qty} = ${rp(it.subtotal_mitra)}`).join('%0A') +
            `%0A------------------------%0A` +
            waExtraText +
            `*TOTAL TAGIHAN: ${rp(order.total_mitra)}*%0A` +
            `Terima kasih telah bermitra dengan HALTEA!`;

        let modal = document.getElementById('modal-print-nota-mitra');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modal-print-nota-mitra';
            modal.className = 'fixed inset-0 bg-black/70 modal-backdrop z-50 flex items-center justify-center p-4';
            document.body.appendChild(modal);
        }

        modal.innerHTML = `
        <div class="bg-white text-gray-900 rounded-3xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 shadow-2xl">
            <div id="printable-nota-area">
                <div style="text-align:center; border-bottom:2px solid #dc2626; padding-bottom:12px; margin-bottom:14px;">
                    <h2 style="font-size:20px; font-weight:800; color:#dc2626; margin:0;">HALTEA INDONESIA</h2>
                    <p style="font-size:11px; color:#6b7280; margin:2px 0 0;">NOTA PERMINTAAN BAHAN BAKU MITRA FRANCHISE</p>
                </div>
                <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:14px;">
                    <div>
                        <div><strong>No. Nota:</strong> ${esc(order.no_nota)}</div>
                        <div><strong>Tanggal:</strong> ${esc(order.tanggal)}</div>
                    </div>
                    <div style="text-align:right;">
                        <div><strong>Mitra:</strong> ${esc(order.nama_mitra)}</div>
                        <div><strong>Status:</strong> <span style="color:${order.status_bayar === 'lunas' ? '#059669' : '#d97706'}; font-weight:700;">${order.status_bayar === 'lunas' ? 'LUNAS' : 'BELUM LUNAS'}</span></div>
                    </div>
                </div>
                <table style="width:100%; border-collapse:collapse; font-size:12px; margin-bottom:14px;">
                    <thead>
                        <tr style="background:#f3f4f6; text-transform:uppercase; font-size:10px;">
                            <th style="padding:8px 6px; text-align:left;">Bahan & Kemasan</th>
                            <th style="padding:8px 6px; text-align:center;">Qty</th>
                            <th style="padding:8px 6px; text-align:right;">Harga</th>
                            <th style="padding:8px 6px; text-align:right;">Subtotal</th>
                        </tr>
                    </thead>
                    <tbody>${itemsHtml}</tbody>
                </table>
                ${extraRowsHtml}
                <div style="display:flex; justify-content:space-between; align-items:center; padding:12px; background:#fef2f2; border-radius:12px; border:1px solid #fecaca;">
                    <span style="font-size:13px; font-weight:700; color:#991b1b;">TOTAL TAGIHAN</span>
                    <span style="font-size:18px; font-weight:800; color:#dc2626;">${rp(order.total_mitra)}</span>
                </div>
                ${order.catatan ? `<p style="font-size:11px; color:#4b5563; margin-top:10px;"><strong>Catatan:</strong> ${esc(order.catatan)}</p>` : ''}
                <p style="text-align:center; font-size:10px; color:#9ca3af; margin-top:14px;">Terima kasih atas pesanan Anda — HALTEA Gudang Pusat</p>
            </div>
            <div class="flex flex-wrap justify-end gap-2 mt-5 pt-4 border-t border-gray-200">
                <button onclick="document.getElementById('modal-print-nota-mitra').classList.add('hidden')" class="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 cursor-pointer">Tutup</button>
                <a href="https://wa.me/?text=${waText}" target="_blank" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5">
                    <i class="fab fa-whatsapp"></i> Kirim via WA
                </a>
                <button onclick="FranchiseApp.doPrintNotaWindow()" class="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                    <i class="fas fa-print"></i> Cetak / Simpan PDF
                </button>
            </div>
        </div>`;
        modal.classList.remove('hidden');
    }

    function doPrintNotaWindow() {
        const html = document.getElementById('printable-nota-area')?.innerHTML || '';
        const w = window.open('', '_blank', 'width=600,height=750');
        if (!w) return window.print();
        w.document.write(`<html><head><title>Nota Mitra HALTEA</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#111;}</style></head><body>${html}<script>window.onload=function(){window.print();}</script></body></html>`);
        w.document.close();
    }

    async function markOrderLunas(id) {
        const res = await apiFetch(`/api/franchise/orders/${id}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status_order: 'selesai', status_bayar: 'lunas' })
        });
        if (res && res.ok) {
            showToast('Status nota diperbarui menjadi LUNAS & masuk Laporan Keuangan!', 'success');
            await fetchOrders();
            if (window.currentPageId === 'harga_franchise') renderHargaFranchisePage();
            if (window.currentPageId === 'belanja_bahan') renderBelanjaPage();
            if (window.currentPageId === 'laporan_keuangan') renderKeuanganPage();
        }
    }

    // ============================================================
    // 1B. TAB CLEAN WHITE MINIMALIST: INPUT & DAFTAR ORDER PER TANGGAL
    // ============================================================
    const ORDER_STATUS_LABELS = {
        menunggu: 'Menunggu',
        diproses: 'Diproses',
        dikirim: 'Dikirim',
        selesai: 'Selesai',
        dibatalkan: 'Dibatalkan'
    };

    function formatTanggalIndo(dateStr) {
        if (!dateStr) return '-';
        const d = new Date(String(dateStr).slice(0, 10) + 'T00:00:00');
        if (isNaN(d.getTime())) return String(dateStr);
        return d.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' });
    }

    function formatGramKg(gram) {
        const g = Math.round(Number(gram) || 0);
        const kg = (g / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 });
        return `${kg} kg (${g.toLocaleString('id-ID')} gr)`;
    }

    function calcOrderTotalGram(order) {
        return (order.items || []).reduce((s, it) => s + ((Number(it.berat_gram) || 1000) * (Number(it.qty) || 1)), 0);
    }

    function resetOrderForm() {
        orderForm = {
            editId: null,
            editNoNota: '',
            mitra_id: '',
            nama_mitra: '',
            tanggal: todayISO(),
            status_order: 'diproses',
            status_bayar: 'belum_lunas',
            metode_bayar: 'transfer',
            tampil_biaya_tambahan: false,
            ongkir: 0,
            diskon: 0,
            catatan: '',
            items: []
        };
    }

    function syncOrderFormInputs() {
        const elMitraSel = document.getElementById('ord-mitra-select');
        const elNama = document.getElementById('ord-mitra-nama');
        const elTgl = document.getElementById('ord-tanggal');
        const elStatOrd = document.getElementById('ord-status-order');
        const elStatByr = document.getElementById('ord-status-bayar');
        const elMetode = document.getElementById('ord-metode-bayar');
        const elToggle = document.getElementById('ord-toggle-extra');
        const elOngkir = document.getElementById('ord-ongkir');
        const elDiskon = document.getElementById('ord-diskon');
        const elCat = document.getElementById('ord-catatan');

        if (elMitraSel) orderForm.mitra_id = elMitraSel.value;
        if (elNama) orderForm.nama_mitra = elNama.value;
        if (elTgl) orderForm.tanggal = elTgl.value || todayISO();
        if (elStatOrd) orderForm.status_order = elStatOrd.value;
        if (elStatByr) orderForm.status_bayar = elStatByr.value;
        if (elMetode) orderForm.metode_bayar = elMetode.value;
        if (elToggle) orderForm.tampil_biaya_tambahan = elToggle.checked;
        if (elOngkir) orderForm.ongkir = Math.max(0, Number(elOngkir.value) || 0);
        if (elDiskon) orderForm.diskon = Math.max(0, Number(elDiskon.value) || 0);
        if (elCat) orderForm.catatan = elCat.value;
    }

    function getFilteredOrders(filterObj, excludeCancelled = false) {
        const today = todayISO();
        const now = new Date();
        const search = (filterObj.search || '').trim().toLowerCase();

        return stateOrders.filter(o => {
            if (excludeCancelled && o.status_order === 'dibatalkan') return false;
            const tgl = String(o.tanggal || '').slice(0, 10);

            if (filterObj.mode === 'today' && tgl !== today) return false;
            if (filterObj.mode === 'date' && filterObj.date && tgl !== filterObj.date) return false;
            if (filterObj.mode === 'this_month' && tgl.slice(0, 7) !== now.toISOString().slice(0, 7)) return false;
            if (filterObj.mode === 'last_7_days') {
                const past = new Date(now);
                past.setDate(past.getDate() - 7);
                if (tgl < past.toISOString().slice(0, 10)) return false;
            }
            if (filterObj.mode === 'range') {
                if (filterObj.start && tgl < filterObj.start) return false;
                if (filterObj.end && tgl > filterObj.end) return false;
            }

            if (filterObj.mitra && filterObj.mitra !== 'all') {
                if (String(o.nama_mitra || '').toLowerCase() !== String(filterObj.mitra).toLowerCase()) return false;
            }
            if (filterObj.status_order && filterObj.status_order !== 'all' && o.status_order !== filterObj.status_order) return false;
            if (filterObj.status_bayar && filterObj.status_bayar !== 'all' && o.status_bayar !== filterObj.status_bayar) return false;

            if (search) {
                const hay = [
                    o.no_nota,
                    o.nama_mitra,
                    o.catatan,
                    ...(o.items || []).map(it => it.nama_bahan)
                ].join(' ').toLowerCase();
                if (!hay.includes(search)) return false;
            }
            return true;
        });
    }

    function getUniqueMitraNames() {
        const set = new Set();
        stateMitraUsers.forEach(m => { if (m.nama_booth || m.nama) set.add(m.nama_booth || m.nama); });
        stateOrders.forEach(o => { if (o.nama_mitra) set.add(o.nama_mitra); });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }

    function renderTabOrdersMinimal() {
        const inpCls = 'w-full bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-gray-100 focus:outline-none focus:border-gray-900 dark:focus:border-gray-400';
        const mitraOpts = stateMitraUsers.map(m => {
            const nm = m.nama_booth || m.nama;
            return `<option value="${m.id}" data-nama="${esc(nm)}" ${String(orderForm.mitra_id) === String(m.id) ? 'selected' : ''}>${esc(nm)} (${esc(m.username)})</option>`;
        }).join('');

        const subtotalItems = orderForm.items.reduce((s, it) => s + ((Number(it.harga_satuan_mitra) || 0) * (Number(it.qty) || 1)), 0);
        const totalGramDraft = orderForm.items.reduce((s, it) => s + ((Number(it.berat_gram) || 1000) * (Number(it.qty) || 1)), 0);
        const ongkirVal = orderForm.tampil_biaya_tambahan ? (Number(orderForm.ongkir) || 0) : 0;
        const diskonVal = orderForm.tampil_biaya_tambahan ? (Number(orderForm.diskon) || 0) : 0;
        const totalTagihan = Math.max(0, subtotalItems + ongkirVal - diskonVal);
        const estModal = orderForm.items.reduce((s, it) => {
            const ref = stateHarga.find(h => String(h.id) === String(it.bahan_id));
            return s + (ref ? calcBeliKemasan(ref, it.berat_gram) * (Number(it.qty) || 1) : 0);
        }, 0);
        const estProfit = totalTagihan - estModal;

        const draftRows = orderForm.items.length === 0
            ? `<tr><td colspan="6" class="py-6 text-center text-gray-400 text-xs">Belum ada item bahan baku. Pilih bahan di atas lalu klik Tambah Item.</td></tr>`
            : orderForm.items.map((it, idx) => `
                <tr class="border-b border-gray-100 dark:border-gray-800">
                    <td class="px-3 py-2.5 font-semibold text-gray-900 dark:text-gray-100">${esc(it.nama_bahan)}</td>
                    <td class="px-3 py-2.5 text-xs text-gray-600 dark:text-gray-300">${esc(it.kemasan_label)}</td>
                    <td class="px-3 py-2.5 text-center">
                        <input type="number" min="1" value="${it.qty}" onchange="FranchiseApp.updateOrderFormItem(${idx}, 'qty', this.value)" class="w-16 text-center bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg px-2 py-1 text-xs font-semibold">
                    </td>
                    <td class="px-3 py-2.5 text-right">
                        <input type="number" min="0" value="${it.harga_satuan_mitra}" onchange="FranchiseApp.updateOrderFormItem(${idx}, 'harga_satuan_mitra', this.value)" class="w-28 text-right bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg px-2 py-1 text-xs font-semibold">
                    </td>
                    <td class="px-3 py-2.5 text-right font-bold text-gray-900 dark:text-gray-100">${rp(it.harga_satuan_mitra * it.qty)}</td>
                    <td class="px-3 py-2.5 text-center">
                        <button type="button" onclick="FranchiseApp.removeOrderFormItem(${idx})" class="text-gray-400 hover:text-gray-900 dark:hover:text-white cursor-pointer"><i class="fas fa-times"></i></button>
                    </td>
                </tr>`).join('');

        // Filtered orders grouped by date
        const filteredOrders = getFilteredOrders(orderFilter, false);
        const activeFiltered = filteredOrders.filter(o => o.status_order !== 'dibatalkan');
        const summaryOmzet = activeFiltered.reduce((s, o) => s + (Number(o.total_mitra) || 0), 0);
        const summaryProfit = activeFiltered.reduce((s, o) => s + (Number(o.total_profit_stokis) || 0), 0);
        const summaryGram = activeFiltered.reduce((s, o) => s + calcOrderTotalGram(o), 0);

        const groupsByDate = {};
        filteredOrders.forEach(o => {
            const dt = String(o.tanggal || '').slice(0, 10) || 'Tanpa Tanggal';
            if (!groupsByDate[dt]) groupsByDate[dt] = [];
            groupsByDate[dt].push(o);
        });
        const sortedDates = Object.keys(groupsByDate).sort((a, b) => b.localeCompare(a));

        const uniqueMitras = getUniqueMitraNames();

        const groupsHtml = sortedDates.length === 0
            ? `<div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-10 text-center text-xs text-gray-400">Belum ada data order sesuai filter yang dipilih.</div>`
            : sortedDates.map(dt => {
                const list = groupsByDate[dt];
                const dayValid = list.filter(o => o.status_order !== 'dibatalkan');
                const dayOmzet = dayValid.reduce((s, o) => s + (Number(o.total_mitra) || 0), 0);
                const dayProfit = dayValid.reduce((s, o) => s + (Number(o.total_profit_stokis) || 0), 0);
                const dayGram = dayValid.reduce((s, o) => s + calcOrderTotalGram(o), 0);

                const rowsHtml = list.map(o => {
                    const orderGram = calcOrderTotalGram(o);
                    const isCancelled = o.status_order === 'dibatalkan';
                    return `
                    <tr class="border-b border-gray-100 dark:border-gray-800 last:border-b-0 hover:bg-gray-50/70 dark:hover:bg-gray-800/30 ${isCancelled ? 'opacity-50' : ''}">
                        <td class="px-4 py-3 align-top">
                            <div class="font-mono font-bold text-xs text-gray-900 dark:text-gray-100">${esc(o.no_nota)}</div>
                            <div class="text-[10px] text-gray-400 mt-0.5">${o.stok_deducted ? 'Stok Gudang Terpotong' : 'Belum Potong Stok'}</div>
                        </td>
                        <td class="px-4 py-3 align-top">
                            <div class="font-semibold text-xs text-gray-900 dark:text-gray-100">${esc(o.nama_mitra)}</div>
                            ${o.catatan ? `<div class="text-[10px] text-gray-400 mt-0.5">${esc(o.catatan)}</div>` : ''}
                        </td>
                        <td class="px-4 py-3 align-top text-xs text-gray-700 dark:text-gray-300">
                            <div>${(o.items || []).map(x => `${esc(x.nama_bahan)} (${esc(x.kemasan_label)} ×${x.qty})`).join(', ')}</div>
                            <div class="text-[10px] text-gray-400 mt-0.5">Berat: ${formatGramKg(orderGram)}</div>
                        </td>
                        <td class="px-4 py-3 align-top text-right whitespace-nowrap">
                            <div class="font-bold text-xs text-gray-900 dark:text-gray-100">${rp(o.total_mitra)}</div>
                            <div class="text-[10px] text-gray-500">Profit: ${rp(o.total_profit_stokis || 0)}</div>
                            ${o.tampil_biaya_tambahan ? `<div class="text-[10px] text-gray-400">${o.ongkir ? `Ongkir ${rp(o.ongkir)}` : ''}${o.diskon ? ` Disk ${rp(o.diskon)}` : ''}</div>` : ''}
                        </td>
                        <td class="px-4 py-3 align-top text-center">
                            <select onchange="FranchiseApp.changeOrderStatus(${o.id}, this.value)" class="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg px-2 py-1 text-[11px] font-semibold text-gray-800 dark:text-gray-200 cursor-pointer">
                                ${Object.entries(ORDER_STATUS_LABELS).map(([k, lbl]) => `<option value="${k}" ${o.status_order === k ? 'selected' : ''}>${lbl}</option>`).join('')}
                            </select>
                        </td>
                        <td class="px-4 py-3 align-top text-center">
                            <button type="button" onclick="FranchiseApp.toggleOrderBayar(${o.id}, '${o.status_bayar === 'lunas' ? 'belum_lunas' : 'lunas'}')" class="px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${o.status_bayar === 'lunas' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}">
                                ${o.status_bayar === 'lunas' ? 'LUNAS' : 'BELUM LUNAS'}
                            </button>
                            ${o.tampil_biaya_tambahan ? `<div class="text-[10px] text-gray-400 mt-0.5 uppercase">${esc(o.metode_bayar || 'transfer')}</div>` : ''}
                        </td>
                        <td class="px-4 py-3 align-top text-center whitespace-nowrap">
                            <button type="button" onclick="FranchiseApp.printNota(${o.id})" class="px-2 py-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 text-[11px] font-semibold mr-1 cursor-pointer" title="Cetak Nota"><i class="fas fa-print"></i></button>
                            <button type="button" onclick="FranchiseApp.editOrderInForm(${o.id})" class="px-2 py-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 text-[11px] font-semibold mr-1 cursor-pointer" title="Edit Order"><i class="fas fa-pen"></i></button>
                            <button type="button" onclick="FranchiseApp.deleteOrderItem(${o.id}, '${esc(o.no_nota)}')" class="px-2 py-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-500 hover:text-gray-900 hover:bg-gray-50 text-[11px] font-semibold cursor-pointer" title="Hapus Order"><i class="fas fa-trash"></i></button>
                        </td>
                    </tr>`;
                }).join('');

                return `
                <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl mb-4 overflow-hidden">
                    <div class="px-4 py-3 bg-gray-50/90 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5">
                            <span class="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">${formatTanggalIndo(dt)}</span>
                            <span class="px-2 py-0.5 rounded-md bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[11px] font-semibold text-gray-600 dark:text-gray-300">${list.length} Order</span>
                        </div>
                        <div class="flex flex-wrap items-center gap-3 text-xs text-gray-600 dark:text-gray-300">
                            <span>Berat: <strong class="text-gray-900 dark:text-white">${(dayGram / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg</strong></span>
                            <span>Omzet: <strong class="text-gray-900 dark:text-white">${rp(dayOmzet)}</strong></span>
                            <span>Profit Stokis: <strong class="text-gray-900 dark:text-white">${rp(dayProfit)}</strong></span>
                        </div>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-xs">
                            <thead>
                                <tr class="border-b border-gray-100 dark:border-gray-800 text-[11px] uppercase text-gray-500 bg-white dark:bg-gray-900">
                                    <th class="px-4 py-2.5 text-left font-semibold">No. Nota</th>
                                    <th class="px-4 py-2.5 text-left font-semibold">Mitra / Booth</th>
                                    <th class="px-4 py-2.5 text-left font-semibold">Rincian Item</th>
                                    <th class="px-4 py-2.5 text-right font-semibold">Total Tagihan</th>
                                    <th class="px-4 py-2.5 text-center font-semibold">Status Order</th>
                                    <th class="px-4 py-2.5 text-center font-semibold">Pembayaran</th>
                                    <th class="px-4 py-2.5 text-center font-semibold">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>${rowsHtml}</tbody>
                        </table>
                    </div>
                </div>`;
            }).join('');

        return `
        <!-- FORM INPUT ORDER (CLEAN WHITE MINIMALIST) -->
        <div id="franchise-order-form-card" class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-5 mb-6">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-gray-100 dark:border-gray-800">
                <div>
                    <h3 class="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
                        ${orderForm.editId ? `Edit Orderan (${esc(orderForm.editNoNota)})` : 'Input Orderan Mitra Baru'}
                    </h3>
                    <p class="text-[11px] text-gray-500 mt-0.5">Order yang berstatus Diproses / Dikirim / Selesai akan otomatis mengurangi stok gudang pusat.</p>
                </div>
                ${orderForm.editId ? `
                <button type="button" onclick="FranchiseApp.cancelEditOrder()" class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 cursor-pointer">
                    Batal Edit
                </button>` : ''}
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Pilih Mitra Terdaftar</label>
                    <select id="ord-mitra-select" onchange="FranchiseApp.onSelectMitraOrderForm()" class="${inpCls}">
                        <option value="">-- Ketik Manual / Pilih --</option>
                        ${mitraOpts}
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Nama Mitra / Booth *</label>
                    <input type="text" id="ord-mitra-nama" value="${esc(orderForm.nama_mitra)}" oninput="FranchiseApp.syncOrderFormField('nama_mitra', this.value)" placeholder="Contoh: Booth Sukabumi" class="${inpCls}">
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Tanggal Order *</label>
                    <input type="date" id="ord-tanggal" value="${esc(orderForm.tanggal)}" onchange="FranchiseApp.syncOrderFormField('tanggal', this.value)" class="${inpCls}">
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Status Order</label>
                    <select id="ord-status-order" onchange="FranchiseApp.syncOrderFormField('status_order', this.value)" class="${inpCls}">
                        ${Object.entries(ORDER_STATUS_LABELS).map(([k, lbl]) => `<option value="${k}" ${orderForm.status_order === k ? 'selected' : ''}>${lbl}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Status Pembayaran</label>
                    <select id="ord-status-bayar" onchange="FranchiseApp.syncOrderFormField('status_bayar', this.value)" class="${inpCls}">
                        <option value="belum_lunas" ${orderForm.status_bayar === 'belum_lunas' ? 'selected' : ''}>Belum Lunas / Tempo</option>
                        <option value="lunas" ${orderForm.status_bayar === 'lunas' ? 'selected' : ''}>Lunas</option>
                    </select>
                </div>
            </div>

            <!-- Bar Tambah Item -->
            <div class="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-800 mb-4">
                <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div class="sm:col-span-4">
                        <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Bahan Baku</label>
                        <select id="ord-add-bahan" class="${inpCls}">
                            ${stateHarga.map(b => `<option value="${b.id}">${esc(b.nama_bahan)} (1kg: ${rp(b.harga_paket_mitra)})</option>`).join('')}
                        </select>
                    </div>
                    <div class="sm:col-span-4">
                        <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Kemasan (1kg / ½kg / ¼kg / Custom)</label>
                        <div class="flex gap-1.5">
                            <select id="ord-add-kemasan" onchange="FranchiseApp.toggleCustomGram('ord')" class="${inpCls}">
                                <option value="1000">1 kg (1000 gr)</option>
                                <option value="500">½ kg (500 gr)</option>
                                <option value="250">¼ kg (250 gr)</option>
                                <option value="custom">Custom (Gram)...</option>
                            </select>
                            <input type="number" id="ord-add-custom-gram" value="300" min="1" placeholder="gr" class="hidden w-24 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-xl px-2.5 py-2 text-xs font-semibold">
                        </div>
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Qty</label>
                        <input type="number" id="ord-add-qty" value="1" min="1" class="${inpCls} text-center font-semibold">
                    </div>
                    <div class="sm:col-span-2">
                        <button type="button" onclick="FranchiseApp.addOrderFormItem()" class="w-full bg-gray-900 hover:bg-black text-white font-semibold py-2 px-3 rounded-xl text-xs cursor-pointer transition">
                            + Tambah Item
                        </button>
                    </div>
                </div>
            </div>

            <div class="overflow-x-auto border border-gray-200 dark:border-gray-800 rounded-xl mb-4">
                <table class="w-full text-xs">
                    <thead>
                        <tr class="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800 text-[11px] uppercase text-gray-500">
                            <th class="px-3 py-2.5 text-left font-semibold">Bahan Baku</th>
                            <th class="px-3 py-2.5 text-left font-semibold">Kemasan</th>
                            <th class="px-3 py-2.5 text-center font-semibold">Qty</th>
                            <th class="px-3 py-2.5 text-right font-semibold">Harga Satuan</th>
                            <th class="px-3 py-2.5 text-right font-semibold">Subtotal</th>
                            <th class="px-3 py-2.5 text-center w-10"></th>
                        </tr>
                    </thead>
                    <tbody>${draftRows}</tbody>
                </table>
            </div>

            <!-- Opsi Biaya Tambahan (Opsional, bisa dinonaktifkan agar tidak masuk nota) -->
            <div class="border border-gray-200 dark:border-gray-800 rounded-xl p-3.5 mb-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <label class="inline-flex items-center gap-2.5 cursor-pointer select-none">
                        <input type="checkbox" id="ord-toggle-extra" ${orderForm.tampil_biaya_tambahan ? 'checked' : ''} onchange="FranchiseApp.toggleOrderExtraFields(this.checked)" class="w-4 h-4 rounded border-gray-300 text-gray-900 focus:ring-0">
                        <span class="text-xs font-semibold text-gray-800 dark:text-gray-200">Aktifkan Ongkir, Diskon & Metode Bayar</span>
                    </label>
                    <span class="text-[11px] text-gray-400">${orderForm.tampil_biaya_tambahan ? 'Aktif — rincian ini akan ikut tampil di Nota' : 'Nonaktif — tidak akan muncul di Nota cetak'}</span>
                </div>
                ${orderForm.tampil_biaya_tambahan ? `
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
                    <div>
                        <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Ongkos Kirim (Rp)</label>
                        <input type="number" id="ord-ongkir" min="0" value="${orderForm.ongkir}" oninput="FranchiseApp.syncOrderFormField('ongkir', Math.max(0, Number(this.value) || 0), true)" class="${inpCls}">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Diskon / Potongan (Rp)</label>
                        <input type="number" id="ord-diskon" min="0" value="${orderForm.diskon}" oninput="FranchiseApp.syncOrderFormField('diskon', Math.max(0, Number(this.value) || 0), true)" class="${inpCls}">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">Metode Pembayaran</label>
                        <select id="ord-metode-bayar" onchange="FranchiseApp.syncOrderFormField('metode_bayar', this.value)" class="${inpCls}">
                            <option value="transfer" ${orderForm.metode_bayar === 'transfer' ? 'selected' : ''}>Transfer Bank</option>
                            <option value="tunai" ${orderForm.metode_bayar === 'tunai' ? 'selected' : ''}>Tunai / Cash</option>
                        </select>
                    </div>
                </div>` : ''}
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center pt-3 border-t border-gray-100 dark:border-gray-800">
                <div class="sm:col-span-4">
                    <input type="text" id="ord-catatan" value="${esc(orderForm.catatan)}" oninput="FranchiseApp.syncOrderFormField('catatan', this.value)" placeholder="Catatan order (opsional)..." class="${inpCls}">
                </div>
                <div class="sm:col-span-4 flex flex-wrap items-center gap-4 text-xs text-gray-500">
                    <div>Berat: <strong class="text-gray-900 dark:text-white">${(totalGramDraft / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg</strong></div>
                    <div>Est. Profit: <strong class="text-gray-900 dark:text-white">${rp(estProfit)}</strong></div>
                    <div>Total: <strong id="ord-live-total" class="text-base text-gray-900 dark:text-white">${rp(totalTagihan)}</strong></div>
                </div>
                <div class="sm:col-span-4 flex flex-wrap justify-end gap-2">
                    <button type="button" onclick="FranchiseApp.submitOrderForm(false)" class="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-xs font-semibold hover:bg-gray-50 cursor-pointer">
                        ${orderForm.editId ? 'Simpan Perubahan' : 'Simpan Order'}
                    </button>
                    <button type="button" onclick="FranchiseApp.submitOrderForm(true)" class="px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-semibold cursor-pointer">
                        <i class="fas fa-print mr-1.5"></i>${orderForm.editId ? 'Simpan & Nota' : 'Simpan & Cetak Nota'}
                    </button>
                </div>
            </div>
        </div>

        <!-- DAFTAR ORDERAN PER TANGGAL (CLEAN WHITE MINIMALIST) -->
        <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 sm:p-5 mb-4">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4 pb-3 border-b border-gray-100 dark:border-gray-800">
                <div>
                    <h3 class="font-bold text-sm sm:text-base text-gray-900 dark:text-white">Daftar Orderan Per Tanggal</h3>
                    <p class="text-[11px] text-gray-500">Dikelompokkan per tanggal order — gunakan filter untuk melihat tanggal atau mitra tertentu.</p>
                </div>
                <div class="flex flex-wrap items-center gap-3 text-xs text-gray-600 dark:text-gray-300">
                    <span>Total: <strong class="text-gray-900 dark:text-white">${activeFiltered.length} Order</strong></span>
                    <span>Berat: <strong class="text-gray-900 dark:text-white">${(summaryGram / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg</strong></span>
                    <span>Omzet: <strong class="text-gray-900 dark:text-white">${rp(summaryOmzet)}</strong></span>
                    <span>Profit: <strong class="text-gray-900 dark:text-white">${rp(summaryProfit)}</strong></span>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Filter Tanggal</label>
                    <select onchange="FranchiseApp.setOrderFilter('mode', this.value)" class="${inpCls}">
                        <option value="all" ${orderFilter.mode === 'all' ? 'selected' : ''}>Semua Tanggal</option>
                        <option value="today" ${orderFilter.mode === 'today' ? 'selected' : ''}>Hari Ini</option>
                        <option value="date" ${orderFilter.mode === 'date' ? 'selected' : ''}>Tanggal Tertentu</option>
                        <option value="range" ${orderFilter.mode === 'range' ? 'selected' : ''}>Rentang Tanggal</option>
                    </select>
                </div>
                ${orderFilter.mode === 'date' ? `
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Pilih Tanggal</label>
                    <input type="date" value="${esc(orderFilter.date)}" onchange="FranchiseApp.setOrderFilter('date', this.value)" class="${inpCls}">
                </div>` : ''}
                ${orderFilter.mode === 'range' ? `
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Dari Tanggal</label>
                    <input type="date" value="${esc(orderFilter.start)}" onchange="FranchiseApp.setOrderFilter('start', this.value)" class="${inpCls}">
                </div>
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Sampai Tanggal</label>
                    <input type="date" value="${esc(orderFilter.end)}" onchange="FranchiseApp.setOrderFilter('end', this.value)" class="${inpCls}">
                </div>` : ''}
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Mitra / Booth</label>
                    <select onchange="FranchiseApp.setOrderFilter('mitra', this.value)" class="${inpCls}">
                        <option value="all">Semua Mitra</option>
                        ${uniqueMitras.map(m => `<option value="${esc(m)}" ${orderFilter.mitra === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Status Order</label>
                    <select onchange="FranchiseApp.setOrderFilter('status_order', this.value)" class="${inpCls}">
                        <option value="all">Semua Status</option>
                        ${Object.entries(ORDER_STATUS_LABELS).map(([k, lbl]) => `<option value="${k}" ${orderFilter.status_order === k ? 'selected' : ''}>${lbl}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Pembayaran</label>
                    <select onchange="FranchiseApp.setOrderFilter('status_bayar', this.value)" class="${inpCls}">
                        <option value="all">Semua</option>
                        <option value="lunas" ${orderFilter.status_bayar === 'lunas' ? 'selected' : ''}>Lunas</option>
                        <option value="belum_lunas" ${orderFilter.status_bayar === 'belum_lunas' ? 'selected' : ''}>Belum Lunas</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Cari</label>
                    <input type="text" value="${esc(orderFilter.search)}" oninput="FranchiseApp.setOrderFilter('search', this.value)" placeholder="No. nota / mitra / bahan..." class="${inpCls}">
                </div>
            </div>
        </div>

        ${groupsHtml}`;
    }

    function computeOrderReportData(ordersList) {
        const activeOrders = ordersList.filter(o => o.status_order !== 'dibatalkan');
        const cancelledCount = ordersList.length - activeOrders.length;

        const byDate = {};
        const byMitra = {};
        const byBahan = {};

        let totalOmzet = 0;
        let totalModal = 0;
        let totalProfit = 0;
        let totalLunas = 0;
        let totalPiutang = 0;
        let totalGramAll = 0;

        activeOrders.forEach(o => {
            const dt = String(o.tanggal || '').slice(0, 10) || 'Tanpa Tanggal';
            const mitra = o.nama_mitra || 'Mitra';
            const omzet = Number(o.total_mitra) || 0;
            const modal = Number(o.total_modal_supplier) || 0;
            const profit = Number(o.total_profit_stokis) || (omzet - modal);
            const gramOrder = calcOrderTotalGram(o);
            const isLunas = o.status_bayar === 'lunas';

            totalOmzet += omzet;
            totalModal += modal;
            totalProfit += profit;
            totalGramAll += gramOrder;
            if (isLunas) totalLunas += omzet;
            else totalPiutang += omzet;

            if (!byDate[dt]) byDate[dt] = { tanggal: dt, count: 0, gram: 0, omzet: 0, modal: 0, profit: 0, lunas: 0, belumLunas: 0 };
            byDate[dt].count += 1;
            byDate[dt].gram += gramOrder;
            byDate[dt].omzet += omzet;
            byDate[dt].modal += modal;
            byDate[dt].profit += profit;
            if (isLunas) byDate[dt].lunas += 1;
            else byDate[dt].belumLunas += 1;

            const mKey = mitra.toLowerCase();
            if (!byMitra[mKey]) byMitra[mKey] = { nama_mitra: mitra, count: 0, lastDate: dt, gram: 0, omzet: 0, lunasRp: 0, piutangRp: 0, profit: 0 };
            byMitra[mKey].count += 1;
            if (dt > byMitra[mKey].lastDate) byMitra[mKey].lastDate = dt;
            byMitra[mKey].gram += gramOrder;
            byMitra[mKey].omzet += omzet;
            if (isLunas) byMitra[mKey].lunasRp += omzet;
            else byMitra[mKey].piutangRp += omzet;
            byMitra[mKey].profit += profit;

            (o.items || []).forEach(it => {
                const namaBahan = it.nama_bahan || 'Bahan Baku';
                const bKey = namaBahan.toLowerCase();
                const qty = Number(it.qty) || 1;
                const gram = (Number(it.berat_gram) || 1000) * qty;
                const sub = Number(it.subtotal_mitra) || 0;
                const mod = Number(it.modal_supplier_subtotal) || 0;
                const prof = Number(it.profit_margin) || (sub - mod);
                const kemLabel = it.kemasan_label || formatKemasanLabel(it.berat_gram);

                if (!byBahan[bKey]) byBahan[bKey] = { nama_bahan: namaBahan, qty: 0, gram: 0, omzet: 0, modal: 0, profit: 0, kemasanCount: {} };
                byBahan[bKey].qty += qty;
                byBahan[bKey].gram += gram;
                byBahan[bKey].omzet += sub;
                byBahan[bKey].modal += mod;
                byBahan[bKey].profit += prof;
                byBahan[bKey].kemasanCount[kemLabel] = (byBahan[bKey].kemasanCount[kemLabel] || 0) + qty;
            });
        });

        return {
            activeOrders,
            cancelledCount,
            totalOmzet,
            totalModal,
            totalProfit,
            totalLunas,
            totalPiutang,
            totalGramAll,
            dateRows: Object.values(byDate).sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
            mitraRows: Object.values(byMitra).sort((a, b) => b.omzet - a.omzet),
            bahanRows: Object.values(byBahan).sort((a, b) => b.gram - a.gram)
        };
    }

    function renderTabLaporanOrderMinimal() {
        const inpCls = 'w-full bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-gray-100 focus:outline-none focus:border-gray-900';
        const filtered = getFilteredOrders({ ...laporanFilter, status_order: 'all', status_bayar: 'all', search: '' }, false);
        const rep = computeOrderReportData(filtered);
        const uniqueMitras = getUniqueMitraNames();
        const showSec = (sec) => laporanFilter.section === 'all' || laporanFilter.section === sec;

        const subTabCls = (sec) => laporanFilter.section === sec
            ? 'bg-gray-900 text-white border-gray-900'
            : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50';

        return `
        <!-- FILTER & EXPORT BAR (CLEAN WHITE MINIMALIST) -->
        <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 sm:p-5 mb-5">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 mb-4 border-b border-gray-100 dark:border-gray-800">
                <div>
                    <h3 class="font-bold text-sm sm:text-base text-gray-900 dark:text-white">Laporan Rekapitulasi Order Franchise</h3>
                    <p class="text-[11px] text-gray-500">Order berstatus Dibatalkan (${rep.cancelledCount}) otomatis dikecualikan dari perhitungan omzet & profit.</p>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button type="button" onclick="FranchiseApp.exportOrderReportExcel()" class="px-3.5 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 hover:bg-gray-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                        <i class="fas fa-file-excel"></i> Export Excel (.xlsx)
                    </button>
                    <button type="button" onclick="FranchiseApp.exportOrderReportPDF()" class="px-3.5 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                        <i class="fas fa-file-pdf"></i> Cetak / Export PDF
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 mb-4">
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Periode Laporan</label>
                    <select onchange="FranchiseApp.setLaporanFilter('mode', this.value)" class="${inpCls}">
                        <option value="this_month" ${laporanFilter.mode === 'this_month' ? 'selected' : ''}>Bulan Ini</option>
                        <option value="today" ${laporanFilter.mode === 'today' ? 'selected' : ''}>Hari Ini</option>
                        <option value="last_7_days" ${laporanFilter.mode === 'last_7_days' ? 'selected' : ''}>7 Hari Terakhir</option>
                        <option value="range" ${laporanFilter.mode === 'range' ? 'selected' : ''}>Rentang Tanggal</option>
                        <option value="all" ${laporanFilter.mode === 'all' ? 'selected' : ''}>Semua Waktu</option>
                    </select>
                </div>
                ${laporanFilter.mode === 'range' ? `
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Dari Tanggal</label>
                    <input type="date" value="${esc(laporanFilter.start)}" onchange="FranchiseApp.setLaporanFilter('start', this.value)" class="${inpCls}">
                </div>
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Sampai Tanggal</label>
                    <input type="date" value="${esc(laporanFilter.end)}" onchange="FranchiseApp.setLaporanFilter('end', this.value)" class="${inpCls}">
                </div>` : ''}
                <div>
                    <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Filter Mitra / Booth</label>
                    <select onchange="FranchiseApp.setLaporanFilter('mitra', this.value)" class="${inpCls}">
                        <option value="all">Semua Mitra / Booth</option>
                        ${uniqueMitras.map(m => `<option value="${esc(m)}" ${laporanFilter.mitra === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                    </select>
                </div>
                <div class="lg:col-span-2 flex items-end">
                    <div class="flex flex-wrap gap-1.5 w-full">
                        <button type="button" onclick="FranchiseApp.setLaporanFilter('section', 'all')" class="px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${subTabCls('all')}">Semua Rekap</button>
                        <button type="button" onclick="FranchiseApp.setLaporanFilter('section', 'tanggal')" class="px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${subTabCls('tanggal')}">Per Tanggal</button>
                        <button type="button" onclick="FranchiseApp.setLaporanFilter('section', 'mitra')" class="px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${subTabCls('mitra')}">Per Mitra</button>
                        <button type="button" onclick="FranchiseApp.setLaporanFilter('section', 'bahan')" class="px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${subTabCls('bahan')}">Per Varian Bahan</button>
                    </div>
                </div>
            </div>

            <!-- 4 KPI Minimalist Putih -->
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div class="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                    <div class="text-[10px] font-semibold uppercase text-gray-400">Total Order Aktif</div>
                    <div class="text-xl font-bold text-gray-900 dark:text-white mt-1">${rep.activeOrders.length} Order</div>
                    <div class="text-[11px] text-gray-500 mt-0.5">${rep.mitraRows.length} Mitra / Booth</div>
                </div>
                <div class="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                    <div class="text-[10px] font-semibold uppercase text-gray-400">Total Bahan Terjual</div>
                    <div class="text-xl font-bold text-gray-900 dark:text-white mt-1">${(rep.totalGramAll / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg</div>
                    <div class="text-[11px] text-gray-500 mt-0.5">${rep.totalGramAll.toLocaleString('id-ID')} gram</div>
                </div>
                <div class="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                    <div class="text-[10px] font-semibold uppercase text-gray-400">Total Omzet Order</div>
                    <div class="text-xl font-bold text-gray-900 dark:text-white mt-1">${rp(rep.totalOmzet)}</div>
                    <div class="text-[11px] text-gray-500 mt-0.5">Lunas: ${rp(rep.totalLunas)} · Piutang: ${rp(rep.totalPiutang)}</div>
                </div>
                <div class="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                    <div class="text-[10px] font-semibold uppercase text-gray-400">Total Profit Stokis</div>
                    <div class="text-xl font-bold text-gray-900 dark:text-white mt-1">${rp(rep.totalProfit)}</div>
                    <div class="text-[11px] text-gray-500 mt-0.5">Modal Supplier: ${rp(rep.totalModal)}</div>
                </div>
            </div>
        </div>

        <!-- TABEL 1: REKAP PER TANGGAL -->
        ${showSec('tanggal') ? `
        <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden mb-5">
            <div class="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <h4 class="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">1. Rekap Orderan Per Tanggal</h4>
                <span class="text-[11px] text-gray-400">${rep.dateRows.length} hari aktif</span>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-xs">
                    <thead>
                        <tr class="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800 text-[11px] uppercase text-gray-500">
                            <th class="px-4 py-2.5 text-left font-semibold">Tanggal</th>
                            <th class="px-4 py-2.5 text-center font-semibold">Jml Order</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Total Berat</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Omzet Tagihan</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Modal Supplier</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Profit Stokis</th>
                            <th class="px-4 py-2.5 text-center font-semibold">Status Bayar</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rep.dateRows.length === 0 ? '<tr><td colspan="7" class="py-8 text-center text-gray-400">Belum ada data order pada periode ini.</td></tr>' : rep.dateRows.map(r => `
                        <tr class="border-b border-gray-100 dark:border-gray-800">
                            <td class="px-4 py-2.5 font-semibold text-gray-900 dark:text-gray-100">${formatTanggalIndo(r.tanggal)}</td>
                            <td class="px-4 py-2.5 text-center">${r.count}</td>
                            <td class="px-4 py-2.5 text-right text-gray-600 dark:text-gray-300">${formatGramKg(r.gram)}</td>
                            <td class="px-4 py-2.5 text-right font-semibold text-gray-900 dark:text-gray-100">${rp(r.omzet)}</td>
                            <td class="px-4 py-2.5 text-right text-gray-500">${rp(r.modal)}</td>
                            <td class="px-4 py-2.5 text-right font-bold text-gray-900 dark:text-gray-100">${rp(r.profit)}</td>
                            <td class="px-4 py-2.5 text-center text-[11px] text-gray-600 dark:text-gray-300">${r.lunas} Lunas / ${r.belumLunas} Belum</td>
                        </tr>`).join('')}
                    </tbody>
                    ${rep.dateRows.length > 0 ? `
                    <tfoot>
                        <tr class="bg-gray-50 dark:bg-gray-800/60 font-bold text-gray-900 dark:text-white border-t border-gray-200 dark:border-gray-700">
                            <td class="px-4 py-2.5">TOTAL</td>
                            <td class="px-4 py-2.5 text-center">${rep.activeOrders.length}</td>
                            <td class="px-4 py-2.5 text-right">${formatGramKg(rep.totalGramAll)}</td>
                            <td class="px-4 py-2.5 text-right">${rp(rep.totalOmzet)}</td>
                            <td class="px-4 py-2.5 text-right">${rp(rep.totalModal)}</td>
                            <td class="px-4 py-2.5 text-right">${rp(rep.totalProfit)}</td>
                            <td class="px-4 py-2.5 text-center">-</td>
                        </tr>
                    </tfoot>` : ''}
                </table>
            </div>
        </div>` : ''}

        <!-- TABEL 2: REKAP PER MITRA / BOOTH -->
        ${showSec('mitra') ? `
        <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden mb-5">
            <div class="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <h4 class="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">2. Rekap Orderan Per Nama Mitra / Booth</h4>
                <span class="text-[11px] text-gray-400">${rep.mitraRows.length} mitra</span>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-xs">
                    <thead>
                        <tr class="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800 text-[11px] uppercase text-gray-500">
                            <th class="px-4 py-2.5 text-left font-semibold">Nama Mitra / Booth</th>
                            <th class="px-4 py-2.5 text-center font-semibold">Jml Order</th>
                            <th class="px-4 py-2.5 text-left font-semibold">Order Terakhir</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Total Berat</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Total Belanja</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Sudah Lunas</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Piutang</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Profit Stokis</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rep.mitraRows.length === 0 ? '<tr><td colspan="8" class="py-8 text-center text-gray-400">Belum ada data mitra pada periode ini.</td></tr>' : rep.mitraRows.map(m => `
                        <tr class="border-b border-gray-100 dark:border-gray-800">
                            <td class="px-4 py-2.5 font-semibold text-gray-900 dark:text-gray-100">${esc(m.nama_mitra)}</td>
                            <td class="px-4 py-2.5 text-center">${m.count}</td>
                            <td class="px-4 py-2.5 text-gray-500 font-mono">${esc(m.lastDate)}</td>
                            <td class="px-4 py-2.5 text-right text-gray-600 dark:text-gray-300">${formatGramKg(m.gram)}</td>
                            <td class="px-4 py-2.5 text-right font-semibold text-gray-900 dark:text-gray-100">${rp(m.omzet)}</td>
                            <td class="px-4 py-2.5 text-right text-gray-600 dark:text-gray-300">${rp(m.lunasRp)}</td>
                            <td class="px-4 py-2.5 text-right text-gray-600 dark:text-gray-300">${rp(m.piutangRp)}</td>
                            <td class="px-4 py-2.5 text-right font-bold text-gray-900 dark:text-gray-100">${rp(m.profit)}</td>
                        </tr>`).join('')}
                    </tbody>
                </table>
            </div>
        </div>` : ''}

        <!-- TABEL 3: REKAP BAHAN TERPAKAI / TERJUAL PER VARIAN -->
        ${showSec('bahan') ? `
        <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden mb-5">
            <div class="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <h4 class="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">3. Rekap Jumlah Bahan Terjual / Terpakai (Per Varian)</h4>
                <span class="text-[11px] text-gray-400">${rep.bahanRows.length} varian bahan</span>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-xs">
                    <thead>
                        <tr class="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800 text-[11px] uppercase text-gray-500">
                            <th class="px-4 py-2.5 text-left font-semibold">Varian Bahan Baku</th>
                            <th class="px-4 py-2.5 text-center font-semibold">Total Qty Paket</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Total Berat (Kg & Gram)</th>
                            <th class="px-4 py-2.5 text-left font-semibold">Rincian Kemasan</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Omzet Varian</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Modal Supplier</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Profit Varian</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rep.bahanRows.length === 0 ? '<tr><td colspan="7" class="py-8 text-center text-gray-400">Belum ada data penjualan bahan pada periode ini.</td></tr>' : rep.bahanRows.map(b => {
                            const kemSummary = Object.entries(b.kemasanCount).map(([k, q]) => `${esc(k)} ×${q}`).join(', ');
                            return `
                            <tr class="border-b border-gray-100 dark:border-gray-800">
                                <td class="px-4 py-2.5 font-semibold text-gray-900 dark:text-gray-100">${esc(b.nama_bahan)}</td>
                                <td class="px-4 py-2.5 text-center">${b.qty}</td>
                                <td class="px-4 py-2.5 text-right font-semibold text-gray-900 dark:text-gray-100">${formatGramKg(b.gram)}</td>
                                <td class="px-4 py-2.5 text-gray-500">${kemSummary}</td>
                                <td class="px-4 py-2.5 text-right font-semibold text-gray-900 dark:text-gray-100">${rp(b.omzet)}</td>
                                <td class="px-4 py-2.5 text-right text-gray-500">${rp(b.modal)}</td>
                                <td class="px-4 py-2.5 text-right font-bold text-gray-900 dark:text-gray-100">${rp(b.profit)}</td>
                            </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        </div>` : ''}`;
    }

    // ----- Order Tab Actions -----
    function addOrderFormItem() {
        syncOrderFormInputs();
        const bahanId = document.getElementById('ord-add-bahan')?.value;
        const kemVal = document.getElementById('ord-add-kemasan')?.value;
        const customGram = Number(document.getElementById('ord-add-custom-gram')?.value) || 300;
        const qty = Math.max(1, Number(document.getElementById('ord-add-qty')?.value) || 1);
        const bahan = stateHarga.find(b => String(b.id) === String(bahanId));
        if (!bahan) return showToast('Tambahkan data harga bahan baku terlebih dahulu.', 'warn');

        const beratGram = kemVal === 'custom' ? Math.max(1, customGram) : Number(kemVal);
        const hargaSatuan = calcHargaKemasan(bahan, beratGram);

        orderForm.items.push({
            bahan_id: bahan.id,
            barang_id: bahan.barang_id || null,
            nama_bahan: bahan.nama_bahan,
            berat_gram: beratGram,
            kemasan_label: formatKemasanLabel(beratGram),
            qty,
            harga_satuan_mitra: hargaSatuan
        });
        renderHargaFranchisePage();
    }

    async function submitOrderForm(andPrint) {
        syncOrderFormInputs();
        if (orderForm.items.length === 0) return showToast('Minimal tambahkan 1 item bahan baku.', 'warn');
        if (!String(orderForm.nama_mitra || '').trim()) return showToast('Isi nama Mitra / Booth terlebih dahulu.', 'warn');

        const payload = {
            tanggal: orderForm.tanggal || todayISO(),
            mitra_id: orderForm.mitra_id ? Number(orderForm.mitra_id) : null,
            nama_mitra: orderForm.nama_mitra.trim(),
            status_order: orderForm.status_order,
            status_bayar: orderForm.status_bayar,
            metode_bayar: orderForm.metode_bayar,
            tampil_biaya_tambahan: orderForm.tampil_biaya_tambahan,
            ongkir: orderForm.tampil_biaya_tambahan ? orderForm.ongkir : 0,
            diskon: orderForm.tampil_biaya_tambahan ? orderForm.diskon : 0,
            catatan: orderForm.catatan,
            items: orderForm.items
        };

        const isEdit = Boolean(orderForm.editId);
        const url = isEdit ? `/api/franchise/orders/${orderForm.editId}` : '/api/franchise/orders';
        const method = isEdit ? 'PUT' : 'POST';

        const res = await apiFetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res && res.ok) {
            const data = await res.json();
            const targetId = isEdit ? orderForm.editId : data.id;
            showToast(isEdit ? 'Order berhasil diperbarui & stok disinkronkan!' : `Order ${data.no_nota} tersimpan & stok otomatis disinkronkan!`, 'success');
            resetOrderForm();
            await fetchOrders();
            renderHargaFranchisePage();
            if (andPrint && targetId) printNota(targetId);
        } else {
            showToast('Gagal menyimpan orderan mitra', 'error');
        }
    }

    function editOrderInForm(orderId) {
        const o = stateOrders.find(x => String(x.id) === String(orderId));
        if (!o) return;
        orderForm = {
            editId: o.id,
            editNoNota: o.no_nota,
            mitra_id: o.mitra_id ? String(o.mitra_id) : '',
            nama_mitra: o.nama_mitra || '',
            tanggal: o.tanggal || todayISO(),
            status_order: o.status_order || 'diproses',
            status_bayar: o.status_bayar || 'belum_lunas',
            metode_bayar: o.metode_bayar || 'transfer',
            tampil_biaya_tambahan: Boolean(o.tampil_biaya_tambahan),
            ongkir: Number(o.ongkir) || 0,
            diskon: Number(o.diskon) || 0,
            catatan: o.catatan || '',
            items: (o.items || []).map(it => ({
                bahan_id: it.bahan_id,
                barang_id: it.barang_id || null,
                nama_bahan: it.nama_bahan,
                berat_gram: Number(it.berat_gram) || 1000,
                kemasan_label: it.kemasan_label || formatKemasanLabel(it.berat_gram),
                qty: Number(it.qty) || 1,
                harga_satuan_mitra: Number(it.harga_satuan_mitra) || 0
            }))
        };
        renderHargaFranchisePage();
        document.getElementById('franchise-order-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    async function changeOrderStatus(id, nextStatus) {
        const res = await apiFetch(`/api/franchise/orders/${id}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status_order: nextStatus })
        });
        if (res && res.ok) {
            showToast(`Status order diubah ke ${ORDER_STATUS_LABELS[nextStatus] || nextStatus} (stok gudang otomatis menyesuaikan).`, 'success');
            await fetchOrders();
            renderHargaFranchisePage();
        }
    }

    async function toggleOrderBayar(id, nextBayar) {
        const res = await apiFetch(`/api/franchise/orders/${id}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status_bayar: nextBayar })
        });
        if (res && res.ok) {
            showToast(`Pembayaran diperbarui menjadi ${nextBayar === 'lunas' ? 'LUNAS' : 'BELUM LUNAS'}.`, 'success');
            await fetchOrders();
            renderHargaFranchisePage();
        }
    }

    async function deleteOrderItem(id, noNota) {
        if (!confirm(`Hapus order "${noNota}"? Jika stok gudang sudah terpotong oleh order ini, stok akan dikembalikan otomatis.`)) return;
        const res = await apiFetch(`/api/franchise/orders/${id}`, { method: 'DELETE' });
        if (res && res.ok) {
            if (String(orderForm.editId) === String(id)) resetOrderForm();
            showToast(`Order ${noNota} dihapus & stok disinkronkan.`, 'success');
            await fetchOrders();
            renderHargaFranchisePage();
        }
    }

    function exportOrderReportExcel() {
        const filtered = getFilteredOrders({ ...laporanFilter, status_order: 'all', status_bayar: 'all', search: '' }, false);
        const rep = computeOrderReportData(filtered);

        if (typeof window.XLSX !== 'undefined') {
            const wb = window.XLSX.utils.book_new();

            const wsDateData = rep.dateRows.map(r => ({
                'Tanggal': r.tanggal,
                'Jumlah Order': r.count,
                'Total Berat (Gram)': r.gram,
                'Total Berat (Kg)': Math.round((r.gram / 1000) * 100) / 100,
                'Omzet Tagihan (Rp)': r.omzet,
                'Modal Supplier (Rp)': r.modal,
                'Profit Stokis (Rp)': r.profit,
                'Order Lunas': r.lunas,
                'Belum Lunas': r.belumLunas
            }));
            window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(wsDateData.length ? wsDateData : [{ Info: 'Tidak ada data' }]), 'Rekap Per Tanggal');

            const wsMitraData = rep.mitraRows.map(m => ({
                'Nama Mitra / Booth': m.nama_mitra,
                'Jumlah Order': m.count,
                'Order Terakhir': m.lastDate,
                'Total Berat (Gram)': m.gram,
                'Total Berat (Kg)': Math.round((m.gram / 1000) * 100) / 100,
                'Total Belanja (Rp)': m.omzet,
                'Sudah Lunas (Rp)': m.lunasRp,
                'Piutang (Rp)': m.piutangRp,
                'Profit Stokis (Rp)': m.profit
            }));
            window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(wsMitraData.length ? wsMitraData : [{ Info: 'Tidak ada data' }]), 'Rekap Per Mitra');

            const wsBahanData = rep.bahanRows.map(b => ({
                'Varian Bahan Baku': b.nama_bahan,
                'Total Qty Paket': b.qty,
                'Total Berat (Gram)': b.gram,
                'Total Berat (Kg)': Math.round((b.gram / 1000) * 100) / 100,
                'Rincian Kemasan': Object.entries(b.kemasanCount).map(([k, q]) => `${k} x${q}`).join(', '),
                'Omzet Varian (Rp)': b.omzet,
                'Modal Supplier (Rp)': b.modal,
                'Profit Varian (Rp)': b.profit
            }));
            window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(wsBahanData.length ? wsBahanData : [{ Info: 'Tidak ada data' }]), 'Rekap Bahan Terjual');

            const wsDetailData = rep.activeOrders.map(o => ({
                'No. Nota': o.no_nota,
                'Tanggal': o.tanggal,
                'Mitra / Booth': o.nama_mitra,
                'Rincian Item': (o.items || []).map(x => `${x.nama_bahan} (${x.kemasan_label} x${x.qty})`).join('; '),
                'Total Berat (Gram)': calcOrderTotalGram(o),
                'Status Order': ORDER_STATUS_LABELS[o.status_order] || o.status_order,
                'Status Bayar': o.status_bayar === 'lunas' ? 'Lunas' : 'Belum Lunas',
                'Total Tagihan (Rp)': o.total_mitra,
                'Modal Supplier (Rp)': o.total_modal_supplier || 0,
                'Profit Stokis (Rp)': o.total_profit_stokis || 0
            }));
            window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(wsDetailData.length ? wsDetailData : [{ Info: 'Tidak ada data' }]), 'Detail Order');

            window.XLSX.writeFile(wb, `Laporan_Order_Franchise_HALTEA_${todayISO()}.xlsx`);
            showToast('File Excel (.xlsx) laporan order franchise berhasil diunduh!', 'success');
            return;
        }

        // CSV fallback
        const lines = [['Tanggal', 'Jumlah Order', 'Berat (gr)', 'Omzet', 'Modal', 'Profit'].join(',')];
        rep.dateRows.forEach(r => lines.push([r.tanggal, r.count, r.gram, r.omzet, r.modal, r.profit].join(',')));
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Laporan_Order_Franchise_${todayISO()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }

    function exportOrderReportPDF() {
        const filtered = getFilteredOrders({ ...laporanFilter, status_order: 'all', status_bayar: 'all', search: '' }, false);
        const rep = computeOrderReportData(filtered);
        const w = window.open('', '_blank', 'width=960,height=780');
        if (!w) return window.print();

        const tblStyle = 'width:100%; border-collapse:collapse; font-size:11px; margin-bottom:18px;';
        const thStyle = 'border:1px solid #d1d5db; background:#f9fafb; padding:6px 8px; text-align:left;';
        const tdStyle = 'border:1px solid #e5e7eb; padding:6px 8px;';

        w.document.write(`
        <html><head><title>Laporan Order Franchise HALTEA - ${todayISO()}</title>
        <style>body{font-family:Arial,sans-serif;padding:24px;color:#111827;} h1{font-size:18px;margin:0 0 4px;} h3{font-size:13px;margin:18px 0 8px;}</style>
        </head><body>
            <div style="border-bottom:2px solid #111827; padding-bottom:10px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:flex-end;">
                <div>
                    <h1>LAPORAN ORDER FRANCHISE HALTEA</h1>
                    <div style="font-size:11px; color:#6b7280;">Periode: ${esc(laporanFilter.mode.toUpperCase())} | Mitra: ${esc(laporanFilter.mitra === 'all' ? 'Semua Mitra' : laporanFilter.mitra)}</div>
                </div>
                <div style="font-size:11px; color:#6b7280;">Dicetak: ${todayISO()}</div>
            </div>
            <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:18px;">
                <div style="border:1px solid #d1d5db; padding:10px; border-radius:8px;"><div style="font-size:10px;color:#6b7280;">TOTAL ORDER</div><div style="font-size:15px;font-weight:700;">${rep.activeOrders.length} Order</div></div>
                <div style="border:1px solid #d1d5db; padding:10px; border-radius:8px;"><div style="font-size:10px;color:#6b7280;">TOTAL BERAT BAHAN</div><div style="font-size:15px;font-weight:700;">${(rep.totalGramAll / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg</div></div>
                <div style="border:1px solid #d1d5db; padding:10px; border-radius:8px;"><div style="font-size:10px;color:#6b7280;">TOTAL OMZET</div><div style="font-size:15px;font-weight:700;">${rp(rep.totalOmzet)}</div></div>
                <div style="border:1px solid #d1d5db; padding:10px; border-radius:8px;"><div style="font-size:10px;color:#6b7280;">PROFIT STOKIS</div><div style="font-size:15px;font-weight:700;">${rp(rep.totalProfit)}</div></div>
            </div>
            <h3>1. Rekap Per Tanggal</h3>
            <table style="${tblStyle}">
                <thead><tr><th style="${thStyle}">Tanggal</th><th style="${thStyle}">Order</th><th style="${thStyle}">Total Berat</th><th style="${thStyle}">Omzet</th><th style="${thStyle}">Modal</th><th style="${thStyle}">Profit</th></tr></thead>
                <tbody>${rep.dateRows.map(r => `<tr><td style="${tdStyle}">${formatTanggalIndo(r.tanggal)}</td><td style="${tdStyle}">${r.count}</td><td style="${tdStyle}">${formatGramKg(r.gram)}</td><td style="${tdStyle}">${rp(r.omzet)}</td><td style="${tdStyle}">${rp(r.modal)}</td><td style="${tdStyle}"><b>${rp(r.profit)}</b></td></tr>`).join('')}</tbody>
            </table>
            <h3>2. Rekap Per Mitra / Booth</h3>
            <table style="${tblStyle}">
                <thead><tr><th style="${thStyle}">Mitra / Booth</th><th style="${thStyle}">Order</th><th style="${thStyle}">Berat</th><th style="${thStyle}">Total Belanja</th><th style="${thStyle}">Lunas</th><th style="${thStyle}">Piutang</th><th style="${thStyle}">Profit</th></tr></thead>
                <tbody>${rep.mitraRows.map(m => `<tr><td style="${tdStyle}">${esc(m.nama_mitra)}</td><td style="${tdStyle}">${m.count}</td><td style="${tdStyle}">${formatGramKg(m.gram)}</td><td style="${tdStyle}">${rp(m.omzet)}</td><td style="${tdStyle}">${rp(m.lunasRp)}</td><td style="${tdStyle}">${rp(m.piutangRp)}</td><td style="${tdStyle}"><b>${rp(m.profit)}</b></td></tr>`).join('')}</tbody>
            </table>
            <h3>3. Rekap Jumlah Bahan Terjual (Per Varian)</h3>
            <table style="${tblStyle}">
                <thead><tr><th style="${thStyle}">Varian Bahan</th><th style="${thStyle}">Qty</th><th style="${thStyle}">Total Berat</th><th style="${thStyle}">Kemasan</th><th style="${thStyle}">Omzet</th><th style="${thStyle}">Profit</th></tr></thead>
                <tbody>${rep.bahanRows.map(b => `<tr><td style="${tdStyle}">${esc(b.nama_bahan)}</td><td style="${tdStyle}">${b.qty}</td><td style="${tdStyle}">${formatGramKg(b.gram)}</td><td style="${tdStyle}">${Object.entries(b.kemasanCount).map(([k, q]) => `${esc(k)} ×${q}`).join(', ')}</td><td style="${tdStyle}">${rp(b.omzet)}</td><td style="${tdStyle}"><b>${rp(b.profit)}</b></td></tr>`).join('')}</tbody>
            </table>
            <script>window.onload=function(){window.print();}</script>
        </body></html>`);
        w.document.close();
    }

    // ============================================================
    // 2. HALAMAN BELANJA & ORDER BAHAN (ADMIN & MITRA)
    // ============================================================
    let belanjaBookMode = 'harian'; // harian | bulanan | tahunan | detail
    let belanjaBookFilter = { year: 'all', month: 'all', date: '', search: '' };
    let belanjaFormMeta = { tanggal: todayISO(), supplier: '', catatan: '' };

    function syncBelanjaFormMeta() {
        const t = document.getElementById('belanja-tanggal');
        const s = document.getElementById('belanja-supplier');
        const c = document.getElementById('belanja-catatan');
        if (t) belanjaFormMeta.tanggal = t.value || todayISO();
        if (s && !s.readOnly) belanjaFormMeta.supplier = s.value;
        if (c) belanjaFormMeta.catatan = c.value;
    }

    async function loadBelanjaPage() {
        const container = document.getElementById('page-belanja-bahan');
        if (!container) return;
        await Promise.all([fetchHargaFranchise(), fetchOrders(), fetchBelanja()]);
        renderBelanjaPage();
        onBelanjaInputPreview();
    }

    function renderBelanjaPage() {
        const container = document.getElementById('page-belanja-bahan');
        if (!container) return;
        const isAdmin = getRole() === 'admin';
        const pendingOrders = stateOrders.filter(o => o.status_order === 'menunggu');

        // Render child tabs into the attached header sub-navigation bar
        const subnavBar = document.getElementById('top-subnav-bar');
        if (subnavBar) {
            subnavBar.classList.remove('hidden');
            if (isAdmin) {
                subnavBar.innerHTML = `
                    <button type="button" onclick="window.openTopNavItem('harga_franchise','daftar')" class="subnav-tab">
                        <i class="fas fa-table text-[11px]"></i><span>Harga & Margin</span>
                    </button>
                    <button type="button" onclick="window.openTopNavItem('harga_franchise','orders')" class="subnav-tab">
                        <i class="fas fa-clipboard-list text-[11px]"></i><span>Order & Nota Mitra</span>
                        ${pendingOrders.length ? `<span class="px-1.5 py-0.2 text-[10px] rounded-full bg-red-100 text-red-700 font-bold">${pendingOrders.length}</span>` : ''}
                    </button>
                    <button type="button" onclick="window.openTopNavItem('harga_franchise','laporan')" class="subnav-tab">
                        <i class="fas fa-chart-bar text-[11px]"></i><span>Rekap Order</span>
                    </button>
                    <button type="button" onclick="window.openTopNavItem('harga_franchise','nota')" class="subnav-tab">
                        <i class="fas fa-receipt text-[11px]"></i><span>Cetak Nota</span>
                    </button>
                    <button type="button" onclick="FranchiseApp.switchBelanjaTab('utama')" class="subnav-tab ${activeBelanjaTab === 'utama' ? 'active' : ''}">
                        <i class="fas fa-truck-loading text-[11px]"></i><span>Belanja Supplier</span>
                    </button>
                    <button type="button" onclick="FranchiseApp.switchBelanjaTab('riwayat')" class="subnav-tab ${activeBelanjaTab === 'riwayat' ? 'active' : ''}">
                        <i class="fas fa-book text-[11px]"></i><span>Riwayat Belanja</span>
                    </button>`;
            } else {
                subnavBar.innerHTML = `
                    <button type="button" onclick="FranchiseApp.switchBelanjaTab('utama')" class="subnav-tab ${activeBelanjaTab === 'utama' ? 'active' : ''}">
                        <i class="fas fa-paper-plane text-[11px]"></i><span>Kirim Order ke Pusat</span>
                    </button>
                    <button type="button" onclick="FranchiseApp.switchBelanjaTab('kedua')" class="subnav-tab ${activeBelanjaTab === 'kedua' ? 'active' : ''}">
                        <i class="fas fa-bag-shopping text-[11px]"></i><span>Belanja Mandiri / Luar</span>
                    </button>
                    <button type="button" onclick="FranchiseApp.switchBelanjaTab('riwayat')" class="subnav-tab ${activeBelanjaTab === 'riwayat' ? 'active' : ''}">
                        <i class="fas fa-book text-[11px]"></i><span>Riwayat & Pembukuan</span>
                    </button>`;
            }
        }

        container.innerHTML = `
        <div class="mb-5">
            <h1 class="text-lg sm:text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <i class="fas fa-cart-flatbed text-gray-700 dark:text-gray-200"></i>
                <span>${isAdmin ? 'Belanja Supplier & Order Masuk Mitra' : 'Order Bahan ke Pusat & Belanja Booth'}</span>
            </h1>
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                ${isAdmin
                    ? 'Catat belanja supplier per paket & gramasi, serta pantau pembukuan otomatis.'
                    : 'Kirim permintaan bahan ke Gudang Pusat atau catat belanja mandiri booth Anda.'}
            </p>
        </div>

        <div id="belanja-tab-body">
            ${renderBelanjaTabContent(isAdmin, pendingOrders)}
        </div>`;
    }

    function getBelanjaItemTotalGram(it) {
        return (Number(it.qty_beli) || 0) * (Number(it.berat_gram) || 1000);
    }

    function computeBelanjaBookkeeping(list) {
        const daily = {};
        const monthly = {};
        const yearly = {};
        let totalTransaksi = 0;
        let totalGram = 0;
        let totalNominal = 0;

        list.forEach(b => {
            const tgl = String(b.tanggal || '').slice(0, 10) || 'Tanpa Tanggal';
            const ym = tgl.slice(0, 7);
            const yr = tgl.slice(0, 4);
            const nom = Number(b.total_belanja) || 0;
            const gram = (b.items || []).reduce((s, it) => s + getBelanjaItemTotalGram(it), 0);

            totalTransaksi += 1;
            totalGram += gram;
            totalNominal += nom;

            if (!daily[tgl]) daily[tgl] = { tanggal: tgl, count: 0, gram: 0, total: 0, suppliers: new Set(), itemsCount: 0 };
            daily[tgl].count += 1;
            daily[tgl].gram += gram;
            daily[tgl].total += nom;
            daily[tgl].itemsCount += (b.items || []).length;
            if (b.supplier_nama) daily[tgl].suppliers.add(b.supplier_nama);

            if (!monthly[ym]) monthly[ym] = { bulan: ym, count: 0, gram: 0, total: 0 };
            monthly[ym].count += 1;
            monthly[ym].gram += gram;
            monthly[ym].total += nom;

            if (!yearly[yr]) yearly[yr] = { tahun: yr, count: 0, gram: 0, total: 0, months: new Set() };
            yearly[yr].count += 1;
            yearly[yr].gram += gram;
            yearly[yr].total += nom;
            yearly[yr].months.add(ym);
        });

        return {
            totalTransaksi,
            totalGram,
            totalNominal,
            dailyRows: Object.values(daily).sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
            monthlyRows: Object.values(monthly).sort((a, b) => b.bulan.localeCompare(a.bulan)),
            yearlyRows: Object.values(yearly).sort((a, b) => b.tahun.localeCompare(a.tahun))
        };
    }

    function formatBulanIndo(ym) {
        if (!ym || ym.length < 7) return ym || '-';
        const d = new Date(ym + '-01T00:00:00');
        if (isNaN(d.getTime())) return ym;
        return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    }

    function getFilteredBelanjaList() {
        const q = (belanjaBookFilter.search || '').trim().toLowerCase();
        return stateBelanja.filter(b => {
            const tgl = String(b.tanggal || '').slice(0, 10);
            if (belanjaBookFilter.year !== 'all' && tgl.slice(0, 4) !== belanjaBookFilter.year) return false;
            if (belanjaBookFilter.month !== 'all' && tgl.slice(0, 7) !== belanjaBookFilter.month) return false;
            if (belanjaBookFilter.date && tgl !== belanjaBookFilter.date) return false;
            if (q) {
                const hay = [b.supplier_nama, b.catatan, ...(b.items || []).map(x => x.nama_bahan)].join(' ').toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }

    function renderBelanjaTabContent(isAdmin, pendingOrders) {
        if (activeBelanjaTab === 'riwayat') {
            const yearsSet = new Set(stateBelanja.map(b => String(b.tanggal || '').slice(0, 4)).filter(Boolean));
            const monthsSet = new Set(stateBelanja.map(b => String(b.tanggal || '').slice(0, 7)).filter(Boolean));
            const filteredList = getFilteredBelanjaList();
            const bk = computeBelanjaBookkeeping(filteredList);

            const modeBtn = (m, lbl) => `<button type="button" onclick="FranchiseApp.setBelanjaBookMode('${m}')" class="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${belanjaBookMode === m ? 'bg-gray-900 text-white border-gray-900' : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50'}">${lbl}</button>`;

            let bookTableHtml = '';
            if (belanjaBookMode === 'harian') {
                bookTableHtml = `
                <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden">
                    <div class="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                        <h3 class="font-bold text-sm text-gray-900 dark:text-white">Pembukuan Belanja Harian (Per Tanggal)</h3>
                        <span class="text-[11px] text-gray-400">${bk.dailyRows.length} hari tercatat</span>
                    </div>
                    <div class="overflow-x-auto"><table class="w-full text-xs">
                        <thead><tr class="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800 text-gray-500 uppercase text-[11px]">
                            <th class="px-4 py-2.5 text-left font-semibold">Tanggal</th>
                            <th class="px-4 py-2.5 text-center font-semibold">Jml Transaksi</th>
                            <th class="px-4 py-2.5 text-left font-semibold">Supplier</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Total Berat Bahan</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Total Belanja Hari Ini</th>
                        </tr></thead>
                        <tbody>${bk.dailyRows.length === 0 ? '<tr><td colspan="5" class="py-8 text-center text-gray-400">Belum ada data pembukuan harian.</td></tr>' : bk.dailyRows.map(r => `
                            <tr class="border-b border-gray-100 dark:border-gray-800">
                                <td class="px-4 py-2.5 font-semibold text-gray-900 dark:text-white">${formatTanggalIndo(r.tanggal)}</td>
                                <td class="px-4 py-2.5 text-center">${r.count} trx (${r.itemsCount} item)</td>
                                <td class="px-4 py-2.5 text-gray-600 dark:text-gray-300">${r.suppliers.size ? esc(Array.from(r.suppliers).join(', ')) : 'Supplier Utama'}</td>
                                <td class="px-4 py-2.5 text-right text-gray-700 dark:text-gray-300">${formatGramKg(r.gram)}</td>
                                <td class="px-4 py-2.5 text-right font-bold text-gray-900 dark:text-white">${rp(r.total)}</td>
                            </tr>`).join('')}</tbody>
                    </table></div>
                </div>`;
            } else if (belanjaBookMode === 'bulanan') {
                bookTableHtml = `
                <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden">
                    <div class="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                        <h3 class="font-bold text-sm text-gray-900 dark:text-white">Pembukuan Belanja Bulanan (Per Bulan)</h3>
                        <span class="text-[11px] text-gray-400">${bk.monthlyRows.length} bulan</span>
                    </div>
                    <div class="overflow-x-auto"><table class="w-full text-xs">
                        <thead><tr class="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800 text-gray-500 uppercase text-[11px]">
                            <th class="px-4 py-2.5 text-left font-semibold">Bulan</th>
                            <th class="px-4 py-2.5 text-center font-semibold">Jml Transaksi</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Total Berat Bahan</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Rata-rata / Transaksi</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Total Belanja Bulanan</th>
                        </tr></thead>
                        <tbody>${bk.monthlyRows.length === 0 ? '<tr><td colspan="5" class="py-8 text-center text-gray-400">Belum ada data pembukuan bulanan.</td></tr>' : bk.monthlyRows.map(m => `
                            <tr class="border-b border-gray-100 dark:border-gray-800">
                                <td class="px-4 py-2.5 font-semibold text-gray-900 dark:text-white">${formatBulanIndo(m.bulan)}</td>
                                <td class="px-4 py-2.5 text-center">${m.count} trx</td>
                                <td class="px-4 py-2.5 text-right text-gray-700 dark:text-gray-300">${formatGramKg(m.gram)}</td>
                                <td class="px-4 py-2.5 text-right text-gray-500">${rp(m.count ? m.total / m.count : 0)}</td>
                                <td class="px-4 py-2.5 text-right font-bold text-gray-900 dark:text-white">${rp(m.total)}</td>
                            </tr>`).join('')}</tbody>
                    </table></div>
                </div>`;
            } else if (belanjaBookMode === 'tahun' || belanjaBookMode === 'tahunan') {
                bookTableHtml = `
                <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden">
                    <div class="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                        <h3 class="font-bold text-sm text-gray-900 dark:text-white">Pembukuan Belanja Tahunan (Per Tahun)</h3>
                        <span class="text-[11px] text-gray-400">${bk.yearlyRows.length} tahun</span>
                    </div>
                    <div class="overflow-x-auto"><table class="w-full text-xs">
                        <thead><tr class="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800 text-gray-500 uppercase text-[11px]">
                            <th class="px-4 py-2.5 text-left font-semibold">Tahun</th>
                            <th class="px-4 py-2.5 text-center font-semibold">Jml Transaksi</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Total Berat Bahan</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Rata-rata / Bulan Aktif</th>
                            <th class="px-4 py-2.5 text-right font-semibold">Total Belanja Tahunan</th>
                        </tr></thead>
                        <tbody>${bk.yearlyRows.length === 0 ? '<tr><td colspan="5" class="py-8 text-center text-gray-400">Belum ada data pembukuan tahunan.</td></tr>' : bk.yearlyRows.map(y => `
                            <tr class="border-b border-gray-100 dark:border-gray-800">
                                <td class="px-4 py-2.5 font-bold text-gray-900 dark:text-white">${esc(y.tahun)}</td>
                                <td class="px-4 py-2.5 text-center">${y.count} trx</td>
                                <td class="px-4 py-2.5 text-right text-gray-700 dark:text-gray-300">${formatGramKg(y.gram)}</td>
                                <td class="px-4 py-2.5 text-right text-gray-500">${rp(y.months.size ? y.total / y.months.size : 0)}</td>
                                <td class="px-4 py-2.5 text-right font-bold text-gray-900 dark:text-white">${rp(y.total)}</td>
                            </tr>`).join('')}</tbody>
                    </table></div>
                </div>`;
            } else {
                const detailRows = filteredList.length === 0
                    ? `<tr><td colspan="7" class="py-8 text-center text-gray-400">Belum ada riwayat belanja.</td></tr>`
                    : filteredList.map(b => {
                        const gramTotal = (b.items || []).reduce((s, it) => s + getBelanjaItemTotalGram(it), 0);
                        const itemLines = (b.items || []).map(x => {
                            const bg = Number(x.berat_gram) || 1000;
                            const hrg = Number(x.harga_aktual) || 0;
                            const perGr = Math.round((hrg / bg) * 10) / 10;
                            return `<div><b>${esc(x.nama_bahan)}</b> · ${bg} gr/${esc(x.satuan || 'Paket')} ×${x.qty_beli} @ ${rp(hrg)} <span class="text-gray-400">(${rp(perGr)}/gr)</span></div>`;
                        }).join('');
                        return `
                        <tr class="border-b border-gray-100 dark:border-gray-800 align-top">
                            <td class="px-3 py-2.5 text-xs text-gray-500 font-mono whitespace-nowrap">${esc(b.tanggal)}</td>
                            <td class="px-3 py-2.5 text-xs font-semibold text-gray-900 dark:text-white">${esc(b.supplier_nama || (isAdmin ? 'Supplier Utama' : 'Belanja Mandiri'))}</td>
                            <td class="px-3 py-2.5 text-xs"><span class="px-2 py-0.5 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-semibold uppercase text-[10px]">${esc(b.sumber)}</span></td>
                            <td class="px-3 py-2.5 text-xs text-gray-700 dark:text-gray-300 space-y-0.5">${itemLines}</td>
                            <td class="px-3 py-2.5 text-right text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap">${formatGramKg(gramTotal)}</td>
                            <td class="px-3 py-2.5 text-right font-bold text-gray-900 dark:text-white whitespace-nowrap">${rp(b.total_belanja)}</td>
                            <td class="px-3 py-2.5 text-center">
                                <button onclick="FranchiseApp.deleteBelanja(${b.id})" class="text-gray-400 hover:text-gray-900 dark:hover:text-white text-xs cursor-pointer"><i class="fas fa-trash"></i></button>
                            </td>
                        </tr>`;
                    }).join('');

                bookTableHtml = `
                <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden">
                    <div class="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800"><h3 class="font-bold text-sm text-gray-900 dark:text-white">${isAdmin ? 'Detail Riwayat Belanja Gudang ke Supplier' : 'Detail Riwayat Belanja Mandiri Booth'}</h3></div>
                    <div class="overflow-x-auto"><table class="w-full text-xs">
                        <thead><tr class="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800 text-gray-500 uppercase text-[11px]">
                            <th class="px-3 py-2.5 text-left font-semibold">Tanggal</th>
                            <th class="px-3 py-2.5 text-left font-semibold">Supplier / Toko</th>
                            <th class="px-3 py-2.5 text-left font-semibold">Sumber</th>
                            <th class="px-3 py-2.5 text-left font-semibold">Rincian Bahan, Gramasi & Harga Satuan</th>
                            <th class="px-3 py-2.5 text-right font-semibold">Total Berat</th>
                            <th class="px-3 py-2.5 text-right font-semibold">Total Belanja</th>
                            <th class="px-3 py-2.5 text-center font-semibold">Aksi</th>
                        </tr></thead>
                        <tbody>${detailRows}</tbody>
                    </table></div>
                </div>`;
            }

            const mitraOrderRows = !isAdmin ? `
                <div class="bg-white dark:bg-gray-900 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 mb-5">
                    <div class="p-4 border-b border-gray-100 dark:border-gray-800"><h3 class="font-bold text-sm text-gray-900 dark:text-white">Riwayat Permintaan Order ke Gudang Pusat</h3></div>
                    <div class="overflow-x-auto"><table class="w-full text-xs">
                        <thead><tr class="bg-gray-50 dark:bg-gray-800/50 text-gray-500 uppercase text-[11px]">
                            <th class="px-3 py-2 text-left">No. Nota</th><th class="px-3 py-2 text-left">Tanggal</th><th class="px-3 py-2 text-left">Item</th><th class="px-3 py-2 text-right">Total</th><th class="px-3 py-2 text-center">Status</th><th class="px-3 py-2 text-center">Aksi</th>
                        </tr></thead>
                        <tbody>${stateOrders.length === 0 ? '<tr><td colspan="6" class="py-6 text-center text-gray-400">Belum ada order ke pusat.</td></tr>' : stateOrders.map(o => `
                            <tr class="border-b border-gray-100 dark:border-gray-800">
                                <td class="px-3 py-2.5 font-mono font-bold">${esc(o.no_nota)}</td>
                                <td class="px-3 py-2.5 text-gray-500">${esc(o.tanggal)}</td>
                                <td class="px-3 py-2.5">${(o.items || []).map(x => `${esc(x.nama_bahan)} (${esc(x.kemasan_label)} ×${x.qty})`).join(', ')}</td>
                                <td class="px-3 py-2.5 text-right font-bold">${rp(o.total_mitra)}</td>
                                <td class="px-3 py-2.5 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold border border-gray-200 bg-gray-50 text-gray-800">${esc(o.status_order).toUpperCase()}</span></td>
                                <td class="px-3 py-2.5 text-center"><button onclick="FranchiseApp.printNota(${o.id})" class="px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-gray-700 text-[11px] font-bold cursor-pointer"><i class="fas fa-print mr-1"></i>Nota</button></td>
                            </tr>`).join('')}
                        </tbody></table></div>
                </div>` : '';

            return `${mitraOrderRows}
            <!-- Pembukuan Belanja (Harian, Bulanan, Tahunan) -->
            <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 sm:p-5 mb-5">
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 mb-4 border-b border-gray-100 dark:border-gray-800">
                    <div>
                        <h3 class="font-bold text-sm sm:text-base text-gray-900 dark:text-white">Pembukuan & Rekap Belanja Bahan Baku</h3>
                        <p class="text-[11px] text-gray-500">Pantau total belanja bahan baku per hari, per bulan, per tahun, dan detail setiap transaksi.</p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <button type="button" onclick="FranchiseApp.exportBelanjaBookkeepingExcel()" class="px-3.5 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 hover:bg-gray-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                            <i class="fas fa-file-excel"></i> Export Excel (.xlsx)
                        </button>
                        <button type="button" onclick="FranchiseApp.exportBelanjaBookkeepingPDF()" class="px-3.5 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                            <i class="fas fa-file-pdf"></i> Cetak / PDF
                        </button>
                    </div>
                </div>

                <div class="flex flex-wrap gap-1.5 mb-4">
                    ${modeBtn('harian', 'Harian (Per Tanggal)')}
                    ${modeBtn('bulanan', 'Bulanan (Per Bulan)')}
                    ${modeBtn('tahunan', 'Tahunan (Per Tahun)')}
                    ${modeBtn('detail', 'Detail Transaksi')}
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mb-4">
                    <div>
                        <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Filter Tahun</label>
                        <select onchange="FranchiseApp.setBelanjaBookFilter('year', this.value)" class="w-full rounded-xl px-3 py-2 text-xs ${CLS_WAJIB}">
                            <option value="all">Semua Tahun</option>
                            ${Array.from(yearsSet).sort().reverse().map(y => `<option value="${y}" ${belanjaBookFilter.year === y ? 'selected' : ''}>${y}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Filter Bulan</label>
                        <select onchange="FranchiseApp.setBelanjaBookFilter('month', this.value)" class="w-full rounded-xl px-3 py-2 text-xs ${CLS_WAJIB}">
                            <option value="all">Semua Bulan</option>
                            ${Array.from(monthsSet).sort().reverse().map(m => `<option value="${m}" ${belanjaBookFilter.month === m ? 'selected' : ''}>${formatBulanIndo(m)}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Tanggal Spesifik</label>
                        <input type="date" value="${esc(belanjaBookFilter.date)}" onchange="FranchiseApp.setBelanjaBookFilter('date', this.value)" class="w-full rounded-xl px-3 py-2 text-xs ${CLS_WAJIB}">
                    </div>
                    <div>
                        <label class="block text-[10px] font-semibold uppercase text-gray-400 mb-1">Cari Supplier / Bahan</label>
                        <input type="text" value="${esc(belanjaBookFilter.search)}" oninput="FranchiseApp.setBelanjaBookFilter('search', this.value)" placeholder="Ketik supplier atau bahan..." class="w-full rounded-xl px-3 py-2 text-xs ${CLS_WAJIB}">
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div class="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                        <div class="text-[10px] font-semibold uppercase text-gray-400">Total Transaksi Belanja</div>
                        <div class="text-xl font-bold text-gray-900 dark:text-white mt-1">${bk.totalTransaksi} Transaksi</div>
                    </div>
                    <div class="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                        <div class="text-[10px] font-semibold uppercase text-gray-400">Total Berat Bahan Dibeli</div>
                        <div class="text-xl font-bold text-gray-900 dark:text-white mt-1">${(bk.totalGram / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg</div>
                        <div class="text-[11px] text-gray-500">${bk.totalGram.toLocaleString('id-ID')} gram</div>
                    </div>
                    <div class="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                        <div class="text-[10px] font-semibold uppercase text-gray-400">Total Pengeluaran Belanja</div>
                        <div class="text-xl font-bold text-gray-900 dark:text-white mt-1">${rp(bk.totalNominal)}</div>
                    </div>
                </div>
            </div>

            ${bookTableHtml}`;
        }

        if (activeBelanjaTab === 'kedua' && isAdmin) {
            const rows = pendingOrders.length === 0
                ? `<tr><td colspan="6" class="py-10 text-center text-gray-400">Tidak ada permintaan order mitra yang menunggu.</td></tr>`
                : pendingOrders.map(o => `
                    <tr class="border-b border-gray-100 dark:border-gray-800">
                        <td class="px-3 py-3 font-mono font-bold text-xs">${esc(o.no_nota)}</td>
                        <td class="px-3 py-3 text-xs text-gray-500">${esc(o.tanggal)}</td>
                        <td class="px-3 py-3 font-bold text-xs">${esc(o.nama_mitra)}</td>
                        <td class="px-3 py-3 text-xs">${(o.items || []).map(x => `${esc(x.nama_bahan)} (${esc(x.kemasan_label)} ×${x.qty})`).join(', ')}</td>
                        <td class="px-3 py-3 text-right font-extrabold">${rp(o.total_mitra)}</td>
                        <td class="px-3 py-3 text-center whitespace-nowrap">
                            <button onclick="FranchiseApp.printNota(${o.id})" class="px-2.5 py-1 rounded-lg border border-gray-300 bg-white text-gray-800 text-[11px] font-bold mr-1 cursor-pointer"><i class="fas fa-print mr-1"></i>Cetak Nota</button>
                            <button onclick="FranchiseApp.markOrderLunas(${o.id})" class="px-2.5 py-1 rounded-lg bg-gray-900 text-white text-[11px] font-bold cursor-pointer">Proses & Lunasi</button>
                        </td>
                    </tr>`).join('');
            return `
            <div class="bg-white dark:bg-gray-900 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800">
                <div class="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                    <div>
                        <h3 class="font-bold text-sm text-gray-900 dark:text-white">Permintaan Order Masuk dari Mitra</h3>
                        <p class="text-[11px] text-gray-500">Order yang dikirim oleh mitra dari halaman Belanja Booth mereka.</p>
                    </div>
                </div>
                <div class="overflow-x-auto"><table class="w-full text-xs">
                    <thead><tr class="bg-gray-50 dark:bg-gray-800/50 text-gray-500 uppercase text-[11px]">
                        <th class="px-3 py-2.5 text-left">No. Nota</th><th class="px-3 py-2.5 text-left">Tanggal</th><th class="px-3 py-2.5 text-left">Mitra</th><th class="px-3 py-2.5 text-left">Item Diminta</th><th class="px-3 py-2.5 text-right">Total Tagihan</th><th class="px-3 py-2.5 text-center">Aksi</th>
                    </tr></thead>
                    <tbody>${rows}</tbody>
                </table></div>
            </div>`;
        }

        // Main shopping/order builder — TERPISAH JELAS menjadi 3 kartu terstruktur
        const isMitraOrderKePusat = !isAdmin && activeBelanjaTab === 'utama';
        const totalDraft = belanjaDraftItems.reduce((s, it) => s + ((Number(it.qty_beli) || 0) * (Number(it.harga_aktual) || 0)), 0);
        const totalBeratDraft = belanjaDraftItems.reduce((s, it) => s + getBelanjaItemTotalGram(it), 0);

        const draftRows = belanjaDraftItems.length === 0
            ? `<tr><td colspan="10" class="py-8 text-center text-gray-400 text-xs">Daftar belanja masih kosong. Tambahkan item pada Kartu 2 di atas atau tarik dari Prediksi Stok.</td></tr>`
            : belanjaDraftItems.map((it, idx) => {
                const bg = Math.max(1, Number(it.berat_gram) || 1000);
                const qty = Math.max(0, Number(it.qty_beli) || 0);
                const hrg = Math.max(0, Number(it.harga_aktual) || 0);
                const perGr = Math.round((hrg / bg) * 10) / 10;
                const totGr = bg * qty;
                return `
                <tr class="border-b border-gray-100 dark:border-gray-800">
                    <td class="px-3 py-2.5 font-semibold text-gray-900 dark:text-white">${esc(it.nama_bahan)}</td>
                    <td class="px-3 py-2.5 text-xs text-gray-700 dark:text-gray-300">
                        <input type="number" min="1" value="${bg}" onchange="FranchiseApp.updateBelanjaDraft(${idx}, 'berat_gram', this.value)" class="w-20 text-right rounded-lg px-2 py-1 text-xs font-semibold ${CLS_WAJIB}"> gr
                    </td>
                    <td class="px-3 py-2.5 text-xs text-gray-600 dark:text-gray-300">${esc(it.satuan || 'Paket')}</td>
                    <td class="px-3 py-2.5 text-center text-xs text-gray-500">${it.qty_saran || '-'}</td>
                    <td class="px-3 py-2.5 text-center">
                        <input type="number" min="1" value="${qty}" onchange="FranchiseApp.updateBelanjaDraft(${idx}, 'qty_beli', this.value)" class="w-16 text-center rounded-lg px-2 py-1 text-xs font-bold ${CLS_WAJIB}">
                    </td>
                    <td class="px-3 py-2.5 text-right text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap">${formatGramKg(totGr)}</td>
                    <td class="px-3 py-2.5 text-right">
                        <input type="number" min="0" value="${hrg}" ${isMitraOrderKePusat ? 'readonly' : ''} onchange="FranchiseApp.updateBelanjaDraft(${idx}, 'harga_aktual', this.value)" class="w-28 text-right rounded-lg px-2 py-1 text-xs font-bold ${isMitraOrderKePusat ? CLS_AUTO : CLS_EDITABLE}">
                    </td>
                    <td class="px-3 py-2.5 text-right text-xs text-gray-500 whitespace-nowrap">${rp(perGr)}/gr</td>
                    <td class="px-3 py-2.5 text-right font-bold text-gray-900 dark:text-white whitespace-nowrap">${rp(qty * hrg)}</td>
                    <td class="px-3 py-2.5 text-center">
                        <button type="button" onclick="FranchiseApp.removeBelanjaDraft(${idx})" class="text-gray-400 hover:text-gray-900 dark:hover:text-white cursor-pointer"><i class="fas fa-times"></i></button>
                    </td>
                </tr>`;
            }).join('');

        return `
        <!-- LANGKAH 1: INFORMASI TRANSAKSI BELANJA -->
        <div class="bg-white dark:bg-gray-900 rounded-2xl p-4 sm:p-5 border border-gray-200 dark:border-gray-800 mb-4">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-gray-100 dark:border-gray-800">
                <div>
                    <span class="text-[10px] font-bold uppercase tracking-wider text-gray-400">Bagian 1 · Informasi Transaksi</span>
                    <h3 class="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
                        ${isAdmin ? 'Form Belanja Gudang ke Supplier' : (isMitraOrderKePusat ? 'Form Kirim Permintaan Bahan ke Gudang Pusat' : 'Form Catat Belanja Mandiri / Luar')}
                    </h3>
                </div>
                <div class="flex flex-wrap gap-2">
                    ${isAdmin ? `
                    <button type="button" onclick="FranchiseApp.tarikDariOrderMitra()" class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-200 hover:bg-gray-50 text-xs font-semibold cursor-pointer">
                        <i class="fas fa-inbox mr-1"></i>Tarik dari Order Mitra (${pendingOrders.length})
                    </button>` : ''}
                    ${(isAdmin || isMitraOrderKePusat) ? `
                    <button type="button" onclick="FranchiseApp.tarikDariPrediksi()" class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-200 hover:bg-gray-50 text-xs font-semibold cursor-pointer">
                        <i class="fas fa-wand-magic-sparkles mr-1"></i>Tarik Otomatis dari Prediksi Stok
                    </button>` : ''}
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Tanggal Belanja *</label>
                    <input type="date" id="belanja-tanggal" value="${esc(belanjaFormMeta.tanggal || todayISO())}" onchange="FranchiseApp.syncBelanjaMetaField('tanggal', this.value)" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_WAJIB}">
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">${isAdmin ? 'Nama Supplier (Opsional)' : (isMitraOrderKePusat ? 'Tujuan Order' : 'Nama Toko / Tempat Beli')}</label>
                    <input type="text" id="belanja-supplier" value="${isMitraOrderKePusat ? 'Gudang Pusat HALTEA' : esc(belanjaFormMeta.supplier)}" ${isMitraOrderKePusat ? 'readonly' : ''} oninput="FranchiseApp.syncBelanjaMetaField('supplier', this.value)" placeholder="${isAdmin ? 'Contoh: Supplier Powder Jaya' : 'Contoh: Agen Es Batu'}" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${isMitraOrderKePusat ? CLS_AUTO : CLS_WAJIB}">
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Catatan (Opsional)</label>
                    <input type="text" id="belanja-catatan" value="${esc(belanjaFormMeta.catatan)}" oninput="FranchiseApp.syncBelanjaMetaField('catatan', this.value)" placeholder="Keterangan tambahan..." class="w-full rounded-xl px-3 py-2 text-xs ${CLS_EDITABLE}">
                </div>
            </div>
        </div>

        <!-- LANGKAH 2: INPUT ITEM BAHAN BAKU, GRAMASI & HARGA PAKET/SATUAN -->
        <div class="bg-white dark:bg-gray-900 rounded-2xl p-4 sm:p-5 border border-gray-200 dark:border-gray-800 mb-4">
            <div class="pb-3 mb-3 border-b border-gray-100 dark:border-gray-800">
                <span class="text-[10px] font-bold uppercase tracking-wider text-gray-400">Bagian 2 · Input Bahan Baku</span>
                <h4 class="font-bold text-sm text-gray-900 dark:text-white">Tambah Item Bahan, Gramasi & Harga Beli per Paket / Satuan</h4>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                <div class="lg:col-span-3">
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Pilih / Ketik Bahan</label>
                    ${isMitraOrderKePusat || (isAdmin && stateHarga.length > 0) ? `
                    <select id="belanja-add-bahan" onchange="FranchiseApp.onBelanjaInputPreview(true)" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_WAJIB}">
                        ${stateHarga.map(b => `<option value="${b.id}">${esc(b.nama_bahan)}</option>`).join('')}
                    </select>` : `
                    <input type="text" id="belanja-add-nama-bebas" placeholder="Contoh: Es Batu Kristal" class="w-full rounded-xl px-3 py-2 text-xs font-semibold ${CLS_WAJIB}">`}
                </div>
                <div class="lg:col-span-2">
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Berat / Gramasi</label>
                    <div class="flex gap-1.5">
                        <select id="belanja-add-kemasan" onchange="FranchiseApp.toggleCustomGram('belanja'); FranchiseApp.onBelanjaInputPreview(true)" class="w-full rounded-xl px-2.5 py-2 text-xs font-semibold ${CLS_EDITABLE}">
                            <option value="1000">1 kg (1000 gr)</option>
                            <option value="500">½ kg (500 gr)</option>
                            <option value="250">¼ kg (250 gr)</option>
                            <option value="custom">Custom (Gram)...</option>
                        </select>
                        <input type="number" id="belanja-add-custom-gram" value="650" min="1" oninput="FranchiseApp.onBelanjaInputPreview(true)" class="hidden w-24 rounded-xl px-2 py-2 text-xs font-bold ${CLS_WAJIB}">
                    </div>
                </div>
                <div class="lg:col-span-2">
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Satuan</label>
                    <select id="belanja-add-satuan" class="w-full rounded-xl px-2.5 py-2 text-xs font-semibold ${CLS_WAJIB}">
                        <option value="Paket">Paket</option>
                        <option value="Kg">Kg</option>
                        <option value="Pack">Pack</option>
                        <option value="Pcs">Pcs</option>
                        <option value="Dus">Dus</option>
                    </select>
                </div>
                <div class="lg:col-span-1">
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Qty</label>
                    <input type="number" id="belanja-add-qty" value="1" min="1" oninput="FranchiseApp.onBelanjaInputPreview(false)" class="w-full rounded-xl px-2.5 py-2 text-xs font-bold text-center ${CLS_WAJIB}">
                </div>
                <div class="lg:col-span-2">
                    <label class="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Harga / Paket (Rp)</label>
                    <input type="number" id="belanja-add-harga" value="0" min="0" ${isMitraOrderKePusat ? 'readonly' : ''} oninput="FranchiseApp.onBelanjaInputPreview(false)" class="w-full rounded-xl px-2.5 py-2 text-xs font-bold text-right ${isMitraOrderKePusat ? CLS_AUTO : CLS_WAJIB}">
                </div>
                <div class="lg:col-span-2 flex items-end">
                    <button type="button" onclick="FranchiseApp.addBelanjaDraftItem(${isAdmin}, ${isMitraOrderKePusat})" class="w-full whitespace-nowrap bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded-lg text-xs cursor-pointer">
                        + Tambah
                    </button>
                </div>
            </div>
            <div id="belanja-add-preview-info" class="mt-2.5 text-[11px] text-gray-500">Pilih bahan & gramasi untuk melihat harga per gram dan subtotal.</div>
        </div>

        <!-- LANGKAH 3: TABEL DAFTAR BELANJA & TOTAL -->
        <div class="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden">
            <div class="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <div>
                    <span class="text-[10px] font-bold uppercase tracking-wider text-gray-400">Bagian 3 · Daftar Item Belanja</span>
                    <h4 class="font-bold text-sm text-gray-900 dark:text-white">Tabel Rincian Bahan yang Akan Disimpan</h4>
                </div>
                <span class="text-xs text-gray-500">${belanjaDraftItems.length} item</span>
            </div>

            <div class="overflow-x-auto">
                <table class="w-full text-xs">
                    <thead>
                        <tr class="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800 text-gray-500 uppercase text-[11px]">
                            <th class="px-3 py-2.5 text-left font-semibold">Bahan Baku</th>
                            <th class="px-3 py-2.5 text-left font-semibold">Gramasi / Paket</th>
                            <th class="px-3 py-2.5 text-left font-semibold">Satuan</th>
                            <th class="px-3 py-2.5 text-center font-semibold">Saran</th>
                            <th class="px-3 py-2.5 text-center font-semibold">Qty</th>
                            <th class="px-3 py-2.5 text-right font-semibold">Total Berat</th>
                            <th class="px-3 py-2.5 text-right font-semibold">${isMitraOrderKePusat ? 'Harga Mitra' : 'Harga / Paket'}</th>
                            <th class="px-3 py-2.5 text-right font-semibold">Harga / Gram</th>
                            <th class="px-3 py-2.5 text-right font-semibold">Subtotal</th>
                            <th class="px-3 py-2.5 text-center w-10"></th>
                        </tr>
                    </thead>
                    <tbody>${draftRows}</tbody>
                </table>
            </div>

            <div class="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                <div class="flex flex-wrap items-center gap-4">
                    <div class="text-xs text-gray-500">Total Berat: <strong class="text-gray-900 dark:text-white">${formatGramKg(totalBeratDraft)}</strong></div>
                    <div class="text-xs text-gray-500">Total ${isMitraOrderKePusat ? 'Estimasi Order' : 'Belanja'}: <strong class="text-lg text-gray-900 dark:text-white ml-1">${rp(totalDraft)}</strong></div>
                </div>
                <button type="button" onclick="FranchiseApp.submitBelanja(${isAdmin}, ${isMitraOrderKePusat})" class="bg-gray-900 hover:bg-black text-white font-semibold px-5 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer">
                    <i class="fas ${isMitraOrderKePusat ? 'fa-paper-plane' : 'fa-check-circle'}"></i>
                    ${isMitraOrderKePusat ? 'Kirim Permintaan ke Gudang Pusat' : 'Simpan Belanja (Stok & Pembukuan Otomatis)'}
                </button>
            </div>
        </div>`;
    }

    function onBelanjaInputPreview(recalcDefaultPrice = false) {
        const isMitraOrderKePusat = getRole() !== 'admin' && activeBelanjaTab === 'utama';
        const kemVal = document.getElementById('belanja-add-kemasan')?.value || '1000';
        const customGram = Number(document.getElementById('belanja-add-custom-gram')?.value) || 650;
        const beratGram = kemVal === 'custom' ? Math.max(1, customGram) : Number(kemVal);
        const qty = Math.max(1, Number(document.getElementById('belanja-add-qty')?.value) || 1);
        const elHarga = document.getElementById('belanja-add-harga');
        const sel = document.getElementById('belanja-add-bahan');

        if (recalcDefaultPrice && sel && elHarga) {
            const bahan = stateHarga.find(b => String(b.id) === String(sel.value));
            if (bahan) {
                elHarga.value = isMitraOrderKePusat ? calcHargaKemasan(bahan, beratGram) : calcBeliKemasan(bahan, beratGram);
            }
        }
        const harga = Math.max(0, Number(elHarga?.value) || 0);
        const perGram = Math.round((harga / beratGram) * 10) / 10;
        const elInfo = document.getElementById('belanja-add-preview-info');
        if (elInfo) {
            elInfo.textContent = `Berat per paket: ${beratGram.toLocaleString('id-ID')} gr · Harga/gr: ${rp(perGram)}/gr · Total Berat: ${formatGramKg(beratGram * qty)} · Subtotal: ${rp(harga * qty)}`;
        }
    }

    function addBelanjaDraftItem(isAdmin, isMitraOrderKePusat) {
        syncBelanjaFormMeta();
        const kemVal = document.getElementById('belanja-add-kemasan')?.value || '1000';
        const customGram = Number(document.getElementById('belanja-add-custom-gram')?.value) || 650;
        const beratGram = kemVal === 'custom' ? Math.max(1, customGram) : Number(kemVal);
        const satuan = document.getElementById('belanja-add-satuan')?.value || 'Paket';
        const qty = Math.max(1, Number(document.getElementById('belanja-add-qty')?.value) || 1);
        const inputHarga = Number(document.getElementById('belanja-add-harga')?.value);

        const sel = document.getElementById('belanja-add-bahan');
        if (sel) {
            const bahan = stateHarga.find(b => String(b.id) === String(sel.value));
            if (!bahan) return showToast('Pilih bahan baku dulu.', 'warn');
            const defaultHarga = isMitraOrderKePusat ? calcHargaKemasan(bahan, beratGram) : calcBeliKemasan(bahan, beratGram);
            const harga = (!isMitraOrderKePusat && !isNaN(inputHarga) && inputHarga >= 0) ? inputHarga : defaultHarga;
            belanjaDraftItems.push({
                bahan_id: bahan.id,
                barang_id: bahan.barang_id || null,
                nama_bahan: bahan.nama_bahan,
                berat_gram: beratGram,
                satuan,
                kemasan_label: formatKemasanLabel(beratGram),
                qty_saran: 0,
                qty_beli: qty,
                harga_estimasi: defaultHarga,
                harga_aktual: harga
            });
        } else {
            const nama = (document.getElementById('belanja-add-nama-bebas')?.value || '').trim();
            if (!nama) return showToast('Ketik nama barang yang dibeli.', 'warn');
            const harga = !isNaN(inputHarga) && inputHarga >= 0 ? inputHarga : 0;
            belanjaDraftItems.push({
                bahan_id: null,
                nama_bahan: nama,
                berat_gram: beratGram,
                satuan,
                kemasan_label: formatKemasanLabel(beratGram),
                qty_saran: 0,
                qty_beli: qty,
                harga_estimasi: harga,
                harga_aktual: harga
            });
        }
        renderBelanjaPage();
        onBelanjaInputPreview(true);
    }

    function exportBelanjaBookkeepingExcel() {
        const filtered = getFilteredBelanjaList();
        const bk = computeBelanjaBookkeeping(filtered);

        if (typeof window.XLSX !== 'undefined') {
            const wb = window.XLSX.utils.book_new();
            const wsHarian = bk.dailyRows.map(r => ({
                'Tanggal': r.tanggal,
                'Jumlah Transaksi': r.count,
                'Supplier': r.suppliers.size ? Array.from(r.suppliers).join(', ') : 'Supplier Utama',
                'Total Berat (Gram)': r.gram,
                'Total Berat (Kg)': Math.round((r.gram / 1000) * 100) / 100,
                'Total Belanja (Rp)': r.total
            }));
            window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(wsHarian.length ? wsHarian : [{ Info: 'Tidak ada data' }]), 'Pembukuan Harian');

            const wsBulanan = bk.monthlyRows.map(m => ({
                'Bulan': formatBulanIndo(m.bulan),
                'Kode Bulan': m.bulan,
                'Jumlah Transaksi': m.count,
                'Total Berat (Gram)': m.gram,
                'Total Berat (Kg)': Math.round((m.gram / 1000) * 100) / 100,
                'Rata-rata / Transaksi (Rp)': m.count ? Math.round(m.total / m.count) : 0,
                'Total Belanja (Rp)': m.total
            }));
            window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(wsBulanan.length ? wsBulanan : [{ Info: 'Tidak ada data' }]), 'Pembukuan Bulanan');

            const wsTahunan = bk.yearlyRows.map(y => ({
                'Tahun': y.tahun,
                'Jumlah Transaksi': y.count,
                'Total Berat (Gram)': y.gram,
                'Total Berat (Kg)': Math.round((y.gram / 1000) * 100) / 100,
                'Rata-rata / Bulan Aktif (Rp)': y.months.size ? Math.round(y.total / y.months.size) : 0,
                'Total Belanja (Rp)': y.total
            }));
            window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(wsTahunan.length ? wsTahunan : [{ Info: 'Tidak ada data' }]), 'Pembukuan Tahunan');

            const wsDetail = [];
            filtered.forEach(b => {
                (b.items || []).forEach(it => {
                    const bg = Number(it.berat_gram) || 1000;
                    const qty = Number(it.qty_beli) || 0;
                    const hrg = Number(it.harga_aktual) || 0;
                    wsDetail.push({
                        'Tanggal': b.tanggal,
                        'Supplier': b.supplier_nama || 'Supplier Utama',
                        'Bahan Baku': it.nama_bahan,
                        'Gramasi / Paket (gr)': bg,
                        'Satuan': it.satuan || 'Paket',
                        'Qty': qty,
                        'Total Berat (gr)': bg * qty,
                        'Harga / Paket (Rp)': hrg,
                        'Harga / Gram (Rp)': Math.round((hrg / bg) * 100) / 100,
                        'Subtotal (Rp)': qty * hrg
                    });
                });
            });
            window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(wsDetail.length ? wsDetail : [{ Info: 'Tidak ada data' }]), 'Detail Item Belanja');
            window.XLSX.writeFile(wb, `Pembukuan_Belanja_HALTEA_${todayISO()}.xlsx`);
            showToast('Excel Pembukuan Belanja (.xlsx) berhasil diunduh!', 'success');
            return;
        }

        const lines = [['Tanggal', 'Transaksi', 'Berat (gr)', 'Total Belanja'].join(',')];
        bk.dailyRows.forEach(r => lines.push([r.tanggal, r.count, r.gram, r.total].join(',')));
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Pembukuan_Belanja_${todayISO()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }

    function exportBelanjaBookkeepingPDF() {
        const filtered = getFilteredBelanjaList();
        const bk = computeBelanjaBookkeeping(filtered);
        const w = window.open('', '_blank', 'width=960,height=780');
        if (!w) return window.print();
        const tblStyle = 'width:100%; border-collapse:collapse; font-size:11px; margin-bottom:18px;';
        const thStyle = 'border:1px solid #d1d5db; background:#f9fafb; padding:6px 8px; text-align:left;';
        const tdStyle = 'border:1px solid #e5e7eb; padding:6px 8px;';

        w.document.write(`
        <html><head><title>Pembukuan Belanja Bahan HALTEA - ${todayISO()}</title>
        <style>body{font-family:Arial,sans-serif;padding:24px;color:#111827;} h1{font-size:18px;margin:0 0 4px;} h3{font-size:13px;margin:18px 0 8px;}</style>
        </head><body>
            <div style="border-bottom:2px solid #111827; padding-bottom:10px; margin-bottom:16px; display:flex; justify-content:space-between;">
                <div><h1>PEMBUKUAN BELANJA BAHAN BAKU HALTEA</h1><div style="font-size:11px;color:#6b7280;">Total: ${bk.totalTransaksi} Transaksi | Berat: ${formatGramKg(bk.totalGram)} | Pengeluaran: ${rp(bk.totalNominal)}</div></div>
                <div style="font-size:11px;color:#6b7280;">Dicetak: ${todayISO()}</div>
            </div>
            <h3>1. Rekap Tahunan</h3>
            <table style="${tblStyle}"><thead><tr><th style="${thStyle}">Tahun</th><th style="${thStyle}">Transaksi</th><th style="${thStyle}">Total Berat</th><th style="${thStyle}">Total Belanja</th></tr></thead>
            <tbody>${bk.yearlyRows.map(y => `<tr><td style="${tdStyle}">${esc(y.tahun)}</td><td style="${tdStyle}">${y.count}</td><td style="${tdStyle}">${formatGramKg(y.gram)}</td><td style="${tdStyle}"><b>${rp(y.total)}</b></td></tr>`).join('')}</tbody></table>
            <h3>2. Rekap Bulanan</h3>
            <table style="${tblStyle}"><thead><tr><th style="${thStyle}">Bulan</th><th style="${thStyle}">Transaksi</th><th style="${thStyle}">Total Berat</th><th style="${thStyle}">Total Belanja</th></tr></thead>
            <tbody>${bk.monthlyRows.map(m => `<tr><td style="${tdStyle}">${formatBulanIndo(m.bulan)}</td><td style="${tdStyle}">${m.count}</td><td style="${tdStyle}">${formatGramKg(m.gram)}</td><td style="${tdStyle}"><b>${rp(m.total)}</b></td></tr>`).join('')}</tbody></table>
            <h3>3. Rekap Harian (Per Tanggal)</h3>
            <table style="${tblStyle}"><thead><tr><th style="${thStyle}">Tanggal</th><th style="${thStyle}">Transaksi</th><th style="${thStyle}">Total Berat</th><th style="${thStyle}">Total Belanja</th></tr></thead>
            <tbody>${bk.dailyRows.map(r => `<tr><td style="${tdStyle}">${formatTanggalIndo(r.tanggal)}</td><td style="${tdStyle}">${r.count}</td><td style="${tdStyle}">${formatGramKg(r.gram)}</td><td style="${tdStyle}"><b>${rp(r.total)}</b></td></tr>`).join('')}</tbody></table>
            <script>window.onload=function(){window.print();}</script>
        </body></html>`);
        w.document.close();
    }

    function tarikDariOrderMitra() {
        syncBelanjaFormMeta();
        const pending = stateOrders.filter(o => o.status_order === 'menunggu');
        if (pending.length === 0) return showToast('Belum ada order mitra yang menunggu.', 'warn');
        const map = {};
        pending.forEach(o => {
            (o.items || []).forEach(it => {
                const key = `${it.nama_bahan}__${it.berat_gram}`;
                if (!map[key]) {
                    const ref = stateHarga.find(b => String(b.id) === String(it.bahan_id) || b.nama_bahan.toLowerCase() === String(it.nama_bahan).toLowerCase());
                    const hargaBeli = ref ? calcBeliKemasan(ref, it.berat_gram) : 0;
                    map[key] = {
                        bahan_id: ref?.id || it.bahan_id,
                        barang_id: ref?.barang_id || it.barang_id || null,
                        nama_bahan: it.nama_bahan,
                        berat_gram: it.berat_gram || 1000,
                        satuan: 'Paket',
                        kemasan_label: it.kemasan_label || formatKemasanLabel(it.berat_gram),
                        qty_saran: 0,
                        qty_beli: 0,
                        harga_estimasi: hargaBeli,
                        harga_aktual: hargaBeli
                    };
                }
                map[key].qty_saran += Number(it.qty) || 1;
                map[key].qty_beli += Number(it.qty) || 1;
            });
        });
        belanjaDraftItems = Object.values(map);
        showToast(`Berhasil menarik ${belanjaDraftItems.length} item dari ${pending.length} order mitra!`, 'success');
        renderBelanjaPage();
        onBelanjaInputPreview(true);
    }

    async function tarikDariPrediksi() {
        syncBelanjaFormMeta();
        const isAdmin = getRole() === 'admin';
        const isMitraOrderKePusat = !isAdmin && activeBelanjaTab === 'utama';
        try {
            const mitraQs = isAdmin && window.selectedPrediksiMitraId ? `?mitra_id=${encodeURIComponent(window.selectedPrediksiMitraId)}` : '';
            const res = await apiFetch(`/api/prediksi/rekomendasi${mitraQs}`);
            const rekom = res && res.ok ? await res.json() : [];
            const list = Array.isArray(rekom) ? rekom : (rekom.data || rekom.rekomendasi || []);
            const needed = list.filter(r => (Number(r.rekomendasi_beli || r.jumlah_beli || r.kebutuhan || 0)) > 0);

            if (needed.length === 0) {
                // Fallback: populate from master harga so user still gets a quick template
                if (stateHarga.length === 0) return showToast('Belum ada data prediksi. Jalankan prediksi stok terlebih dahulu.', 'warn');
                belanjaDraftItems = stateHarga.slice(0, 5).map(b => {
                    const harga = isMitraOrderKePusat ? calcHargaKemasan(b, 1000) : calcBeliKemasan(b, 1000);
                    return {
                        bahan_id: b.id,
                        barang_id: b.barang_id || null,
                        nama_bahan: b.nama_bahan,
                        berat_gram: 1000,
                        satuan: 'Paket',
                        kemasan_label: '1 kg (1000 gr)',
                        qty_saran: 1,
                        qty_beli: 1,
                        harga_estimasi: harga,
                        harga_aktual: harga
                    };
                });
                showToast('Saran belanja disiapkan dari daftar bahan utama (silakan sesuaikan qty).', 'info');
            } else {
                belanjaDraftItems = needed.map(r => {
                    const nama = r.nama_barang || r.nama_bahan || 'Bahan Baku';
                    const gramNeed = Number(r.rekomendasi_beli || r.jumlah_beli || r.kebutuhan || 1000);
                    const qtyKg = Math.max(1, Math.ceil(gramNeed / 1000));
                    const ref = stateHarga.find(b => b.nama_bahan.toLowerCase().includes(nama.toLowerCase()) || nama.toLowerCase().includes(b.nama_bahan.toLowerCase()));
                    const harga = ref ? (isMitraOrderKePusat ? calcHargaKemasan(ref, 1000) : calcBeliKemasan(ref, 1000)) : 0;
                    return {
                        barang_id: r.id_barang || r.id || null,
                        bahan_id: ref?.id || null,
                        nama_bahan: nama,
                        berat_gram: 1000,
                        satuan: 'Paket',
                        kemasan_label: '1 kg (1000 gr)',
                        qty_saran: qtyKg,
                        qty_beli: qtyKg,
                        harga_estimasi: harga,
                        harga_aktual: harga
                    };
                });
                showToast(`Berhasil menarik ${belanjaDraftItems.length} bahan dari hasil Prediksi Stok!`, 'success');
            }
            renderBelanjaPage();
            onBelanjaInputPreview(true);
        } catch (e) {
            showToast('Gagal mengambil data prediksi: ' + e.message, 'error');
        }
    }

    async function submitBelanja(isAdmin, isMitraOrderKePusat) {
        if (belanjaDraftItems.length === 0) return showToast('Daftar belanja masih kosong.', 'warn');
        syncBelanjaFormMeta();
        const tanggal = document.getElementById('belanja-tanggal')?.value || todayISO();
        const supplier = document.getElementById('belanja-supplier')?.value || '';
        const catatan = document.getElementById('belanja-catatan')?.value || '';

        if (isMitraOrderKePusat) {
            // Send as Franchise Order to Admin Pusat
            const user = getUser();
            const res = await apiFetch('/api/franchise/orders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tanggal,
                    mitra_id: user.id,
                    nama_mitra: user.nama_booth || user.nama || 'Mitra',
                    catatan,
                    items: belanjaDraftItems.map(it => ({
                        bahan_id: it.bahan_id,
                        nama_bahan: it.nama_bahan,
                        kemasan_label: it.kemasan_label,
                        berat_gram: it.berat_gram,
                        qty: it.qty_beli,
                        harga_satuan_mitra: it.harga_aktual
                    }))
                })
            });
            if (res && res.ok) {
                belanjaDraftItems = [];
                belanjaFormMeta = { tanggal: todayISO(), supplier: '', catatan: '' };
                showToast('Permintaan order berhasil dikirim ke Gudang Pusat!', 'success');
                await fetchOrders();
                activeBelanjaTab = 'riwayat';
                renderBelanjaPage();
            }
            return;
        }

        // Save actual purchase -> auto-updates stock & financial expense
        const res = await apiFetch('/api/belanja', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tanggal,
                sumber: belanjaDraftItems.some(i => i.qty_saran > 0) ? 'prediksi' : 'manual',
                supplier_nama: supplier,
                catatan,
                items: belanjaDraftItems
            })
        });
        if (res && res.ok) {
            belanjaDraftItems = [];
            belanjaFormMeta = { tanggal: todayISO(), supplier: '', catatan: '' };
            showToast('Belanja disimpan! Stok otomatis bertambah & masuk Pembukuan Belanja.', 'success');
            await fetchBelanja();
            activeBelanjaTab = 'riwayat';
            renderBelanjaPage();
        }
    }

    async function deleteBelanja(id) {
        if (!confirm('Hapus riwayat belanja ini?')) return;
        const res = await apiFetch(`/api/belanja/${id}`, { method: 'DELETE' });
        if (res && res.ok) {
            showToast('Riwayat belanja dihapus.', 'success');
            await fetchBelanja();
            renderBelanjaPage();
        }
    }

    // ============================================================
    // 3. LAPORAN KEUANGAN TERPADU (1 MENU, MULTI-TAB, TERPISAH)
    // ============================================================
    let cachedTrx = [];
    async function loadKeuanganPage() {
        const container = document.getElementById('page-laporan-keuangan');
        if (!container) return;

        const tasks = [
            apiFetch('/api/transaksi'),
            fetchOrders(),
            fetchBelanja(),
            fetchKeuManual()
        ];
        if (getRole() === 'admin') tasks.push(fetchMitraUsers());
        const [trxRes] = await Promise.all(tasks);
        cachedTrx = trxRes && trxRes.ok ? await trxRes.json() : [];
        if (!Array.isArray(cachedTrx)) cachedTrx = cachedTrx.data || [];

        // If Mitra, ensure active tab is valid (no franchise/monitoring tabs)
        if (getRole() !== 'admin' && (activeKeuTab === 'franchise' || activeKeuTab === 'pantau_booth')) {
            activeKeuTab = 'ringkasan';
        }
        renderKeuanganPage();
    }

    function filterByPeriod(dateStr) {
        if (!dateStr || activeKeuPeriod === 'all') return true;
        const d = String(dateStr).slice(0, 10);
        const now = new Date();
        if (activeKeuPeriod === 'this_month') {
            return d.slice(0, 7) === now.toISOString().slice(0, 7);
        }
        if (activeKeuPeriod === 'last_7_days') {
            const past = new Date(now);
            past.setDate(past.getDate() - 7);
            return d >= past.toISOString().slice(0, 10);
        }
        return true;
    }

    function buildCashflowRows(isAdmin) {
        const rows = [];
        if (isAdmin) {
            // Uang Masuk Gudang = Nota Mitra yang LUNAS
            stateOrders.filter(o => o.status_bayar === 'lunas' && filterByPeriod(o.tanggal)).forEach(o => {
                rows.push({
                    tanggal: o.tanggal,
                    keterangan: `Pembayaran Nota Mitra ${o.no_nota} (${o.nama_mitra})`,
                    sumber: 'Otomatis - Nota Mitra',
                    masuk: Number(o.total_mitra) || 0,
                    keluar: 0,
                    manualId: null
                });
            });
            // Uang Keluar Gudang = Belanja ke Supplier
            stateBelanja.filter(b => filterByPeriod(b.tanggal)).forEach(b => {
                rows.push({
                    tanggal: b.tanggal,
                    keterangan: `Belanja Supplier ${b.supplier_nama || ''} (${(b.items || []).length} item)`,
                    sumber: 'Otomatis - Belanja Gudang',
                    masuk: 0,
                    keluar: Number(b.total_belanja) || 0,
                    manualId: null
                });
            });
        } else {
            // Uang Masuk Booth = Penjualan Kasir
            const byDate = {};
            cachedTrx.filter(t => filterByPeriod(t.tanggal)).forEach(t => {
                const dt = String(t.tanggal || '').slice(0, 10);
                byDate[dt] = (byDate[dt] || 0) + (Number(t.total_bayar) || 0);
            });
            Object.entries(byDate).forEach(([dt, total]) => {
                rows.push({
                    tanggal: dt,
                    keterangan: 'Total Penjualan Kasir Harian Booth',
                    sumber: 'Otomatis - Kasir POS',
                    masuk: total,
                    keluar: 0,
                    manualId: null
                });
            });
            // Uang Keluar Booth = Order ke Pusat + Belanja Mandiri
            stateOrders.filter(o => filterByPeriod(o.tanggal)).forEach(o => {
                rows.push({
                    tanggal: o.tanggal,
                    keterangan: `Order Bahan ke Gudang Pusat (${o.no_nota})`,
                    sumber: 'Otomatis - Order Pusat',
                    masuk: 0,
                    keluar: Number(o.total_mitra) || 0,
                    manualId: null
                });
            });
            stateBelanja.filter(b => filterByPeriod(b.tanggal)).forEach(b => {
                rows.push({
                    tanggal: b.tanggal,
                    keterangan: `Belanja Mandiri ${b.supplier_nama || ''}`,
                    sumber: 'Otomatis - Belanja Booth',
                    masuk: 0,
                    keluar: Number(b.total_belanja) || 0,
                    manualId: null
                });
            });
        }

        // Manual Operational entries (Gudang or Booth)
        stateKeuManual.filter(k => filterByPeriod(k.tanggal)).forEach(k => {
            rows.push({
                tanggal: k.tanggal,
                keterangan: `[${k.kategori}] ${k.keterangan}`,
                sumber: 'Manual - Operasional',
                masuk: k.tipe === 'masuk' ? Number(k.nominal) || 0 : 0,
                keluar: k.tipe === 'keluar' ? Number(k.nominal) || 0 : 0,
                manualId: k.id
            });
        });

        rows.sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)));
        return rows;
    }

    function renderKeuanganPage() {
        const container = document.getElementById('page-laporan-keuangan');
        if (!container) return;
        const isAdmin = getRole() === 'admin';
        const cfRows = buildCashflowRows(isAdmin);
        const totalMasuk = cfRows.reduce((s, r) => s + r.masuk, 0);
        const totalKeluar = cfRows.reduce((s, r) => s + r.keluar, 0);
        const labaBersih = totalMasuk - totalKeluar;

        container.innerHTML = `
        <div class="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200/70 dark:border-gray-800 pb-4">
            <div>
                <h1 class="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <i class="fas fa-file-invoice-dollar text-red-600"></i>
                    <span>${isAdmin ? 'Laporan Keuangan Gudang & Franchise' : 'Laporan Keuangan Booth'}</span>
                </h1>
                <p class="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                    ${isAdmin
                        ? 'Keuangan Gudang Pusat terpisah rapi dari kas booth. Semua nota mitra & belanja supplier otomatis masuk.'
                        : 'Pantau uang masuk dari kasir, belanja bahan, dan biaya operasional booth Anda secara otomatis.'}
                </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <select onchange="FranchiseApp.setKeuPeriod(this.value)" class="text-xs font-bold px-3 py-2 rounded-xl ${CLS_EDITABLE}">
                    <option value="this_month" ${activeKeuPeriod === 'this_month' ? 'selected' : ''}>Bulan Ini</option>
                    <option value="last_7_days" ${activeKeuPeriod === 'last_7_days' ? 'selected' : ''}>7 Hari Terakhir</option>
                    <option value="all" ${activeKeuPeriod === 'all' ? 'selected' : ''}>Semua Waktu</option>
                </select>
                <button onclick="FranchiseApp.exportKeuanganCSV()" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                    <i class="fas fa-file-excel"></i> Export Excel
                </button>
            </div>
        </div>

        ${renderColorLegend()}

        <!-- Tabs -->
        <div class="flex flex-wrap gap-2 mb-5">
            <button onclick="FranchiseApp.switchKeuTab('ringkasan')" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${activeKeuTab === 'ringkasan' ? 'bg-red-600 text-white shadow-md' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700'}">
                <i class="fas fa-chart-pie mr-1.5"></i>Ringkasan Untung / Rugi
            </button>
            <button onclick="FranchiseApp.switchKeuTab('aruskas')" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${activeKeuTab === 'aruskas' ? 'bg-red-600 text-white shadow-md' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700'}">
                <i class="fas fa-money-bill-transfer mr-1.5"></i>Arus Kas (${isAdmin ? 'Gudang' : 'Booth'})
            </button>
            ${isAdmin ? `
            <button onclick="FranchiseApp.switchKeuTab('franchise')" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${activeKeuTab === 'franchise' ? 'bg-red-600 text-white shadow-md' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700'}">
                <i class="fas fa-store mr-1.5"></i>Profit Franchise & Tagihan Mitra
            </button>
            <button onclick="FranchiseApp.switchKeuTab('pantau_booth')" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${activeKeuTab === 'pantau_booth' ? 'bg-red-600 text-white shadow-md' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700'}">
                <i class="fas fa-eye mr-1.5"></i>Pantauan Omzet Booth
            </button>` : ''}
        </div>

        <!-- 3 Kartu Besar Utama (Hijau Otomatis) -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
            <div class="rounded-2xl p-5 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800">
                <span class="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Total Uang Masuk (Otomatis)</span>
                <h3 class="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">${rp(totalMasuk)}</h3>
                <p class="text-[11px] text-emerald-700/70 dark:text-emerald-300/70 mt-1">${isAdmin ? 'Dari pembayaran nota mitra lunas' : 'Dari penjualan kasir booth'}</p>
            </div>
            <div class="rounded-2xl p-5 bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-800">
                <span class="text-[11px] font-bold uppercase text-red-700 dark:text-red-300">Total Uang Keluar (Otomatis + Biaya)</span>
                <h3 class="text-2xl sm:text-3xl font-extrabold text-red-600 dark:text-red-400 mt-1">${rp(totalKeluar)}</h3>
                <p class="text-[11px] text-red-700/70 dark:text-red-300/70 mt-1">${isAdmin ? 'Belanja supplier + biaya gudang' : 'Order pusat + belanja + biaya booth'}</p>
            </div>
            <div class="rounded-2xl p-5 bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
                <span class="text-[11px] font-bold uppercase text-blue-700 dark:text-blue-300">Untung Bersih / Laba (Otomatis)</span>
                <h3 class="text-2xl sm:text-3xl font-extrabold ${labaBersih >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-red-600'} mt-1">${rp(labaBersih)}</h3>
                <p class="text-[11px] text-blue-700/70 dark:text-blue-300/70 mt-1">Uang Masuk − Uang Keluar</p>
            </div>
        </div>

        <div id="keuangan-tab-content">
            ${renderKeuTabBody(isAdmin, cfRows)}
        </div>`;
    }

    function renderKeuTabBody(isAdmin, cfRows) {
        if (activeKeuTab === 'ringkasan') {
            return `
            <div class="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-200 dark:border-gray-800">
                <h3 class="font-bold text-sm text-gray-900 dark:text-white mb-1 flex items-center gap-2">
                    <i class="fas fa-plus-circle text-gray-700 dark:text-gray-300"></i>
                    Catat Biaya Operasional / Pemasukan Lain (${isAdmin ? 'Gudang Pusat' : 'Booth'})
                </h3>
                <p class="text-[11px] text-gray-500 mb-3">Penjualan & Belanja Bahan sudah masuk otomatis. Gunakan form ini untuk biaya lain seperti ${isAdmin ? 'plastik packing, ongkir, gaji admin gudang' : 'sewa tempat, listrik, es batu, gaji kasir'}.</p>
                <form onsubmit="FranchiseApp.submitKeuManual(event)" class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div class="sm:col-span-2">
                        <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Tanggal *</label>
                        <input type="date" id="km-tanggal" value="${todayISO()}" required class="w-full rounded-xl px-2.5 py-2 text-xs font-semibold ${CLS_WAJIB}">
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Jenis *</label>
                        <select id="km-tipe" class="w-full rounded-xl px-2.5 py-2 text-xs font-bold ${CLS_WAJIB}">
                            <option value="keluar">Uang Keluar (Biaya)</option>
                            <option value="masuk">Uang Masuk (Lainnya)</option>
                        </select>
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Kategori *</label>
                        <select id="km-kategori" class="w-full rounded-xl px-2.5 py-2 text-xs font-semibold ${CLS_WAJIB}">
                            ${isAdmin
                                ? '<option>Plastik & Packing</option><option>Ongkir & Ekspedisi</option><option>Gaji Admin Gudang</option><option>Listrik & Sewa Gudang</option><option>Lainnya</option>'
                                : '<option>Sewa Booth</option><option>Listrik & Air</option><option>Es Batu & Galon</option><option>Gaji Kasir</option><option>Lainnya</option>'}
                        </select>
                    </div>
                    <div class="sm:col-span-3">
                        <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Keterangan *</label>
                        <input type="text" id="km-ket" required placeholder="Contoh: Bayar listrik bulan ini" class="w-full rounded-xl px-3 py-2 text-xs ${CLS_WAJIB}">
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1">Nominal (Rp) *</label>
                        <input type="number" id="km-nominal" required min="1" placeholder="150000" class="w-full rounded-xl px-3 py-2 text-xs font-bold ${CLS_WAJIB}">
                    </div>
                    <div class="sm:col-span-1">
                        <button type="submit" class="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-3 rounded-xl text-xs cursor-pointer">Simpan</button>
                    </div>
                </form>
            </div>`;
        }

        if (activeKeuTab === 'aruskas') {
            let saldo = 0;
            const asc = [...cfRows].reverse().map(r => {
                saldo += (r.masuk - r.keluar);
                return { ...r, saldo };
            }).reverse();

            return `
            <div class="glass-table rounded-3xl overflow-hidden border border-gray-200/80 dark:border-gray-800">
                <div class="p-4 border-b border-gray-100 dark:border-gray-800"><h3 class="font-bold text-sm text-gray-900 dark:text-white">Mutasi Arus Kas (${isAdmin ? 'Gudang Pusat' : 'Booth'})</h3></div>
                <div class="overflow-x-auto"><table class="w-full text-xs">
                    <thead><tr class="bg-gray-50 dark:bg-gray-800/50 text-gray-500 uppercase text-[11px]">
                        <th class="px-3 py-2.5 text-left">Tanggal</th>
                        <th class="px-3 py-2.5 text-left">Keterangan</th>
                        <th class="px-3 py-2.5 text-left">Sumber</th>
                        <th class="px-3 py-2.5 text-right">Masuk (+)</th>
                        <th class="px-3 py-2.5 text-right">Keluar (-)</th>
                        <th class="px-3 py-2.5 text-right">Saldo</th>
                        <th class="px-3 py-2.5 text-center w-12">Aksi</th>
                    </tr></thead>
                    <tbody>${asc.length === 0 ? '<tr><td colspan="7" class="py-8 text-center text-gray-400">Belum ada transaksi di periode ini.</td></tr>' : asc.map(r => `
                        <tr class="border-b border-gray-100 dark:border-gray-800">
                            <td class="px-3 py-2.5 text-gray-500 font-mono">${esc(r.tanggal)}</td>
                            <td class="px-3 py-2.5 font-semibold text-gray-900 dark:text-white">${esc(r.keterangan)}</td>
                            <td class="px-3 py-2.5"><span class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${r.manualId ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'}">${esc(r.sumber)}</span></td>
                            <td class="px-3 py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400">${r.masuk ? rp(r.masuk) : '-'}</td>
                            <td class="px-3 py-2.5 text-right font-bold text-red-600 dark:text-red-400">${r.keluar ? rp(r.keluar) : '-'}</td>
                            <td class="px-3 py-2.5 text-right font-extrabold text-gray-900 dark:text-white">${rp(r.saldo)}</td>
                            <td class="px-3 py-2.5 text-center">${r.manualId ? `<button onclick="FranchiseApp.deleteKeuManual(${r.manualId})" class="text-red-500 hover:text-red-700 cursor-pointer"><i class="fas fa-trash"></i></button>` : '<span class="text-gray-300">-</span>'}</td>
                        </tr>`).join('')}
                    </tbody>
                </table></div>
            </div>`;
        }

        if (activeKeuTab === 'franchise' && isAdmin) {
            const periodOrders = stateOrders.filter(o => filterByPeriod(o.tanggal));
            const totalOmzetMitra = periodOrders.reduce((s, o) => s + (Number(o.total_mitra) || 0), 0);
            const totalModalSup = periodOrders.reduce((s, o) => s + (Number(o.total_modal_supplier) || 0), 0);
            const totalProfit = periodOrders.reduce((s, o) => s + (Number(o.total_profit_stokis) || 0), 0);
            const totalPiutang = periodOrders.filter(o => o.status_bayar !== 'lunas').reduce((s, o) => s + (Number(o.total_mitra) || 0), 0);

            return `
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                <div class="glass-stat rounded-2xl p-4" style="--accent:#10b981"><p class="text-[10px] font-bold text-gray-400 uppercase">Total Penjualan ke Mitra</p><h4 class="text-lg font-extrabold text-gray-900 dark:text-white mt-1">${rp(totalOmzetMitra)}</h4></div>
                <div class="glass-stat rounded-2xl p-4" style="--accent:#ef4444"><p class="text-[10px] font-bold text-gray-400 uppercase">Modal Beli Supplier</p><h4 class="text-lg font-extrabold text-red-600 mt-1">${rp(totalModalSup)}</h4></div>
                <div class="glass-stat rounded-2xl p-4" style="--accent:#3b82f6"><p class="text-[10px] font-bold text-gray-400 uppercase">Total Profit Margin Stokis</p><h4 class="text-lg font-extrabold text-emerald-600 mt-1">${rp(totalProfit)}</h4></div>
                <div class="glass-stat rounded-2xl p-4" style="--accent:#f59e0b"><p class="text-[10px] font-bold text-gray-400 uppercase">Tagihan Belum Lunas</p><h4 class="text-lg font-extrabold text-amber-600 mt-1">${rp(totalPiutang)}</h4></div>
            </div>
            <div class="glass-table rounded-3xl overflow-hidden border border-gray-200/80 dark:border-gray-800">
                <div class="p-4 border-b border-gray-100 dark:border-gray-800"><h3 class="font-bold text-sm text-gray-900 dark:text-white">Daftar Tagihan & Profit per Nota Mitra</h3></div>
                <div class="overflow-x-auto"><table class="w-full text-xs">
                    <thead><tr class="bg-gray-50 dark:bg-gray-800/50 text-gray-500 uppercase text-[11px]">
                        <th class="px-3 py-2 text-left">No. Nota</th><th class="px-3 py-2 text-left">Tanggal</th><th class="px-3 py-2 text-left">Mitra</th><th class="px-3 py-2 text-right">Tagihan Mitra</th><th class="px-3 py-2 text-right">Profit Stokis</th><th class="px-3 py-2 text-center">Status</th><th class="px-3 py-2 text-center">Aksi</th>
                    </tr></thead>
                    <tbody>${periodOrders.length === 0 ? '<tr><td colspan="7" class="py-8 text-center text-gray-400">Belum ada nota mitra di periode ini.</td></tr>' : periodOrders.map(o => `
                        <tr class="border-b border-gray-100 dark:border-gray-800">
                            <td class="px-3 py-2.5 font-mono font-bold">${esc(o.no_nota)}</td>
                            <td class="px-3 py-2.5 text-gray-500">${esc(o.tanggal)}</td>
                            <td class="px-3 py-2.5 font-bold">${esc(o.nama_mitra)}</td>
                            <td class="px-3 py-2.5 text-right font-bold">${rp(o.total_mitra)}</td>
                            <td class="px-3 py-2.5 text-right font-extrabold text-emerald-600">${rp(o.total_profit_stokis || 0)}</td>
                            <td class="px-3 py-2.5 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${o.status_bayar === 'lunas' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}">${o.status_bayar === 'lunas' ? 'LUNAS' : 'BELUM LUNAS'}</span></td>
                            <td class="px-3 py-2.5 text-center">
                                ${o.status_bayar !== 'lunas' ? `<button onclick="FranchiseApp.markOrderLunas(${o.id})" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">Tandai Lunas</button>` : '<span class="text-emerald-600 font-bold text-[11px]">✓ Selesai</span>'}
                            </td>
                        </tr>`).join('')}
                    </tbody>
                </table></div>
            </div>`;
        }

        // Tab 4: Pantauan Omzet Semua Booth (Monitoring only, separate from Gudang cashflow)
        const periodTrx = cachedTrx.filter(t => filterByPeriod(t.tanggal));
        const totalOmzetBooth = periodTrx.reduce((s, t) => s + (Number(t.total_bayar) || 0), 0);
        const totalCupBooth = periodTrx.reduce((s, t) => s + (Number(t.jumlah) || 0), 0);

        const boothMap = {};
        stateMitraUsers.forEach(m => {
            const label = m.nama_booth || m.nama || `Mitra #${m.id}`;
            boothMap[String(m.id)] = { label, owner: m.nama || '-', trxCount: 0, cup: 0, omzet: 0 };
        });
        periodTrx.forEach(t => {
            const key = t.mitra_id ? String(t.mitra_id) : (t.nama_booth ? `name:${t.nama_booth}` : 'unassigned');
            if (!boothMap[key]) {
                boothMap[key] = {
                    label: t.nama_booth || (t.mitra_id ? `Booth #${t.mitra_id}` : 'Booth Pusat / Umum'),
                    owner: '-',
                    trxCount: 0,
                    cup: 0,
                    omzet: 0
                };
            }
            boothMap[key].trxCount += 1;
            boothMap[key].cup += Number(t.jumlah) || 0;
            boothMap[key].omzet += Number(t.total_bayar) || 0;
        });
        const boothRows = Object.values(boothMap).sort((a, b) => b.omzet - a.omzet);

        return `
        <div class="space-y-4">
            <div class="glass-stat rounded-3xl p-5 border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                <div class="flex items-center justify-between mb-3">
                    <div>
                        <h3 class="font-bold text-sm text-gray-900 dark:text-white">Pantauan Performa Booth Mitra (Hanya Monitoring)</h3>
                        <p class="text-[11px] text-gray-500">Data ini adalah omzet penjualan minuman per booth mitra dan <b>tidak dicampur</b> ke kas Gudang Pusat.</p>
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                    <div class="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800">
                        <span class="text-[11px] font-bold uppercase text-gray-400">Total Booth Aktif</span>
                        <div class="text-2xl font-extrabold text-gray-900 dark:text-white mt-1">${boothRows.length} Booth</div>
                    </div>
                    <div class="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800">
                        <span class="text-[11px] font-bold uppercase text-gray-400">Total Omzet Semua Booth</span>
                        <div class="text-2xl font-extrabold text-gray-900 dark:text-white mt-1">${rp(totalOmzetBooth)}</div>
                    </div>
                    <div class="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800">
                        <span class="text-[11px] font-bold uppercase text-gray-400">Total Cup Terjual</span>
                        <div class="text-2xl font-extrabold text-red-600 mt-1">${totalCupBooth.toLocaleString('id-ID')} Cup</div>
                    </div>
                </div>
                <div class="overflow-x-auto rounded-2xl border border-gray-200 dark:border-gray-800">
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr class="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-[11px] uppercase text-gray-500">
                                <th class="py-2.5 px-3 font-bold">Booth / Mitra</th>
                                <th class="py-2.5 px-3 font-bold text-right">Transaksi</th>
                                <th class="py-2.5 px-3 font-bold text-right">Cup Terjual</th>
                                <th class="py-2.5 px-3 font-bold text-right">Omzet Penjualan</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
                            ${boothRows.length === 0 ? `
                            <tr><td colspan="4" class="py-6 text-center text-gray-400">Belum ada data transaksi booth pada periode ini.</td></tr>` :
                            boothRows.map(b => `
                            <tr class="hover:bg-gray-50/70 dark:hover:bg-gray-800/30">
                                <td class="py-2.5 px-3">
                                    <div class="font-bold text-gray-900 dark:text-white">${esc(b.label)}</div>
                                    ${b.owner && b.owner !== '-' ? `<div class="text-[11px] text-gray-400">Pemilik: ${esc(b.owner)}</div>` : ''}
                                </td>
                                <td class="py-2.5 px-3 text-right font-semibold text-gray-700 dark:text-gray-300">${b.trxCount.toLocaleString('id-ID')}</td>
                                <td class="py-2.5 px-3 text-right font-semibold text-gray-700 dark:text-gray-300">${b.cup.toLocaleString('id-ID')} Cup</td>
                                <td class="py-2.5 px-3 text-right font-bold text-gray-900 dark:text-white">${rp(b.omzet)}</td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>`;
    }

    async function submitKeuManual(e) {
        e.preventDefault();
        const payload = {
            tanggal: document.getElementById('km-tanggal').value,
            tipe: document.getElementById('km-tipe').value,
            kategori: document.getElementById('km-kategori').value,
            keterangan: document.getElementById('km-ket').value.trim(),
            nominal: Number(document.getElementById('km-nominal').value) || 0
        };
        const res = await apiFetch('/api/keuangan/manual', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (res && res.ok) {
            showToast('Catatan keuangan berhasil disimpan!', 'success');
            await fetchKeuManual();
            renderKeuanganPage();
        }
    }

    async function deleteKeuManual(id) {
        if (!confirm('Hapus catatan keuangan manual ini?')) return;
        const res = await apiFetch(`/api/keuangan/manual/${id}`, { method: 'DELETE' });
        if (res && res.ok) {
            showToast('Catatan dihapus.', 'success');
            await fetchKeuManual();
            renderKeuanganPage();
        }
    }

    function exportKeuanganCSV() {
        const isAdmin = getRole() === 'admin';
        const rows = buildCashflowRows(isAdmin);
        const lines = [['Tanggal', 'Keterangan', 'Sumber', 'Masuk', 'Keluar'].join(',')];
        rows.forEach(r => {
            lines.push([r.tanggal, `"${String(r.keterangan).replace(/"/g, '""')}"`, `"${r.sumber}"`, r.masuk, r.keluar].join(','));
        });
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Laporan_Keuangan_${isAdmin ? 'Gudang' : 'Booth'}_${todayISO()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }

    // ============================================================
    // 4. FILTER MULTI-MITRA DI HALAMAN PREDIKSI + 1-KLIK BELANJA
    // ============================================================
    async function enhancePrediksiHeader() {
        const page = document.getElementById('page-prediksi');
        if (!page) return;
        let bar = document.getElementById('prediksi-franchise-bar');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'prediksi-franchise-bar';
            bar.className = 'mb-4 p-3.5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3';
            page.insertBefore(bar, page.firstChild);
        }
        const isAdmin = getRole() === 'admin';
        if (isAdmin) await fetchMitraUsers();
        const activeMitra = window.selectedPrediksiMitraId ? `mitra_${window.selectedPrediksiMitraId}` : 'all';

        bar.innerHTML = `
            <div class="flex flex-wrap items-center gap-2.5 text-xs">
                <span class="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                    <i class="fas fa-store text-gray-500"></i>
                    ${isAdmin ? 'Sumber Prediksi:' : `Prediksi Khusus Booth: ${esc(getUser().nama_booth || getUser().nama)}`}
                </span>
                ${isAdmin ? `
                <select id="prediksi-scope-filter" onchange="FranchiseApp.onChangePrediksiScope(this.value)" class="rounded-xl px-3 py-1.5 text-xs font-bold ${CLS_EDITABLE}">
                    <option value="all" ${activeMitra === 'all' ? 'selected' : ''}>Semua Booth Mitra (Gabungan Gudang)</option>
                    ${stateMitraUsers.map(m => `<option value="mitra_${m.id}" ${activeMitra === 'mitra_' + m.id ? 'selected' : ''}>Booth: ${esc(m.nama_booth || m.nama)}</option>`).join('')}
                </select>` : ''}
            </div>
            <button onclick="FranchiseApp.goBelanjaFromPrediksi()" class="bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer">
                <i class="fas fa-cart-plus"></i>
                ${isAdmin ? 'Bawa ke Belanja Supplier' : 'Bawa ke Order Bahan Pusat'}
            </button>`;
    }

    async function onChangePrediksiScope(val) {
        window.selectedPrediksiMitraId = val && val.startsWith('mitra_') ? val.replace('mitra_', '') : '';
        if (typeof window.loadPrediksi === 'function') {
            await window.loadPrediksi();
        }
        const label = val && val.startsWith('mitra_') ? 'booth terpilih' : 'semua booth (gabungan gudang)';
        showToast(`Menampilkan prediksi untuk ${label}`, 'info');
    }

    async function goBelanjaFromPrediksi() {
        activeBelanjaTab = 'utama';
        await window.showPage('belanja_bahan');
        await tarikDariPrediksi();
    }

    // Export public API
    window.FranchiseApp = {
        loadHargaFranchisePage,
        loadBelanjaPage,
        loadKeuanganPage,
        enhancePrediksiHeader,
        goBelanjaFromPrediksi,
        switchHargaTab(tab) {
            activeHargaTab = tab;
            renderHargaFranchisePage();
            if (tab === 'daftar') updateSimulasiGram();
        },
        openHargaModal,
        previewHargaModal,
        saveHargaForm,
        deleteHarga,
        updateSimulasiGram,
        setSimGram(g) {
            const inp = document.getElementById('sim-gram-input');
            if (inp) { inp.value = g; updateSimulasiGram('gram'); }
        },
        setModalSimGram(g) {
            const inp = document.getElementById('fh-sim-gram');
            if (inp) { inp.value = g; previewHargaModal('sim_gram'); }
        },
        onSelectMitraNota() {
            const sel = document.getElementById('nota-mitra-select');
            const inp = document.getElementById('nota-mitra-nama');
            if (sel && inp && sel.selectedIndex > 0) {
                inp.value = sel.options[sel.selectedIndex].getAttribute('data-nama') || '';
            }
        },
        toggleCustomGram,
        addNotaDraftItem,
        updateNotaDraftQty(idx, val) {
            if (notaDraftItems[idx]) notaDraftItems[idx].qty = Math.max(1, Number(val) || 1);
            renderHargaFranchisePage();
        },
        updateNotaDraftPrice(idx, val) {
            if (notaDraftItems[idx]) notaDraftItems[idx].harga_satuan_mitra = Math.max(0, Number(val) || 0);
            renderHargaFranchisePage();
        },
        removeNotaDraft(idx) {
            notaDraftItems.splice(idx, 1);
            renderHargaFranchisePage();
        },
        submitNotaMitra,
        printNota,
        doPrintNotaWindow,
        markOrderLunas,
        onSelectMitraOrderForm() {
            const sel = document.getElementById('ord-mitra-select');
            const inp = document.getElementById('ord-mitra-nama');
            orderForm.mitra_id = sel ? sel.value : '';
            if (sel && inp && sel.selectedIndex > 0) {
                const nm = sel.options[sel.selectedIndex].getAttribute('data-nama') || '';
                inp.value = nm;
                orderForm.nama_mitra = nm;
            }
        },
        syncOrderFormField(field, val, recalcLive = false) {
            orderForm[field] = val;
            if (recalcLive) {
                const sub = orderForm.items.reduce((s, it) => s + ((Number(it.harga_satuan_mitra) || 0) * (Number(it.qty) || 1)), 0);
                const tot = Math.max(0, sub + (orderForm.tampil_biaya_tambahan ? (Number(orderForm.ongkir) || 0) - (Number(orderForm.diskon) || 0) : 0));
                const el = document.getElementById('ord-live-total');
                if (el) el.textContent = rp(tot);
            }
        },
        toggleOrderExtraFields(checked) {
            syncOrderFormInputs();
            orderForm.tampil_biaya_tambahan = Boolean(checked);
            renderHargaFranchisePage();
        },
        addOrderFormItem,
        updateOrderFormItem(idx, field, val) {
            syncOrderFormInputs();
            if (orderForm.items[idx]) {
                orderForm.items[idx][field] = field === 'qty' ? Math.max(1, Number(val) || 1) : Math.max(0, Number(val) || 0);
            }
            renderHargaFranchisePage();
        },
        removeOrderFormItem(idx) {
            syncOrderFormInputs();
            orderForm.items.splice(idx, 1);
            renderHargaFranchisePage();
        },
        submitOrderForm,
        editOrderInForm,
        cancelEditOrder() {
            resetOrderForm();
            renderHargaFranchisePage();
        },
        changeOrderStatus,
        toggleOrderBayar,
        deleteOrderItem,
        setOrderFilter(field, val) {
            orderFilter[field] = val;
            renderHargaFranchisePage();
        },
        setLaporanFilter(field, val) {
            laporanFilter[field] = val;
            renderHargaFranchisePage();
        },
        exportOrderReportExcel,
        exportOrderReportPDF,
        switchBelanjaTab(tab) {
            activeBelanjaTab = tab;
            renderBelanjaPage();
            if (tab !== 'riwayat') onBelanjaInputPreview(true);
        },
        syncBelanjaMetaField(field, val) {
            belanjaFormMeta[field] = val;
        },
        onBelanjaInputPreview,
        setBelanjaBookMode(m) {
            belanjaBookMode = m;
            renderBelanjaPage();
        },
        setBelanjaBookFilter(field, val) {
            belanjaBookFilter[field] = val;
            renderBelanjaPage();
        },
        exportBelanjaBookkeepingExcel,
        exportBelanjaBookkeepingPDF,
        addBelanjaDraftItem,
        updateBelanjaDraft(idx, field, val) {
            syncBelanjaFormMeta();
            if (belanjaDraftItems[idx]) {
                belanjaDraftItems[idx][field] = field === 'berat_gram' || field === 'qty_beli'
                    ? Math.max(1, Number(val) || 1)
                    : Math.max(0, Number(val) || 0);
            }
            renderBelanjaPage();
            onBelanjaInputPreview(true);
        },
        removeBelanjaDraft(idx) {
            syncBelanjaFormMeta();
            belanjaDraftItems.splice(idx, 1);
            renderBelanjaPage();
            onBelanjaInputPreview(true);
        },
        tarikDariOrderMitra,
        tarikDariPrediksi,
        submitBelanja,
        deleteBelanja,
        switchKeuTab(tab) {
            activeKeuTab = tab;
            renderKeuanganPage();
        },
        setKeuPeriod(p) {
            activeKeuPeriod = p;
            renderKeuanganPage();
        },
        submitKeuManual,
        deleteKeuManual,
        exportKeuanganCSV,
        onChangePrediksiScope
    };
})();
