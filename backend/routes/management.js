import express from 'express';
import { auth, asyncHandler } from '../middleware/auth.js';
import { allowRoles } from '../middleware/role.js';
import { addWargaUser, editWargaUser, getUserManagementData, resetPinRequest, updateUserAdminRoles } from '../controllers/userAdminController.js';
import { getMeetingAttendance, getMeetingNote, saveMeetingAttendance, saveMeetingNote, setMeetingAttendanceMember } from '../controllers/meetingController.js';
import { deleteTelegramWebhook, getTelegramWebhookInfo, setTelegramWebhook } from '../controllers/telegramController.js';
import { cronHealthStatus } from '../controllers/cronHealthController.js';
import { confirmAssetRentalPaymentHandler, getAssetManagementData, recordAssetRental, saveAsset, updateAssetStatus } from '../controllers/assetController.js';
import { getRecentLoginAudits, getWaGatewayGroups, getWaGatewayQr, getWaGatewayStatus, getWaJimpitanReminderConfig, resetWaGatewaySession, saveWaJimpitanReminderConfig } from '../controllers/managementController.js';
import { checkNeon, connectNeon, disconnectNeon, getNeonStatus } from '../controllers/neonController.js';

const router = express.Router();

router.use(auth);

router.get('/users', allowRoles('Ketua', 'Plt Ketua', 'Sekretaris', 'root'), asyncHandler(getUserManagementData));
router.get('/meeting-note', allowRoles('Ketua', 'Sekretaris'), asyncHandler(getMeetingNote));
router.get('/meeting-attendance', allowRoles('Ketua', 'Sekretaris'), asyncHandler(getMeetingAttendance));
router.post('/users', allowRoles('Ketua', 'Plt Ketua', 'Sekretaris', 'root'), asyncHandler(addWargaUser));
router.post('/users/:id/edit', allowRoles('Ketua', 'Plt Ketua', 'Sekretaris', 'root'), asyncHandler(editWargaUser));
router.post('/users/:id/admin-roles', allowRoles('Ketua', 'Plt Ketua', 'Sekretaris', 'root'), asyncHandler(updateUserAdminRoles));
router.post('/pin-reset-requests/:id/reset', allowRoles('Ketua', 'Plt Ketua', 'Sekretaris', 'root'), asyncHandler(resetPinRequest));
router.post('/meeting-note', allowRoles('Sekretaris'), asyncHandler(saveMeetingNote));
router.post('/meeting-attendance', allowRoles('Sekretaris'), asyncHandler(saveMeetingAttendance));
router.post('/meeting-attendance/member-status', allowRoles('Sekretaris'), asyncHandler(setMeetingAttendanceMember));
router.get('/telegram/webhook-info', allowRoles('root'), asyncHandler(getTelegramWebhookInfo));
router.post('/telegram/set-webhook', allowRoles('root'), asyncHandler(setTelegramWebhook));
router.post('/telegram/delete-webhook', allowRoles('root'), asyncHandler(deleteTelegramWebhook));
router.get('/cron/status', allowRoles('root'), asyncHandler(cronHealthStatus));
router.get('/login-audits', allowRoles('root'), asyncHandler(getRecentLoginAudits));
router.get('/wa-jimpitan-reminder', allowRoles('root'), asyncHandler(getWaJimpitanReminderConfig));
router.put('/wa-jimpitan-reminder', allowRoles('root'), asyncHandler(saveWaJimpitanReminderConfig));
router.get('/wa-gateway/status', allowRoles('root'), asyncHandler(getWaGatewayStatus));
router.get('/wa-gateway/qr', allowRoles('root'), asyncHandler(getWaGatewayQr));
router.get('/wa-gateway/groups', allowRoles('root'), asyncHandler(getWaGatewayGroups));
router.post('/wa-gateway/reset', allowRoles('root'), asyncHandler(resetWaGatewaySession));
router.get('/neon/status', allowRoles('root'), asyncHandler(getNeonStatus));
router.get('/neon/check', allowRoles('root'), asyncHandler(checkNeon));
router.post('/neon/connect', allowRoles('root'), asyncHandler(connectNeon));
router.post('/neon/disconnect', allowRoles('root'), asyncHandler(disconnectNeon));
router.get('/assets', allowRoles('Ketua', 'Plt Ketua', 'Sekretaris', 'Bendahara', 'root'), asyncHandler(getAssetManagementData));
router.post('/assets', allowRoles('Sekretaris', 'root'), asyncHandler(saveAsset));
router.post('/assets/:id/status', allowRoles('Sekretaris', 'root'), asyncHandler(updateAssetStatus));
router.post('/assets/rentals', allowRoles('Ketua', 'Plt Ketua', 'Sekretaris', 'root'), asyncHandler(recordAssetRental));
router.post('/assets/rentals/:id/confirm-payment', allowRoles('Bendahara', 'root'), asyncHandler(confirmAssetRentalPaymentHandler));

export default router;
