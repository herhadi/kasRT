import fs from 'node:fs/promises';
import NodeCache from '@cacheable/node-cache';
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  getUrlInfo,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState
} from 'baileys';
import { PresenceChoreographer, wrapSocket } from 'baileys-antiban';
import pino from 'pino';
import QRCode from 'qrcode';
import { config } from './config.js';
import { appendChatMessage, hasChat, resetChats, resolveIncomingPhoneJid, updateMessageStatus, updateMessageStatusById, upsertChat } from './chatStore.js';
import { cacheMessage, clearMessageCaches, getCachedGroupMetadata, getMessage, getMessageCacheStats } from './messageCache.js';
import { assertCanSend, recordSend, resetUsage } from './store.js';

let socket = null;
let rawSocket = null;
let connecting = false;
let latestQr = null;
let latestQrDataUrl = null;
let connectionState = 'idle';
let linkedNumber = null;
let firstLinkedAt = null;
let lastDisconnectReason = null;
let lastConnectedAt = null;
let lastIncomingEventAt = null;
let lastStoredMessageAt = null;
let lastInboxIgnoredReason = null;
let lastIncomingWebhookAt = null;
let lastIncomingWebhookPhone = null;
let lastIncomingWebhookStatus = null;
let lastIncomingWebhookError = null;
let lastIncomingWebhookResponse = null;
let lastReceiptEventAt = null;
let lastReceiptStatus = null;
let lastReceiptMessageId = null;
let lastReadReceiptAttemptAt = null;
let lastReadReceiptCompletedAt = null;
let lastReadReceiptJid = null;
let lastReadReceiptCount = 0;
let lastReadReceiptError = null;
let lastOutgoingAttemptAt = null;
let lastOutgoingCompletedAt = null;
let lastOutgoingJid = null;
let lastOutgoingRequestedJid = null;
let lastOutgoingResolvedJid = null;
let lastOutgoingResolvedLid = null;
let lastOutgoingResolvedExists = null;
let lastOutgoingTransport = null;
let lastOutgoingMessageId = null;
let lastOutgoingResultJid = null;
let lastOutgoingError = null;
let lastLinkPreviewAttemptAt = null;
let lastLinkPreviewUrl = null;
let lastLinkPreviewTitle = null;
let lastLinkPreviewThumbnailBytes = 0;
let lastLinkPreviewError = null;
let lastTypingAttemptAt = null;
let lastTypingCompletedAt = null;
let lastTypingJid = null;
let lastTypingDurationMs = 0;
let lastTypingError = null;
let lastPresenceSubscribeAt = null;
let lastPresenceSubscribeJid = null;
let lastPresenceSubscribeError = null;
let resetInProgress = false;
const presenceChoreographer = new PresenceChoreographer(config.presence);
const connectionStateFile = `${config.dataDir}/connection-state.json`;
const msgRetryCounterCache = new NodeCache({ stdTTL: 60 * 60, useClones: false });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ignoreShutdownError(action) {
  try {
    await action();
  } catch {
  }
}

async function simulateTyping(jid, text) {
  if (!rawSocket?.sendPresenceUpdate || !jid) return;
  const plan = presenceChoreographer.computeTypingPlan(String(text || '').length);
  lastTypingAttemptAt = new Date().toISOString();
  lastTypingCompletedAt = null;
  lastTypingJid = jid;
  lastTypingDurationMs = plan.reduce((total, step) => total + Number(step.durationMs || 0), 0);
  lastTypingError = null;
  lastPresenceSubscribeAt = null;
  lastPresenceSubscribeJid = jid;
  lastPresenceSubscribeError = null;
  try {
    if (rawSocket.presenceSubscribe) {
      await rawSocket.presenceSubscribe(jid);
      lastPresenceSubscribeAt = new Date().toISOString();
    }
    await presenceChoreographer.executeTypingPlan(rawSocket, jid, plan);
    await rawSocket.sendPresenceUpdate('paused', jid).catch(() => { });
    lastTypingCompletedAt = new Date().toISOString();
  } catch (error) {
    lastTypingCompletedAt = new Date().toISOString();
    lastTypingError = error instanceof Error ? error.message : String(error);
    if (!lastPresenceSubscribeAt) lastPresenceSubscribeError = lastTypingError;
  }
}

async function sendProtectedMessage(jid, content, options = {}) {
  if (!socket) throw new Error('WhatsApp belum connected. Scan QR dulu.');
  const resolvedJid = options.resolvedJid || await resolveSendJid(jid);
  lastOutgoingAttemptAt = new Date().toISOString();
  lastOutgoingCompletedAt = null;
  lastOutgoingRequestedJid = jid;
  lastOutgoingJid = resolvedJid;
  lastOutgoingTransport = 'baileys-antiban';
  lastOutgoingMessageId = null;
  lastOutgoingResultJid = null;
  lastOutgoingError = null;

  try {
    const result = await socket.sendMessage(resolvedJid, content, options.sendOptions || {});
    cacheMessage(result);
    lastOutgoingCompletedAt = new Date().toISOString();
    lastOutgoingMessageId = result?.key?.id || null;
    lastOutgoingResultJid = result?.key?.remoteJid || null;
    return result;
  } catch (error) {
    lastOutgoingCompletedAt = new Date().toISOString();
    lastOutgoingError = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

function assertConnected() {
  if (!socket || connectionState !== 'connected') {
    throw new Error('WhatsApp belum connected. Scan QR dulu.');
  }
}

function validateMessageText(text) {
  const messageText = String(text || '').trim();
  if (messageText.length < config.minTextLength) {
    throw new Error(`Teks minimal ${config.minTextLength} karakter.`);
  }
  return messageText;
}

async function prepareHumanSend(jid, text, { interactive = false } = {}) {
  const resolvedJid = await resolveSendJid(jid);
  if (!interactive) await simulateTyping(resolvedJid, text);
  return resolvedJid;
}

async function sendTextMessage(jid, text, { interactive = false } = {}) {
  const messageText = validateMessageText(text);
  const linkPreview = interactive ? null : await buildLinkPreview(messageText);
  const resolvedJid = await prepareHumanSend(jid, messageText, { interactive });
  const content = linkPreview ? { text: messageText, linkPreview } : { text: messageText };
  const result = await sendProtectedMessage(jid, content, { resolvedJid });
  return { messageText, result, linkPreview };
}

function storedLinkPreview(preview) {
  if (!preview) return null;
  const thumbnail = preview.jpegThumbnail?.length
    ? `data:image/jpeg;base64,${Buffer.from(preview.jpegThumbnail).toString('base64')}`
    : preview.originalThumbnailUrl || null;
  return {
    url: preview['canonical-url'] || preview['matched-text'] || null,
    title: preview.title || null,
    description: preview.description || null,
    thumbnail
  };
}

async function buildLinkPreview(messageText) {
  const matchedUrl = String(messageText || '').match(/https?:\/\/[^\s<>]+/i)?.[0] || null;
  const url = matchedUrl?.replace(/[),.!?;]+$/, '') || null;
  lastLinkPreviewAttemptAt = url ? new Date().toISOString() : null;
  lastLinkPreviewUrl = url;
  lastLinkPreviewTitle = null;
  lastLinkPreviewThumbnailBytes = 0;
  lastLinkPreviewError = null;
  if (!url) return undefined;

  try {
    const preview = await getUrlInfo(url, {
      thumbnailWidth: 192,
      fetchOpts: { timeout: 8_000 }
    });
    lastLinkPreviewTitle = preview?.title || null;
    lastLinkPreviewThumbnailBytes = preview?.jpegThumbnail?.length || 0;
    if (!preview?.title) {
      lastLinkPreviewError = 'Metadata preview tidak memiliki title';
    } else if (!preview?.jpegThumbnail?.length) {
      lastLinkPreviewError = preview?.originalThumbnailUrl
        ? 'Gambar preview ditemukan tetapi gagal dikonversi menjadi thumbnail JPEG'
        : 'Metadata preview tidak memiliki og:image yang dapat digunakan';
    }
    return preview;
  } catch (error) {
    lastLinkPreviewError = error instanceof Error ? error.message : String(error);
    return undefined;
  }
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) throw new Error('Nomor tujuan wajib diisi.');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

function jidFromPhone(phone) {
  return `${normalizePhone(phone)}@s.whatsapp.net`;
}

async function resolveSendJid(jid) {
  lastOutgoingResolvedJid = null;
  lastOutgoingResolvedLid = null;
  lastOutgoingResolvedExists = null;

  if (!rawSocket?.onWhatsApp || !String(jid || '').endsWith('@s.whatsapp.net')) {
    return jid;
  }

  const results = await rawSocket.onWhatsApp(jid).catch(() => null);
  const result = Array.isArray(results) ? results[0] : null;
  lastOutgoingResolvedJid = result?.jid || null;
  lastOutgoingResolvedLid = result?.lid || null;
  lastOutgoingResolvedExists = result?.exists ?? null;

  if (result && !result.exists) {
    throw new Error(`Nomor tidak terdaftar WhatsApp: ${jid.replace('@s.whatsapp.net', '')}`);
  }

  if (config.preferLidSend && result?.lid) return result.lid;
  return result?.jid || jid;
}

function isPrivateChat(jid) {
  const value = String(jid || '');
  return value.endsWith('@s.whatsapp.net') || value.endsWith('@lid');
}

function incomingChatJid(message) {
  const remoteJid = String(message?.key?.remoteJid || '').trim();
  const senderPn = String(
    message?.key?.senderPn ||
    message?.key?.participantPn ||
    message?.key?.remoteJidAlt ||
    message?.key?.participantPnAlt ||
    ''
  ).trim();
  if (!remoteJid.endsWith('@lid') || !senderPn) return remoteJid;

  const phone = senderPn.replace(/@s\.whatsapp\.net$/, '').replace(/\D/g, '');
  return phone ? `${phone}@s.whatsapp.net` : remoteJid;
}

function parseLinkedNumber(userId) {
  const raw = String(userId || '');
  return raw.split(':')[0] || null;
}

function toIsoTime(timestamp) {
  const raw = Number(timestamp || 0);
  if (!raw) return new Date().toISOString();
  return new Date(raw * 1000).toISOString();
}

function messageContent(message) {
  let content = message?.message || {};
  return content.ephemeralMessage?.message || content.viewOnceMessage?.message || content;
}

function extractText(message) {
  const content = messageContent(message);
  return (
    content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.documentMessage?.caption ||
    content.buttonsResponseMessage?.selectedDisplayText ||
    content.listResponseMessage?.title ||
    content.templateButtonReplyMessage?.selectedDisplayText ||
    ''
  );
}

function extractIncomingLinkPreview(message) {
  const preview = messageContent(message).extendedTextMessage;
  const url = preview?.canonicalUrl || preview?.matchedText;
  if (!url) return null;
  return {
    url,
    title: preview.title || null,
    description: preview.description || null,
    thumbnail: preview.jpegThumbnail?.length
      ? `data:image/jpeg;base64,${Buffer.from(preview.jpegThumbnail).toString('base64')}`
      : null
  };
}

function shouldReconnect(update) {
  const statusCode = update?.lastDisconnect?.error?.output?.statusCode;
  return statusCode !== DisconnectReason.loggedOut;
}

function mapMessageStatus(status) {
  const namedStatus = String(status || '').toLowerCase();
  if (namedStatus.includes('read') || namedStatus.includes('played')) return 'read';
  if (namedStatus.includes('delivery') || namedStatus.includes('delivered')) return 'delivered';
  if (namedStatus.includes('server') || namedStatus.includes('pending')) return 'sent';

  const raw = typeof status === 'number' ? status : Number(status);
  if (raw >= 4) return 'read';
  if (raw >= 3) return 'delivered';
  if (raw >= 1) return 'sent';
  return null;
}

function receiptStatusFromItem(item) {
  if (item?.receipt?.readTimestamp || item?.readTimestamp || item?.update?.readTimestamp) return 'read';
  if (item?.receipt?.receiptTimestamp || item?.receiptTimestamp || item?.update?.receiptTimestamp) return 'delivered';
  return mapMessageStatus(item?.update?.status ?? item?.status ?? item?.receipt?.status) || 'delivered';
}

function receiptMessageId(item) {
  return (
    item?.key?.id ||
    item?.messageId ||
    item?.id ||
    item?.receipt?.messageId ||
    item?.receipt?.id ||
    item?.update?.id ||
    null
  );
}

async function clearAuthDir() {
  await fs.mkdir(config.authDir, { recursive: true });
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const entries = await fs.readdir(config.authDir, { withFileTypes: true });
      for (const entry of entries) {
        const targetPath = `${config.authDir}/${entry.name}`;
        await fs.rm(targetPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 });
      }
      return;
    } catch (error) {
      if (attempt >= 5) throw error;
      await sleep(500 * attempt);
    }
  }
}

async function persistLinkedConnection(number) {
  if (!number) return;
  let saved = null;
  try {
    saved = JSON.parse(await fs.readFile(connectionStateFile, 'utf8'));
  } catch {
    saved = null;
  }
  const sameNumber = saved?.linkedNumber === number && saved?.firstLinkedAt;
  firstLinkedAt = sameNumber ? saved.firstLinkedAt : new Date().toISOString();
  await fs.mkdir(config.dataDir, { recursive: true });
  await fs.writeFile(connectionStateFile, JSON.stringify({
    linkedNumber: number,
    firstLinkedAt
  }, null, 2));
}

async function clearAntibanState() {
  await fs.rm(config.antibanStateFile, { force: true });
}

async function recordIncomingMessages(messages = []) {
  lastIncomingEventAt = new Date().toISOString();

  for (const message of messages) {
    const jid = message?.key?.remoteJid;
    if (!jid) {
      lastInboxIgnoredReason = 'remoteJid kosong';
      continue;
    }
    if (!isPrivateChat(jid)) {
      lastInboxIgnoredReason = `bukan chat 1:1: ${jid}`;
      continue;
    }
    if (message?.key?.fromMe) {
      lastInboxIgnoredReason = `pesan keluar dari akun tertaut ${linkedNumber || '-'} ke ${jid}`;
      continue;
    }

    const text = extractText(message);
    if (!String(text || '').trim()) {
      lastInboxIgnoredReason = `pesan tanpa teks/caption: ${jid}`;
      continue;
    }

    const messageAt = toIsoTime(message.messageTimestamp);
    const normalizedJid = incomingChatJid(message);
    const webhookJid = await resolveIncomingPhoneJid({ jid: normalizedJid, at: messageAt });
    if (config.incomingWebhookUrl) {
      lastIncomingWebhookAt = new Date().toISOString();
      lastIncomingWebhookPhone = webhookJid.split('@')[0];
      lastIncomingWebhookStatus = null;
      lastIncomingWebhookError = null;
      lastIncomingWebhookResponse = null;
      try {
        const response = await fetch(config.incomingWebhookUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-wa-gateway-secret': config.secret },
          body: JSON.stringify({ phone: webhookJid.split('@')[0], text })
        });
        lastIncomingWebhookStatus = response.status;
        lastIncomingWebhookResponse = await response.json().catch(() => null);
        if (!response.ok) {
          lastIncomingWebhookError = `HTTP ${response.status}`;
          console.warn(`[WA INCOMING WEBHOOK] ${lastIncomingWebhookError} phone=${lastIncomingWebhookPhone}`);
        }
      } catch (error) {
        lastIncomingWebhookError = error instanceof Error ? error.message : String(error);
        console.warn(`[WA INCOMING WEBHOOK] ${lastIncomingWebhookError}`);
      }
    }
    await appendChatMessage({
      jid: normalizedJid,
      id: message.key.id,
      direction: 'incoming',
      text,
      at: messageAt,
      name: message.pushName || null,
      linkPreview: extractIncomingLinkPreview(message)
    });
    lastStoredMessageAt = new Date().toISOString();
    lastInboxIgnoredReason = null;
  }
}

async function recordMessageUpdates(updates = []) {
  for (const item of updates) {
    const jid = item?.key?.remoteJid;
    const id = item?.key?.id;
    const status = mapMessageStatus(item?.update?.status ?? item?.status);
    if (!jid || !id || !status) continue;
    const updated = await updateMessageStatus({ jid, id, status });
    if (!updated) await updateMessageStatusById({ id, status });
    lastReceiptEventAt = new Date().toISOString();
    lastReceiptStatus = status;
    lastReceiptMessageId = id;
  }
}

async function recordReceiptUpdates(updates = []) {
  for (const item of updates) {
    const jid = item?.key?.remoteJid || item?.remoteJid || item?.jid || item?.receipt?.remoteJid || null;
    const id = receiptMessageId(item);
    const status = receiptStatusFromItem(item);
    if (!id || !status) continue;
    const updated = jid ? await updateMessageStatus({ jid, id, status }) : null;
    if (!updated) await updateMessageStatusById({ id, status });
    lastReceiptEventAt = new Date().toISOString();
    lastReceiptStatus = status;
    lastReceiptMessageId = id;
  }
}

export async function startWhatsApp() {
  if (connecting || socket) return;
  connecting = true;
  connectionState = 'connecting';

  await fs.mkdir(config.authDir, { recursive: true });
  await fs.mkdir(config.dataDir, { recursive: true });
  const logger = pino({ level: config.logLevel });
  const { state, saveCreds } = await useMultiFileAuthState(config.authDir);
  const { version } = await fetchLatestBaileysVersion();

  rawSocket = makeWASocket({
    auth: {
      ...state,
      keys: makeCacheableSignalKeyStore(state.keys, logger)
    },
    version,
    logger,
    browser: ['KasRT WA Lab', 'Chrome', '1.0'],
    // Baileys generates the preview from Open Graph metadata when
    // link-preview-js is installed. Uploading the thumbnail makes the preview
    // render consistently on recipient devices, including Android.
    generateHighQualityLinkPreview: true,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    printQRInTerminal: false,
    msgRetryCounterCache,
    getMessage,
    cachedGroupMetadata: (jid) => getCachedGroupMetadata(
      jid,
      (groupJid) => rawSocket?.groupMetadata?.(groupJid)
    )
  });

  socket = wrapSocket(rawSocket, config.antiban, undefined, {
    autoRespondToIncoming: false,
    groupOpGuard: false,
    legitimacySignals: false
  });
  rawSocket.ev.on('creds.update', saveCreds);
  rawSocket.ev.on('messages.upsert', async ({ messages }) => {
    messages.forEach(cacheMessage);
    await recordIncomingMessages(messages).catch((error) => {
      lastDisconnectReason = `message store failed: ${error.message}`;
    });
  });
  rawSocket.ev.on('messages.update', async (updates) => {
    await recordMessageUpdates(updates).catch((error) => {
      lastDisconnectReason = `message status failed: ${error.message}`;
    });
  });
  rawSocket.ev.on('message-receipt.update', async (updates) => {
    await recordReceiptUpdates(updates).catch((error) => {
      lastDisconnectReason = `receipt status failed: ${error.message}`;
    });
  });
  rawSocket.ev.on('connection.update', async (update) => {
    if (update.qr) {
      latestQr = update.qr;
      latestQrDataUrl = await QRCode.toDataURL(update.qr);
      connectionState = 'qr';
    }

    if (update.connection === 'open') {
      latestQr = null;
      latestQrDataUrl = null;
      lastDisconnectReason = null;
      connectionState = 'connected';
      linkedNumber = parseLinkedNumber(socket?.user?.id || rawSocket?.user?.id);
      lastConnectedAt = new Date().toISOString();
      await persistLinkedConnection(linkedNumber).catch((error) => {
        lastDisconnectReason = `connection state store failed: ${error.message}`;
      });
    }

    if (update.connection === 'close') {
      lastDisconnectReason = update.lastDisconnect?.error?.message || 'connection closed';
      connectionState = 'closed';
      socket = null;
      rawSocket = null;
      connecting = false;
      if (!resetInProgress && shouldReconnect(update)) {
        setTimeout(() => {
          startWhatsApp().catch((error) => {
            lastDisconnectReason = error.message;
          });
        }, 5000);
      }
    }
  });

  connecting = false;
}

export function getStatus() {
  return {
    state: connectionState,
    connected: connectionState === 'connected',
    has_qr: Boolean(latestQr),
    linked_number: linkedNumber,
    last_connected_at: lastConnectedAt,
    first_linked_at: firstLinkedAt,
    last_disconnect_reason: lastDisconnectReason,
    antiban: {
      enabled: true,
      preset: config.antiban.preset,
      max_per_minute: config.antiban.maxPerMinute,
      max_per_hour: config.antiban.maxPerHour,
      max_per_day: config.antiban.maxPerDay,
      min_delay_ms: config.antiban.minDelayMs,
      max_delay_ms: config.antiban.maxDelayMs,
      state_file: config.antibanStateFile
    },
    stats: socket?.antiban?.getStats?.() || null,
    presence: presenceChoreographer.getStats(),
    inbox: {
      cache: getMessageCacheStats(),
      last_incoming_webhook_at: lastIncomingWebhookAt,
      last_incoming_webhook_phone: lastIncomingWebhookPhone,
      last_incoming_webhook_status: lastIncomingWebhookStatus,
      last_incoming_webhook_error: lastIncomingWebhookError,
      last_incoming_webhook_response: lastIncomingWebhookResponse,
      last_incoming_event_at: lastIncomingEventAt,
      last_stored_message_at: lastStoredMessageAt,
      last_ignored_reason: lastInboxIgnoredReason,
      last_receipt_event_at: lastReceiptEventAt,
      last_receipt_status: lastReceiptStatus,
      last_receipt_message_id: lastReceiptMessageId,
      last_read_receipt_attempt_at: lastReadReceiptAttemptAt,
      last_read_receipt_completed_at: lastReadReceiptCompletedAt,
      last_read_receipt_jid: lastReadReceiptJid,
      last_read_receipt_count: lastReadReceiptCount,
      last_read_receipt_error: lastReadReceiptError,
      last_typing_attempt_at: lastTypingAttemptAt,
      last_typing_completed_at: lastTypingCompletedAt,
      last_typing_jid: lastTypingJid,
      last_typing_duration_ms: lastTypingDurationMs,
      last_typing_error: lastTypingError,
      last_presence_subscribe_at: lastPresenceSubscribeAt,
      last_presence_subscribe_jid: lastPresenceSubscribeJid,
      last_presence_subscribe_error: lastPresenceSubscribeError,
      last_outgoing_requested_jid: lastOutgoingRequestedJid,
      last_outgoing_resolved_jid: lastOutgoingResolvedJid,
      last_outgoing_resolved_lid: lastOutgoingResolvedLid,
      last_outgoing_resolved_exists: lastOutgoingResolvedExists,
      last_outgoing_attempt_at: lastOutgoingAttemptAt,
      last_outgoing_completed_at: lastOutgoingCompletedAt,
      last_outgoing_jid: lastOutgoingJid,
      last_outgoing_transport: lastOutgoingTransport,
      last_outgoing_message_id: lastOutgoingMessageId,
      last_outgoing_result_jid: lastOutgoingResultJid,
      last_outgoing_error: lastOutgoingError,
      last_link_preview_attempt_at: lastLinkPreviewAttemptAt,
      last_link_preview_url: lastLinkPreviewUrl,
      last_link_preview_title: lastLinkPreviewTitle,
      last_link_preview_thumbnail_bytes: lastLinkPreviewThumbnailBytes,
      last_link_preview_error: lastLinkPreviewError
    }
  };
}

export async function markMessagesRead({ jid, keys = [] }) {
  if (!rawSocket?.readMessages || !Array.isArray(keys) || keys.length === 0) return { count: 0 };

  lastReadReceiptAttemptAt = new Date().toISOString();
  lastReadReceiptCompletedAt = null;
  lastReadReceiptJid = jid || null;
  lastReadReceiptCount = keys.length;
  lastReadReceiptError = null;

  try {
    await rawSocket.readMessages(keys);
    lastReadReceiptCompletedAt = new Date().toISOString();
    return { count: keys.length };
  } catch (error) {
    lastReadReceiptCompletedAt = new Date().toISOString();
    lastReadReceiptError = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

export function getQr() {
  return {
    has_qr: Boolean(latestQr),
    qr: latestQr,
    qr_data_url: latestQrDataUrl
  };
}

export async function listParticipatingGroups() {
  assertConnected();
  if (typeof rawSocket?.groupFetchAllParticipating !== 'function') {
    throw new Error('Gateway tidak mendukung pengambilan daftar grup pada versi Baileys ini.');
  }
  const groups = await rawSocket.groupFetchAllParticipating();
  return Object.values(groups || {}).map((group) => ({
    jid: group.id,
    name: group.subject || group.name || group.id
  })).sort((left, right) => left.name.localeCompare(right.name, 'id'));
}

export async function sendTestMessage({ phone, text, dailyUniqueLimit, interactive = false }) {
  assertConnected();

  const normalizedPhone = normalizePhone(phone);
  const messageText = validateMessageText(text);
  await assertCanSend(normalizedPhone, dailyUniqueLimit);
  const jid = jidFromPhone(normalizedPhone);
  const { result, linkPreview } = await sendTextMessage(jid, messageText, { interactive });
  const usage = await recordSend(normalizedPhone);
  await upsertChat({ jid, name: normalizedPhone });
  await appendChatMessage({
    jid,
    id: result?.key?.id || `out-${Date.now()}`,
    direction: 'outgoing',
    text: messageText,
    at: new Date().toISOString(),
    name: normalizedPhone,
    linkPreview: storedLinkPreview(linkPreview)
  });

  return {
    jid,
    message_id: result?.key?.id || null,
    usage: {
      date: usage.date,
      unique_recipients: usage.uniqueRecipients.length,
      daily_unique_limit: Number.parseInt(String(dailyUniqueLimit), 10) || config.dailyUniqueLimit
    }
  };
}

export async function sendChatReply({ jid, text }) {
  assertConnected();
  if (!isPrivateChat(jid)) {
    throw new Error('Reply hanya mendukung chat 1:1.');
  }
  if (!(await hasChat(jid))) {
    throw new Error('Chat belum dikenal. Tunggu pesan masuk dulu sebelum membalas.');
  }

  const { messageText, result, linkPreview } = await sendTextMessage(jid, text);
  await appendChatMessage({
    jid,
    id: result?.key?.id || `out-${Date.now()}`,
    direction: 'outgoing',
    text: messageText,
    at: new Date().toISOString(),
    linkPreview: storedLinkPreview(linkPreview)
  });

  return {
    jid,
    message_id: result?.key?.id || null
  };
}

export async function startChatMessage({ phone, name, text, dailyUniqueLimit, interactive = false }) {
  assertConnected();

  const normalizedPhone = normalizePhone(phone);
  const jid = jidFromPhone(normalizedPhone);
  const messageText = validateMessageText(text);
  await assertCanSend(normalizedPhone, dailyUniqueLimit);
  await upsertChat({ jid, name: name || normalizedPhone });
  const { result, linkPreview } = await sendTextMessage(jid, messageText, { interactive });
  await recordSend(normalizedPhone);
  await appendChatMessage({
    jid,
    id: result?.key?.id || `out-${Date.now()}`,
    direction: 'outgoing',
    text: messageText,
    at: new Date().toISOString(),
    name: name || normalizedPhone,
    linkPreview: storedLinkPreview(linkPreview)
  });

  return {
    jid,
    message_id: result?.key?.id || null
  };
}

export async function sendGroupMessage({ jid, text }) {
  assertConnected();
  const groupJid = String(jid || '').trim();
  if (!/^\d+-\d+@g\.us$/.test(groupJid)) throw new Error('JID grup WhatsApp tidak valid.');
  const messageText = validateMessageText(text);
  const resolvedJid = await prepareHumanSend(groupJid, messageText);
  const result = await sendProtectedMessage(groupJid, { text: messageText }, { resolvedJid });
  return { jid: groupJid, message_id: result?.key?.id || null };
}

export async function editGroupMessage({ jid, messageId, text }) {
  assertConnected();
  const groupJid = String(jid || '').trim();
  const targetMessageId = String(messageId || '').trim();
  if (!/^\d+-\d+@g\.us$/.test(groupJid)) throw new Error('JID grup WhatsApp tidak valid.');
  if (!targetMessageId || targetMessageId.length > 200) throw new Error('ID pesan WhatsApp tidak valid.');
  const messageText = validateMessageText(text);
  const resolvedJid = await prepareHumanSend(groupJid, messageText);
  const result = await sendProtectedMessage(groupJid, {
    text: messageText,
    edit: { remoteJid: groupJid, fromMe: true, id: targetMessageId }
  }, { resolvedJid });
  return { jid: groupJid, message_id: targetMessageId, edit_message_id: result?.key?.id || null };
}

export async function resetSession() {
  const previousRawSocket = rawSocket;
  resetInProgress = true;
  clearMessageCaches();

  socket = null;
  rawSocket = null;
  connecting = false;
  latestQr = null;
  latestQrDataUrl = null;
  linkedNumber = null;
  lastDisconnectReason = null;
  connectionState = 'resetting';

  try {
    await ignoreShutdownError(() => previousRawSocket?.logout?.());
    await ignoreShutdownError(() => previousRawSocket?.ws?.close?.());
    await ignoreShutdownError(() => previousRawSocket?.end?.());
    await ignoreShutdownError(() => previousRawSocket?.ev?.removeAllListeners?.());
    await sleep(1500);

    await clearAuthDir();
    await startWhatsApp();
  } catch (error) {
    lastDisconnectReason = `reset restart failed: ${error.message}`;
    connectionState = 'reset_failed';
    throw error;
  } finally {
    resetInProgress = false;
  }
}

export async function fullResetSession() {
  let resetError = null;
  try {
    // Remove this before reconnecting so the newly created antiban instance
    // starts with a fresh warm-up state instead of loading the old snapshot.
    await clearAntibanState();
    await resetSession();
  } catch (error) {
    resetError = error;
  }

  await resetChats();
  await resetUsage();
  if (resetError) throw resetError;
}
