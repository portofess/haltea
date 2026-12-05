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
router.get('/stats', statsController.index);

// --- Barang Routes ---
router.get('/barang', barangController.index);
router.post('/barang', requireAdminOrMitra, barangController.create);
router.put('/barang/:id', requireAdminOrMitra, barangController.update);
router.delete('/barang/:id', requireAdminOrMitra, barangController.remove);
router.put('/barang/:id/tambah-stok', requireAdminOrMitra, barangController.tambahStok);

// --- Menu Routes ---
router.get('/menu', menuController.index);
router.post('/menu', requireAdminOrMitra, menuController.create);
router.put('/menu/:id', requireAdminOrMitra, menuController.update);
router.delete('/menu/:id', requireAdminOrMitra, menuController.remove);

// --- Takaran (SOP) Routes ---
router.get('/takaran', takaranController.index);
router.get('/takaran/menu/:id_menu', takaranController.getByMenu);
router.post('/takaran', requireAdminOrMitra, takaranController.create);
router.delete('/takaran/:id', requireAdminOrMitra, takaranController.remove);

// Backward compatibility alias for SOP
router.get('/sop', takaranController.index);
router.get('/sop/menu/:id_menu', takaranController.getByMenu);
router.post('/sop', requireAdminOrMitra, takaranController.create);
router.delete('/sop/:id', requireAdminOrMitra, takaranController.remove);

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

// --- Transaksi Routes ---
router.get('/transaksi', transaksiController.index);
router.post('/transaksi', transaksiController.create);
router.put('/transaksi/:id', transaksiController.update);
router.delete('/transaksi/:id', transaksiController.remove);
router.post('/transaksi/import', upload.single('file'), transaksiController.importTransactions);
router.post('/transaksi/reset', transaksiController.reset);
router.post('/transaksi/restore', transaksiController.restore);
router.get('/transaksi/batches', transaksiController.getBatches);
router.post('/transaksi/restore-batch/:id', transaksiController.restoreBatch);

// --- Absensi & Jam Kerja Routes ---
router.get('/absensi', absensiController.getAbsensi);
router.post('/absensi', absensiController.createAbsensi);
router.put('/absensi/:id', absensiController.updateAbsensi);
router.delete('/absensi/:id', absensiController.deleteAbsensi);
router.get('/jamkerja', absensiController.getJamKerja);
router.post('/jamkerja', absensiController.saveJamKerja);
router.put('/jamkerja', absensiController.saveJamKerja);

// --- Predict Routes ---
router.get('/predict', predictController.index);
router.post('/predict', predictController.index);
router.get('/predict/alpha', predictController.getAlpha);
router.get('/predict/auto', predictController.auto);
router.post('/predict/auto', predictController.auto);
router.get('/prediksi/hasil', predictController.hasil);
router.get('/prediksi/rekomendasi', predictController.rekomendasi);
router.get('/prediksi/sample', predictController.sampleTransaksi);
router.get('/prediksi/rekap-pekan', predictController.rekapPerPekan);
router.get('/predict/barang-menus/:id', predictController.getMenusForBarang);
router.get('/predict/specific', predictController.calculateSpecific);
router.post('/predict/specific', predictController.calculateSpecific);
router.get('/chart-menu/:id', predictController.chartMenu);

export default router;
