import dotenv from 'dotenv';
dotenv.config();
import express from 'express';
import cors from 'cors';

import authRoutes from './routes/auth.js';
import jimpitanRoutes from './routes/jimpitan.js';
import reportRoutes from './routes/report.js';
import transactionRoutes from './routes/transaction.js';
import telegramRoutes from './routes/telegram.js';
import approvalRoutes from './routes/approval.js';
import managementRoutes from './routes/management.js';
import bendaharaRoutes from './routes/bendahara.js';
import tabunganRoutes from './routes/tabungan.js';
import internetRoutes from './routes/internet.js';
import lingkunganRoutes from './routes/lingkungan.js';
import koperasiRoutes from './routes/koperasi.js';
import membershipRequestRoutes from './routes/membershipRequest.js';
import securityRoutes from './routes/security.js';
import migrationRoutes from './routes/migration.js';
import specialBillRoutes from './routes/specialBill.js';
import { ensureCoreMasterData } from './models/bootstrapModel.js';
import { ensureInternetTables } from './models/internetModel.js';
import { ensureLingkunganTables } from './models/lingkunganModel.js';
import { ensureKoperasiTables } from './models/koperasiModel.js';
import { ensureSecurityTables } from './models/securityModel.js';
import { ensureAssetTables } from './models/assetModel.js';
import { ensureAppSettingsTable } from './models/appSettingModel.js';
import { ensureMembershipRequestTables } from './models/membershipRequestModel.js';
import { startJimpitanGroupOutboxWorker } from './services/jimpitanGroupOutboxWorker.js';
import { checkDatabaseConnection } from './db.js';

const app = express();
const PORT = Number(process.env.PORT || 3005);
const corsOrigins = String(process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const requestStats = new Map();
const REQUEST_SUMMARY_INTERVAL_MS = 5 * 60_000;

app.use((req, res, next) => {
  const startedAt = Date.now();
  res.on('finish', () => {
    const route = `${req.method} ${req.path}`;
    const current = requestStats.get(route) || { count: 0, errors: 0, total_ms: 0, max_ms: 0 };
    const durationMs = Date.now() - startedAt;
    current.count += 1;
    current.errors += res.statusCode >= 500 ? 1 : 0;
    current.total_ms += durationMs;
    current.max_ms = Math.max(current.max_ms, durationMs);
    requestStats.set(route, current);
    if (durationMs >= 500 || res.statusCode >= 500) {
      console.info('[HTTP SLOW/ERROR]', JSON.stringify({
        method: req.method,
        path: req.path,
        status: res.statusCode,
        duration_ms: durationMs
      }));
    }
  });
  next();
});

const requestSummaryTimer = setInterval(() => {
  if (requestStats.size === 0) {
    console.info('[HTTP SUMMARY] no requests in the last 5 minutes');
    return;
  }
  const routes = Array.from(requestStats.entries()).map(([route, stats]) => ({
    route,
    count: stats.count,
    errors: stats.errors,
    avg_ms: Math.round(stats.total_ms / stats.count),
    max_ms: stats.max_ms
  }));
  console.info('[HTTP SUMMARY]', JSON.stringify({ routes }));
  requestStats.clear();
}, REQUEST_SUMMARY_INTERVAL_MS);
requestSummaryTimer.unref?.();

app.use(cors({
  exposedHeaders: ['X-Cache', 'X-Cache-Store'],
  // Allow requests with no origin (like mobile apps, curl)
  origin(origin, callback) {
    if (!origin || corsOrigins.length === 0 || corsOrigins.includes(origin)) {
      return callback(null, true);
    }

    // Normalize the incoming origin
    const normalizedOrigin = origin.replace(/\/$/, '');

    // Cek apakah origin diizinkan
    if (corsOrigins.length === 0 || corsOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }
    
    // Debug: log untuk troubleshooting
    console.log('CORS blocked:', {
      origin: normalizedOrigin,
      allowed: corsOrigins
    });

    return callback(new Error('Origin tidak diizinkan'));
  }
}));
app.use(express.json());

app.use('/auth', authRoutes);
app.use('/jimpitan', jimpitanRoutes);
app.use('/report', reportRoutes);
app.use('/transaction', transactionRoutes);
app.use('/telegram', telegramRoutes);
app.use('/approval', approvalRoutes);
app.use('/management', managementRoutes);
app.use('/bendahara', bendaharaRoutes);
app.use('/tabungan', tabunganRoutes);
app.use('/internet', internetRoutes);
app.use('/lingkungan', lingkunganRoutes);
app.use('/koperasi', koperasiRoutes);
app.use('/membership', membershipRequestRoutes);
app.use('/security', securityRoutes);
app.use('/migration', migrationRoutes);
app.use('/special-bills', specialBillRoutes);

app.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'KasRT Backend API aktif'
  });
});

app.get('/health', (_req, res) => {
  res.json({ success: true, service: 'kasrt-backend', status: 'ok' });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({
    success: false,
    message: 'Terjadi kesalahan pada server'
  });
});

async function startServer() {
  try {
    await checkDatabaseConnection('startup');
    await ensureCoreMasterData();
    await ensureInternetTables();
    await ensureLingkunganTables();
    await ensureKoperasiTables();
    await ensureMembershipRequestTables();
    await ensureSecurityTables();
    await ensureAssetTables();
    await ensureAppSettingsTable();
    await startJimpitanGroupOutboxWorker();
    console.log('✅ Master data roles/wallets/contribution_types siap');
  } catch (error) {
    console.error('❌ Gagal memastikan master data:', error.message);
  }

  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });
}

void startServer();
