import express from 'express';
import multer from 'multer';
import { requireAuth, requireAdmin, requireAdminOrMitra } from '../utils/jwtHelper.js';

import * as authController from '../controllers/authController.js';
import * as statsController from '../controllers/statsController.js';
import * as barangController from '../controllers/barangController.js';
import * as menuController from '../controllers/menuController.js';
import * as takaranController from '../controllers/takaranController.js';
import * as transaksiController from '../controllers/transaksiController.js';
import * as predictController from '../controllers/predictController.js';
import * as absensiController from '../controllers/absensiController.js';
import * as franchiseController from '../controllers/franchiseController.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// --- Auth & User Management Routes ---
router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.get('/auth/status', authController.status);
router.get('/user/profile', requireAuth, authController.profile);
router.post('/user/profile', requireAuth, authController.updateProfile);
router.get('/users', requireAdminOrMitra, authController.listUsers);
router.post('/users', requireAdminOrMitra, authController.createUser);
router.put('/users/:id', requireAdminOrMitra, authController.updateUser);
router.delete('/users/:id', requireAdminOrMitra, authController.deleteUser);

// --- Stats Routes ---
router.get('/stats', requireAuth, statsController.index);

// --- Barang Routes (Master & Gudang = Admin; Stok Booth = Mitra) ---
router.get('/barang', requireAuth, barangController.index);
router.post('/barang', requireAdmin, barangController.create);
router.put('/barang/:id', requireAdmin, barangController.update);
router.delete('/barang/:id', requireAdmin, barangController.remove);
router.put('/barang/:id/tambah-stok', requireAdminOrMitra, barangController.tambahStok);

// --- Menu Routes (Read = All Auth; Write = Admin Only) ---
router.get('/menu', requireAuth, menuController.index);
router.post('/menu', requireAdmin, menuController.create);
router.put('/menu/:id', requireAdmin, menuController.update);
router.delete('/menu/:id', requireAdmin, menuController.remove);

// --- Takaran (SOP) Routes (Read = All Auth; Write = Admin Only) ---
router.get('/takaran', requireAuth, takaranController.index);
router.get('/takaran/menu/:id_menu', requireAuth, takaranController.getByMenu);
router.post('/takaran', requireAdmin, takaranController.create);
router.delete('/takaran/:id', requireAdmin, takaranController.remove);

// Backward compatibility alias for SOP
router.get('/sop', requireAuth, takaranController.index);
router.get('/sop/menu/:id_menu', requireAuth, takaranController.getByMenu);
router.post('/sop', requireAdmin, takaranController.create);
router.delete('/sop/:id', requireAdmin, takaranController.remove);

// --- Franchise Pricing & Margin Routes (Write = Admin Only; Read = safe filtered for Mitra) ---
router.get('/franchise/harga', requireAdminOrMitra, franchiseController.listHargaFranchise);
router.post('/franchise/harga', requireAdmin, franchiseController.createHargaFranchise);
router.put('/franchise/harga/:id', requireAdmin, franchiseController.updateHargaFranchise);
router.delete('/franchise/harga/:id', requireAdmin, franchiseController.deleteHargaFranchise);

// --- Franchise Orders & Nota Mitra ---
router.get('/franchise/orders', requireAdminOrMitra, franchiseController.listOrders);
router.post('/franchise/orders', requireAdminOrMitra, franchiseController.createOrder);
router.put('/franchise/orders/:id', requireAdminOrMitra, franchiseController.updateOrder);
router.put('/franchise/orders/:id/status', requireAdminOrMitra, franchiseController.updateOrderStatus);
router.delete('/franchise/orders/:id', requireAdminOrMitra, franchiseController.deleteOrder);

// --- Belanja Bahan Baku ---
router.get('/belanja', requireAdminOrMitra, franchiseController.listBelanja);
router.post('/belanja', requireAdminOrMitra, franchiseController.createBelanja);
router.delete('/belanja/:id', requireAdminOrMitra, franchiseController.deleteBelanja);

// --- Keuangan Manual (Operasional) ---
router.get('/keuangan/manual', requireAdminOrMitra, franchiseController.listKeuanganManual);
router.post('/keuangan/manual', requireAdminOrMitra, franchiseController.createKeuanganManual);
router.delete('/keuangan/manual/:id', requireAdminOrMitra, franchiseController.deleteKeuanganManual);

// --- Transaksi Routes (Isolated per Booth / Mitra) ---
router.get('/transaksi', requireAuth, transaksiController.index);
router.post('/transaksi', requireAuth, transaksiController.create);
router.put('/transaksi/:id', requireAdminOrMitra, transaksiController.update);
router.delete('/transaksi/:id', requireAdminOrMitra, transaksiController.remove);
router.post('/transaksi/import', requireAdminOrMitra, upload.single('file'), transaksiController.importTransactions);
router.post('/transaksi/reset', requireAdmin, transaksiController.reset);
router.post('/transaksi/restore', requireAdmin, transaksiController.restore);
router.get('/transaksi/batches', requireAdmin, transaksiController.getBatches);
router.post('/transaksi/restore-batch/:id', requireAdmin, transaksiController.restoreBatch);

// --- Absensi & Jam Kerja Routes (Isolated per Booth / Mitra) ---
router.get('/absensi', requireAuth, absensiController.getAbsensi);
router.post('/absensi', requireAuth, absensiController.createAbsensi);
router.put('/absensi/:id', requireAdminOrMitra, absensiController.updateAbsensi);
router.delete('/absensi/:id', requireAdminOrMitra, absensiController.deleteAbsensi);
router.get('/jamkerja', requireAuth, absensiController.getJamKerja);
router.post('/jamkerja', requireAdmin, absensiController.saveJamKerja);
router.put('/jamkerja', requireAdmin, absensiController.saveJamKerja);

// --- Predict Routes (Scoped per Booth when Mitra/Kasir or ?mitra_id=...) ---
router.get('/predict', requireAuth, predictController.index);
router.post('/predict', requireAuth, predictController.index);
router.get('/predict/alpha', requireAuth, predictController.getAlpha);
router.get('/predict/auto', requireAuth, predictController.auto);
router.post('/predict/auto', requireAuth, predictController.auto);
router.get('/prediksi/hasil', requireAuth, predictController.hasil);
router.get('/prediksi/rekomendasi', requireAuth, predictController.rekomendasi);
router.get('/prediksi/sample', requireAuth, predictController.sampleTransaksi);
router.get('/prediksi/rekap-pekan', requireAuth, predictController.rekapPerPekan);
router.get('/predict/barang-menus/:id', requireAuth, predictController.getMenusForBarang);
router.get('/predict/specific', requireAuth, predictController.calculateSpecific);
router.post('/predict/specific', requireAuth, predictController.calculateSpecific);
router.get('/chart-menu/:id', requireAuth, predictController.chartMenu);

export default router;
