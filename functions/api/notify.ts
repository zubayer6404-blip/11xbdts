import {
  ChannelSendResult,
  NotifyEnv,
  PagesContext,
  jsonResponse,
  safeClip,
  sendNtfyAlert,
  sendTelegramAlert,
} from './_shared';

const NOTIFY_DEDUP_MS = 3_000;
const RATE_WINDOW_MS = 60_000;
const NOTIFY_MAX_PER_IP = 1000;
const recentDedup = new Map<string, number>();
const ipHits = new Map<string, number[]>();

function isRateAllowed(ip: string): boolean {
  const now = Date.now();
  const prev = ipHits.get(ip) || [];
  const fresh = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (fresh.length >= NOTIFY_MAX_PER_IP) {
    ipHits.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  ipHits.set(ip, fresh);
  if (ipHits.size > 2000) {
    const oldest = ipHits.keys().next().value;
    if (oldest !== undefined) ipHits.delete(oldest);
  }
  return true;
}

function isDuplicate(key: string): boolean {
  const now = Date.now();
  const prev = recentDedup.get(key);
  if (prev && now - prev < NOTIFY_DEDUP_MS) return true;
  recentDedup.set(key, now);
  if (recentDedup.size > 1000) {
    const oldest = recentDedup.keys().next().value;
    if (oldest !== undefined) recentDedup.delete(oldest);
  }
  return false;
}

export async function onRequestPost(context: PagesContext<NotifyEnv>): Promise<Response> {
  const ip = (context.request.headers.get('cf-connecting-ip') || 'unknown').slice(0, 64);
  if (!isRateAllowed(ip)) {
    return jsonResponse({ ok: false, error: 'Too many requests' }, 429);
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed = await context.request.json();
    if (parsed && typeof parsed === 'object') {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  const siteName = safeClip(body.siteName, 40) || '11xbdts';
  const channels =
    body.channels && typeof body.channels === 'object'
      ? (body.channels as Record<string, unknown>)
      : {};
  const wantTelegram = channels.telegram !== false;
  const wantNtfy = channels.ntfy !== false;
  const ev =
    body.event && typeof body.event === 'object'
      ? (body.event as Record<string, unknown>)
      : {};
  const type = safeClip(ev.type, 20).toUpperCase();

  const username = safeClip(ev.username, 64) || 'অজানা';
  const phone = safeClip(ev.phone, 32);
  const method = safeClip(ev.method, 32);
  const senderPhone = safeClip(ev.senderPhone, 32);
  const receiverPhone = safeClip(ev.receiverPhone, 32);
  const trxId = safeClip(ev.trxId, 64);
  const referralCode = safeClip(ev.referralCode, 32);
  const message = safeClip(ev.message, 400);
  const rawAmount = Number(ev.amount);
  const amountText = Number.isFinite(rawAmount) && rawAmount >= 0 ? `৳${rawAmount.toFixed(0)}` : '';
  const amountTitle = Number.isFinite(rawAmount) && rawAmount >= 0 ? `BDT ${rawAmount.toFixed(0)}` : '';
  const timeText = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' });

  let titleAscii = `[${siteName}] Alert`;
  let bodyLines: string[] = [];
  let tags: string[] = ['bell'];
  let priority: 'default' | 'high' | 'urgent' = 'high';

  if (type === 'DEPOSIT') {
    titleAscii = `[${siteName}] New Deposit ${amountTitle}`.trim();
    tags = ['moneybag', 'arrow_down'];
    bodyLines = [
      `💰 নতুন ডিপোজিট রিকোয়েস্ট (${siteName})`,
      `ইউজার: ${username}`,
      ...(amountText ? [`পরিমাণ: ${amountText}`] : []),
      ...(method ? [`মাধ্যম: ${method}`] : []),
      ...(senderPhone ? [`প্রেরক নম্বর: ${senderPhone}`] : []),
      ...(trxId ? [`TrxID: ${trxId}`] : ['TrxID: দেওয়া হয়নি']),
      `সময়: ${timeText}`,
    ];
  } else if (type === 'WITHDRAW') {
    titleAscii = `[${siteName}] New Withdraw ${amountTitle}`.trim();
    tags = ['warning', 'money_with_wings'];
    priority = 'urgent';
    bodyLines = [
      `💸 নতুন উইথড্র আবেদন (${siteName})`,
      `ইউজার: ${username}`,
      ...(amountText ? [`পরিমাণ: ${amountText}`] : []),
      ...(method ? [`মাধ্যম: ${method}`] : []),
      ...(receiverPhone ? [`রিসিভার নম্বর: ${receiverPhone}`] : []),
      `সময়: ${timeText}`,
    ];
  } else if (type === 'REGISTER') {
    titleAscii = `[${siteName}] New User Registered`;
    tags = ['tada', 'bust_in_silhouette'];
    priority = 'default';
    bodyLines = [
      `🆕 নতুন ইউজার রেজিস্ট্রেশন (${siteName})`,
      `ইউজারনেম: ${username}`,
      ...(phone ? [`মোবাইল: ${phone}`] : []),
      ...(referralCode ? [`রেফারেল কোড: ${referralCode}`] : []),
      ...(amountText && rawAmount > 0 ? [`সাইনআপ বোনাস: ${amountText}`] : []),
      `সময়: ${timeText}`,
    ];
  } else if (type === 'SUPPORT') {
    titleAscii = `[${siteName}] New Support Message`;
    tags = ['speech_balloon'];
    bodyLines = [
      `💬 নতুন সাপোর্ট মেসেজ (${siteName})`,
      `ইউজার: ${username}`,
      ...(phone ? [`মোবাইল: ${phone}`] : []),
      ...(message ? [`বার্তা: ${message}`] : []),
      `সময়: ${timeText}`,
    ];
  } else {
    return jsonResponse({ ok: false, error: 'Invalid event type' }, 400);
  }

  const dedupKey = `${type}:${username}:${phone}:${amountText}:${method}:${trxId}:${message.slice(0, 60)}`;
  if (isDuplicate(dedupKey)) {
    return jsonResponse({ ok: true, deduplicated: true });
  }

  const finalMessage = bodyLines.join('\n');
  const [telegram, ntfy] = await Promise.all([
    wantTelegram
      ? sendTelegramAlert(context.env, finalMessage)
      : Promise.resolve({ ok: false, skipped: true } as ChannelSendResult),
    wantNtfy
      ? sendNtfyAlert(context.env, titleAscii, finalMessage, priority, tags)
      : Promise.resolve({ ok: false, skipped: true } as ChannelSendResult),
  ]);

  return jsonResponse({
    ok: telegram.ok || ntfy.ok,
    telegram,
    ntfy,
  });
}
