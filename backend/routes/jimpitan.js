import express from 'express';
import { auth, asyncHandler, validateRequiredFields } from '../middleware/auth.js';
import { allowRoles } from '../middleware/role.js';
import { getJimpitanMonthlyCloseSettings, getJimpitanMonthlyCloseStatus, saveJimpitanMonthlyCloseSettings, sendJimpitanMonthlyCloseManually } from '../controllers/jimpitanMonthlyCloseController.js';
import {
  approveJimpitan,
  ajukanSetorKeBendahara,
  addJimpitanExternalParticipant,
  approveSetorJimpitanKeBendahara,
  editNominalJimpitan,
  getJimpitanSchedule,
  getJimpitanExternalParticipants,
  getJimpitanMembers,
  getJimpitanMode,
  getJimpitanV2AdminEntries,
  getJimpitanCashLedger,
  inputJimpitanExpense,
  getDailyRecapJimpitan,
  getMyJimpitanRouteOrder,
  getSetorHistoryJimpitanAdmin,
  getJimpitanTopupHistory,
  healthCheck,
  inputJimpitan,
  inputJimpitanV2Detail,
  inputJimpitanOldCashHandover,
  inputJimpitanV2Income,
  inputJimpitanV2MonthlyIncome,
  listJimpitan,
  resetBulananJimpitan,
  saveMyJimpitanRouteOrder,
  sendJimpitanShiftReminder,
  sendPendingJimpitanGroupNotification,
  sendManualJimpitanGroupNotification,
  updateJimpitanMode,
  updateJimpitanExternalParticipantStatus,
  updateJimpitanMemberStatus,
  setPetugasShift,
  setorJimpitan,
  setorJimpitanShiftTotal,
  topUpJimpitan
} from '../controllers/jimpitanController.js';

const router = express.Router();

router.get('/', asyncHandler(healthCheck));

router.get('/monthly-close-settings', auth, allowRoles('Admin Jimpitan', 'root'), asyncHandler(getJimpitanMonthlyCloseSettings));
router.put('/monthly-close-settings', auth, allowRoles('Admin Jimpitan', 'root'), asyncHandler(saveJimpitanMonthlyCloseSettings));
router.get('/monthly-close/status', auth, allowRoles('Admin Jimpitan', 'root'), asyncHandler(getJimpitanMonthlyCloseStatus));
router.post('/monthly-close/send-manual', auth, allowRoles('root'), asyncHandler(sendJimpitanMonthlyCloseManually));

router.post('/group-notification/send-pending', auth, allowRoles('Admin Jimpitan', 'root'), asyncHandler(sendPendingJimpitanGroupNotification));
router.post('/group-notification/send-manual', auth, allowRoles('Admin Jimpitan', 'root'), validateRequiredFields(['operational_date']), asyncHandler(sendManualJimpitanGroupNotification));

router.get('/cash-ledger', auth, allowRoles('Admin Jimpitan', 'Bendahara', 'Ketua', 'Sekretaris', 'root'), asyncHandler(getJimpitanCashLedger));
router.post('/cash-expense', auth, allowRoles('Admin Jimpitan', 'root'), validateRequiredFields(['expense_date', 'amount', 'description']), asyncHandler(inputJimpitanExpense));


router.post(
  '/input',
  auth,
  validateRequiredFields(['nominal']),
  asyncHandler(inputJimpitan)
);

router.post(
  '/input-v2-detail',
  auth,
  validateRequiredFields(['nominal']),
  asyncHandler(inputJimpitanV2Detail)
);

router.post(
  '/setor',
  auth,
  asyncHandler(setorJimpitan)
);

router.post(
  '/setor-shift-total',
  auth,
  validateRequiredFields(['amount']),
  asyncHandler(setorJimpitanShiftTotal)
);

router.post(
  '/approve',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  validateRequiredFields(['batch_id']),
  asyncHandler(approveJimpitan)
);

router.post(
  '/topup',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  validateRequiredFields(['warga_id', 'nominal', 'month_key']),
  asyncHandler(topUpJimpitan)
);

router.get(
  '/topups',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  asyncHandler(getJimpitanTopupHistory)
);

router.post(
  '/v2-income',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  validateRequiredFields(['operational_date', 'amount']),
  asyncHandler(inputJimpitanV2Income)
);

router.post(
  '/v2-monthly-income',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  validateRequiredFields(['month_key', 'amount']),
  asyncHandler(inputJimpitanV2MonthlyIncome)
);

router.post(
  '/old-cash-handover',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  validateRequiredFields(['handover_date', 'amount']),
  asyncHandler(inputJimpitanOldCashHandover)
);

router.get(
  '/v2-entries',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  asyncHandler(getJimpitanV2AdminEntries)
);

router.post(
  '/edit-nominal',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  validateRequiredFields(['warga_id', 'nominal']),
  asyncHandler(editNominalJimpitan)
);

router.post(
  '/reset-bulanan',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  asyncHandler(resetBulananJimpitan)
);

router.post(
  '/ajukan-setor-bendahara',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  asyncHandler(ajukanSetorKeBendahara)
);

router.post(
  '/approve-setor-bendahara',
  auth,
  allowRoles('Bendahara', 'root'),
  asyncHandler(approveSetorJimpitanKeBendahara)
);

router.get(
  '/setor-history',
  auth,
  allowRoles('Admin Jimpitan', 'Ketua'),
  asyncHandler(getSetorHistoryJimpitanAdmin)
);

router.get('/list', auth, asyncHandler(listJimpitan));
router.get('/mode', auth, asyncHandler(getJimpitanMode));
router.post('/mode', auth, allowRoles('root'), validateRequiredFields(['effective_date', 'mode']), asyncHandler(updateJimpitanMode));
router.get('/daily-recap', auth, asyncHandler(getDailyRecapJimpitan));
router.get('/route-order', auth, asyncHandler(getMyJimpitanRouteOrder));
router.post('/route-order', auth, asyncHandler(saveMyJimpitanRouteOrder));

router.get(
  '/schedule',
  auth,
  asyncHandler(getJimpitanSchedule)
);

router.get(
  '/external-participants',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  asyncHandler(getJimpitanExternalParticipants)
);

router.get(
  '/members',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  asyncHandler(getJimpitanMembers)
);

router.post(
  '/members/status',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  validateRequiredFields(['warga_id', 'status']),
  asyncHandler(updateJimpitanMemberStatus)
);

router.post(
  '/external-participants',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  asyncHandler(addJimpitanExternalParticipant)
);

router.post(
  '/external-participants/:id/status',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  asyncHandler(updateJimpitanExternalParticipantStatus)
);

router.post(
  '/send-shift-reminder',
  asyncHandler(sendJimpitanShiftReminder)
);

router.post(
  '/send-shift-reminder/manual',
  auth,
  allowRoles('root'),
  asyncHandler(sendJimpitanShiftReminder)
);

router.post(
  '/set-petugas-shift',
  auth,
  allowRoles('Admin Jimpitan', 'root'),
  validateRequiredFields(['user_id']),
  asyncHandler(setPetugasShift)
);

export default router;
