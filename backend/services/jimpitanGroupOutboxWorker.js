import { getJimpitanDailyRecapByMonth, hasJimpitanInputOnDate } from '../models/jimpitanModel.js';
import {
  claimJimpitanGroupNotification,
  enqueueJimpitanMonthlyCloseNotification,
  ensureJimpitanGroupOutboxTable,
  finishJimpitanGroupNotification,
  getJimpitanGroupMessageState,
  getNextJimpitanGroupNotificationDelayMs,
  saveJimpitanGroupMessageState
} from '../models/jimpitanGroupOutboxModel.js';
import { formatMonthlyJimpitanShare } from './jimpitanShareFormatter.js';
import { getAppSetting } from '../models/appSettingModel.js';
import { editWaJimpitanGroupMessage, getWaJimpitanReminderSettings, sendWaJimpitanGroupMessage } from './waLabReminderService.js';

const MAX_ATTEMPTS = 12;
// Node.js clamps setTimeout values above a signed 32-bit millisecond integer.
// A monthly target can be more than 24.8 days away, so wait in safe chunks.
const MAX_TIMEOUT_MS = 2_147_000_000;
let running = false;
let started = false;
let wakeTimer = null;
let monthlyCloseTimer = null;
let monthlyCloseScheduleKey = null;
let monthlyCloseRunning = false;
let lastMonthlyCloseCheckMinute = null;

function scheduleOutboxWake(delayMs = 0, force = false) {
  if (force && wakeTimer) {
    clearTimeout(wakeTimer);
    wakeTimer = null;
  }
  if (wakeTimer) return;
  wakeTimer = setTimeout(() => {
    wakeTimer = null;
    void tick();
  }, Math.max(0, Number(delayMs) || 0));
  wakeTimer.unref?.();
}

function retryDelayMs(attempt) {
  return Math.min(30 * 60_000, 15_000 * (2 ** Math.max(0, attempt - 1)));
}

function jakartaDateParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(now);
  return Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
}

async function queueMonthlyCloseIfDue() {
  const now = jakartaDateParts();
  const currentTime = `${now.hour}:${now.minute}`;
  const checkMinute = `${now.year}-${now.month}-${now.day} ${currentTime}`;
  if (lastMonthlyCloseCheckMinute === checkMinute) return;

  const settings = await getAppSetting('jimpitan_monthly_close', { enabled: true, send_time: '08:00' });
  if (settings?.enabled === false) return;
  const configuredTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(settings?.send_time || ''))
    ? String(settings.send_time) : '08:00';
  // Run during the first three calendar days only, allowing brief downtime recovery
  // without unexpectedly sending an old month immediately after a mid-month deploy.
  if (Number(now.day) > 3 || currentTime < configuredTime) return;

  // Recheck the previous month's unique close job each tick. If the backend was
  // offline at the scheduled time, it catches up on the next start without duplicates.
  const monthDate = new Date(Date.UTC(Number(now.year), Number(now.month) - 2, 1));
  const monthKey = `${monthDate.getUTCFullYear()}-${String(monthDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const lastDay = new Date(Date.UTC(Number(now.year), Number(now.month) - 1, 0));
  const operationalDate = `${lastDay.getUTCFullYear()}-${String(lastDay.getUTCMonth() + 1).padStart(2, '0')}-${String(lastDay.getUTCDate()).padStart(2, '0')}`;
  const hasLastDayInput = await hasJimpitanInputOnDate(operationalDate);
  lastMonthlyCloseCheckMinute = checkMinute;
  if (hasLastDayInput) {
    console.info(`[WA JIMPITAN GROUP] monthly close skipped for ${monthKey}: input exists on ${operationalDate}`);
    return;
  }
  const job = await enqueueJimpitanMonthlyCloseNotification({ monthKey, operationalDate });
  if (job) console.info(`[WA JIMPITAN GROUP] queued monthly close for ${monthKey} at ${currentTime} WIB (outbox #${job.id})`);
}

function targetDateAtJakartaTime(year, month, day, time) {
  const [hour, minute] = String(time).split(':').map(Number);
  // Asia/Jakarta is UTC+07:00 and has no DST.
  return new Date(Date.UTC(year, month - 1, day, hour - 7, minute, 0, 0));
}

async function scheduleNextMonthlyCloseInternal() {
  const settings = await getAppSetting('jimpitan_monthly_close', { enabled: true, send_time: '08:00' });
  const configuredTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(settings?.send_time || ''))
    ? String(settings.send_time) : '08:00';
  const now = new Date();
  const parts = jakartaDateParts(now);
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  let target = null;

  if (settings?.enabled !== false && day <= 3) {
    const todayTarget = targetDateAtJakartaTime(year, month, day, configuredTime);
    // If the backend starts after today's send time, startup recovery handles
    // the missed close once. Do not schedule now+1s, which creates a tight loop
    // throughout calendar days 1-3.
    target = now < todayTarget ? todayTarget : null;
  }

  if (!target) {
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    target = targetDateAtJakartaTime(nextYear, nextMonth, 1, configuredTime);
  }

  const delay = Math.max(1000, Math.min(MAX_TIMEOUT_MS, target.getTime() - now.getTime()));
  const scheduleKey = `${settings?.enabled !== false ? 'enabled' : 'disabled'}:${configuredTime}:${target.getTime()}`;
  // Settings can be saved more than once by a client retry or a repeated click.
  // Keep the existing long-lived timer when its effective target is unchanged;
  // otherwise every save would create another database wake-up cycle.
  if (monthlyCloseTimer && monthlyCloseScheduleKey === scheduleKey) return;

  if (monthlyCloseTimer) clearTimeout(monthlyCloseTimer);
  monthlyCloseScheduleKey = scheduleKey;
  monthlyCloseTimer = setTimeout(async () => {
    monthlyCloseTimer = null;
    monthlyCloseScheduleKey = null;
    try {
      await queueMonthlyCloseIfDue();
      scheduleOutboxWake();
    } catch (error) {
      console.error('[WA JIMPITAN GROUP] monthly-close scheduler failed:', error instanceof Error ? error.message : String(error));
    } finally {
      void scheduleNextMonthlyClose();
    }
  }, delay);
  monthlyCloseTimer.unref?.();
  console.info(`[WA JIMPITAN GROUP] monthly-close scheduled for ${target.toISOString()} (setting ${configuredTime} WIB)`);
}

const scheduleNextMonthlyClose = scheduleNextMonthlyCloseInternal;

async function processOne() {
  const job = await claimJimpitanGroupNotification();
  if (!job) return false;
  let deliveryConfirmed = false;

  try {
    const recap = await getJimpitanDailyRecapByMonth(job.month_key);
    const text = formatMonthlyJimpitanShare({ month: job.month_key, days: recap.days });
    const messageState = await getJimpitanGroupMessageState(job.operational_date);
    let result;

    if (messageState) {
      result = await editWaJimpitanGroupMessage({
        jid: messageState.group_jid,
        messageId: messageState.message_id,
        text
      });
      if (result?.success === true) {
        deliveryConfirmed = true;
        await saveJimpitanGroupMessageState({
          operationalDate: job.operational_date,
          monthKey: job.month_key,
          groupJid: messageState.group_jid,
          messageId: messageState.message_id,
          messageText: text
        });
      }
    } else {
      result = await sendWaJimpitanGroupMessage({ text });
      if (result?.success === true) {
        deliveryConfirmed = true;
        if (!result.message_id) {
          await finishJimpitanGroupNotification(job.id, { status: 'UNCERTAIN', error: 'WhatsApp accepted message but returned no message ID; cannot safely update this date later' });
          console.error(`[WA JIMPITAN GROUP] outbox #${job.id} sent but message ID is missing`);
          return true;
        }
        const settings = await getWaJimpitanReminderSettings();
        await saveJimpitanGroupMessageState({
          operationalDate: job.operational_date,
          monthKey: job.month_key,
          groupJid: result.jid || settings.group_jid,
          messageId: result.message_id,
          messageText: text
        });
      }
    }

    if (result?.success === true) {
      await finishJimpitanGroupNotification(job.id, { status: 'SENT' });
      console.info(`[WA JIMPITAN GROUP] outbox #${job.id} ${messageState ? 'updated' : 'sent'} daily message for ${job.operational_date} (attempt ${job.attempts}, context=${job.context})`);
      return true;
    }
    if (result?.skipped === true) {
      await finishJimpitanGroupNotification(job.id, { status: 'SKIPPED', error: result.reason || 'Pengiriman dilewati' });
      console.warn(`[WA JIMPITAN GROUP] outbox #${job.id} skipped: ${result.reason || 'not configured'}`);
      return true;
    }

    const error = result?.error || 'Pengiriman gagal tanpa keterangan';
    if (result?.delivery_uncertain === true) {
      await finishJimpitanGroupNotification(job.id, { status: 'UNCERTAIN', error });
      console.error(`[WA JIMPITAN GROUP] outbox #${job.id} uncertain; tidak diulang otomatis untuk menghindari pesan ganda: ${error}`);
      return true;
    }
    if (result?.retryable === false || job.attempts >= MAX_ATTEMPTS) {
      await finishJimpitanGroupNotification(job.id, { status: 'FAILED', error });
      console.error(`[WA JIMPITAN GROUP] outbox #${job.id} permanently failed after ${job.attempts} attempt(s): ${error}`);
      return true;
    }

    const delay = retryDelayMs(job.attempts);
    await finishJimpitanGroupNotification(job.id, { status: 'PENDING', error, retryDelayMs: delay });
    scheduleOutboxWake(delay);
    console.warn(`[WA JIMPITAN GROUP] outbox #${job.id} attempt ${job.attempts} failed; retry in ${Math.round(delay / 1000)}s: ${error}`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (deliveryConfirmed) {
      await finishJimpitanGroupNotification(job.id, { status: 'UNCERTAIN', error: `WhatsApp accepted message but saving message state failed: ${message}` });
      console.error(`[WA JIMPITAN GROUP] outbox #${job.id} delivery confirmed but message state could not be saved: ${message}`);
    } else if (job.attempts >= MAX_ATTEMPTS) {
      await finishJimpitanGroupNotification(job.id, { status: 'FAILED', error: message });
    } else {
      const delay = retryDelayMs(job.attempts);
      await finishJimpitanGroupNotification(job.id, { status: 'PENDING', error: message, retryDelayMs: delay });
      scheduleOutboxWake(delay);
    }
    console.error(`[WA JIMPITAN GROUP] outbox #${job.id} worker error: ${message}`);
    return true;
  }
}

async function tick() {
  if (running) {
    console.warn('[WA JIMPITAN GROUP] previous outbox poll is still running; skipping overlapping tick');
    return;
  }
  running = true;
  const startedAt = Date.now();
  let processed = 0;
  try {
    // Outbox delivery is independent of the monthly scheduler. A slow settings
    // query or monthly-close enqueue must never block daily setoran notifications.
    for (let count = 0; count < 10; count += 1) {
      if (!(await processOne())) break;
      processed += 1;
    }
    const nextDelay = await getNextJimpitanGroupNotificationDelayMs();
    const emptyReadyState = processed === 0 && nextDelay === 0;
    if (nextDelay !== null && !emptyReadyState) scheduleOutboxWake(nextDelay);
    if (processed > 0 || nextDelay === null || emptyReadyState) {
      console.info('[WA JIMPITAN GROUP] outbox tick', JSON.stringify({
        processed,
        next_delay_ms: nextDelay,
        scheduled_delay_ms: emptyReadyState ? null : nextDelay,
        duration_ms: Date.now() - startedAt
      }));
    }
  } catch (error) {
    console.error('[WA JIMPITAN GROUP] outbox poll failed:', error instanceof Error ? error.message : String(error));
    // A transient Neon/network reset must not permanently stop the worker.
    // Retry slowly so recovery is automatic without creating a tight DB loop.
    scheduleOutboxWake(60_000);
  } finally {
    running = false;
  }
}

async function tickMonthlyClose() {
  if (monthlyCloseRunning) return;
  monthlyCloseRunning = true;
  try {
    await queueMonthlyCloseIfDue();
  } catch (error) {
    console.error('[WA JIMPITAN GROUP] monthly-close scheduler failed; will retry:', error instanceof Error ? error.message : String(error));
  } finally {
    monthlyCloseRunning = false;
  }
}

export async function startJimpitanGroupOutboxWorker() {
  await ensureJimpitanGroupOutboxTable();
  if (started) return;
  started = true;
  console.info('[WA JIMPITAN GROUP] persistent outbox worker started (event-driven; startup recovery only)');
  scheduleOutboxWake();
  // Recover a missed monthly close once when the backend starts during the
  // first three calendar days after the configured send time.
  await queueMonthlyCloseIfDue();
  void scheduleNextMonthlyClose();
}

export function wakeJimpitanGroupOutbox() {
  scheduleOutboxWake(0, true);
}

export async function processJimpitanGroupOutboxNow() {
  if (wakeTimer) {
    clearTimeout(wakeTimer);
    wakeTimer = null;
  }
  await tick();
}
