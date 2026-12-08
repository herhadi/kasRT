import express from 'express';
import { auth } from '../middleware/auth.js';
import { allowRoles } from '../middleware/role.js';
import {
  dashboardAdminInternet,
  dashboardAdminJimpitan,
  dashboardAdminKoperasi,
  dashboardAdminLingkungan,
  dashboardAdminSosial,
  dashboardAdminBendahara,
  dashboardAdminPembangunan,
  rekapKeuanganBulanan,
  dashboardWarga,
  dashboardWargaInternet,
  dashboardWargaFinance,
  myContributionDetail,
  laporanBulanan
} from '../controllers/reportController.js';
import { asyncHandler } from '../middleware/auth.js';
import { adminDashboardCache, dashboardCache } from '../middleware/dashboardCache.js';

const router = express.Router();

router.get(
  '/dashboard',
  auth,
  dashboardCache((req) => `dashboard:warga:base:${String(req.user.user_id)}:${req.query.month || 'current'}`, 300),
  asyncHandler(dashboardWarga)
);
router.get(
  '/dashboard-internet',
  auth,
  dashboardCache((req) => `dashboard:warga:internet:${String(req.user.user_id)}:${req.query.month || 'current'}`, 300),
  asyncHandler(dashboardWargaInternet)
);
router.get(
  '/dashboard-finance',
  auth,
  dashboardCache((req) => `dashboard:warga:finance:${String(req.user.user_id)}`, 300),
  asyncHandler(dashboardWargaFinance)
);

router.get(
  '/laporan-bulanan',
  auth,
  asyncHandler(laporanBulanan)
);

router.get(
  '/my-contribution-detail',
  auth,
  asyncHandler(myContributionDetail)
);

router.get(
  '/dashboard-admin-jimpitan',
  auth,
  allowRoles('Admin Jimpitan', 'Ketua'),
  adminDashboardCache('jimpitan'),
  asyncHandler(dashboardAdminJimpitan)
);

router.get(
  '/dashboard-admin-pembangunan',
  auth,
  allowRoles('Admin Pembangunan', 'Ketua'),
  adminDashboardCache('pembangunan'),
  asyncHandler(dashboardAdminPembangunan)
);

router.get(
  '/dashboard-admin-internet',
  auth,
  allowRoles('Admin Internet', 'Ketua'),
  adminDashboardCache('internet'),
  asyncHandler(dashboardAdminInternet)
);

router.get(
  '/dashboard-admin-koperasi',
  auth,
  allowRoles('Admin Koperasi', 'Ketua'),
  adminDashboardCache('koperasi'),
  asyncHandler(dashboardAdminKoperasi)
);

router.get(
  '/dashboard-admin-bendahara',
  auth,
  allowRoles('Bendahara', 'Ketua'),
  adminDashboardCache('bendahara'),
  asyncHandler(dashboardAdminBendahara)
);

router.get(
  '/dashboard-admin-lingkungan',
  auth,
  allowRoles('Admin Lingkungan', 'Ketua'),
  adminDashboardCache('lingkungan'),
  asyncHandler(dashboardAdminLingkungan)
);

router.get(
  '/dashboard-admin-sosial',
  auth,
  allowRoles('Admin Sosial', 'Ketua'),
  adminDashboardCache('sosial', (req) => req.query.month || 'current'),
  asyncHandler(dashboardAdminSosial)
);

router.get(
  '/rekap-keuangan',
  auth,
  allowRoles('Ketua', 'Sekretaris'),
  asyncHandler(rekapKeuanganBulanan)
);

export default router;
