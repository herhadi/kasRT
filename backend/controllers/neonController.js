import { checkDatabaseConnection, connectDatabase, disconnectDatabase, getDatabaseStatus } from '../db.js';

export async function getNeonStatus(_req, res) {
  const status = getDatabaseStatus();
  return res.json({ success: true, data: status });
}

export async function connectNeon(req, res) {
  const result = await connectDatabase();
  return res.status(result.connected ? 200 : 503).json({
    success: result.connected,
    data: { ...getDatabaseStatus(), checked_at: result.checked_at },
    message: result.connected ? 'Koneksi Neon aktif.' : 'Koneksi Neon gagal.'
  });
}

export async function disconnectNeon(_req, res) {
  const result = await disconnectDatabase();
  return res.json({ success: true, data: { ...getDatabaseStatus(), ...result }, message: 'Pool koneksi Neon diputuskan.' });
}

export async function checkNeon(req, res) {
  const result = await checkDatabaseConnection('management-check');
  return res.status(result.connected ? 200 : 503).json({
    success: result.connected,
    data: { ...getDatabaseStatus(), checked_at: result.checked_at },
    message: result.connected ? 'Koneksi Neon normal.' : 'Koneksi Neon tidak tersedia.'
  });
}
