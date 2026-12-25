import { SiteSettings } from '../types';

export type AdminAlertType = 'DEPOSIT' | 'WITHDRAW' | 'REGISTER' | 'SUPPORT' | 'AFFILIATE';

export interface AdminAlertPayload {
  type: AdminAlertType;
  eventId?: string;
  username?: string;
  phone?: string;
  amount?: number;
  method?: string;
  senderPhone?: string;
  receiverPhone?: string;
  trxId?: string;
  referralCode?: string;
  desiredCode?: string;
  message?: string;
}

export interface NotifyChannelResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

export interface NotifyStatusResponse {
  telegramConfigured: boolean;
  telegramSource?: 'env' | 'runtime' | 'none';
  telegramEnvPresent?: boolean;
  telegramEnvFormatValid?: boolean;
  lastTelegramError?: string | null;
  lastTelegramOkAt?: string | null;
  ntfyConfigured: boolean;
}

export interface NtfyClientConfig {
  topic: string;
  server?: string;
  accessToken?: string;
}

const NTFY_TOPIC_REGEX = /^[a-zA-Z0-9_-]{3,128}$/;

export function isValidNtfyTopic(raw?: string): boolean {
  return NTFY_TOPIC_REGEX.test((raw || '').trim());
}

export function normalizeNtfyServerUrl(raw?: string): string {
  const fallback = 'https://ntfy.sh';
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return fallback;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

export function generateSecretNtfyTopic(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `11xbdts-live-${suffix}`;
}

const STARTER_NTFY_TOPIC_KEY = '11xbdts_ntfy_starter_topic_v1';

export function getOrCreateStarterNtfyTopic(): string {
  try {
    const existing = window.localStorage.getItem(STARTER_NTFY_TOPIC_KEY);
    if (existing && isValidNtfyTopic(existing)) {
      return existing.trim();
    }
    const created = generateSecretNtfyTopic();
    window.localStorage.setItem(STARTER_NTFY_TOPIC_KEY, created);
    return created;
  } catch {
    return generateSecretNtfyTopic();
  }
}

export function clearStarterNtfyTopic(): void {
  try {
    window.localStorage.removeItem(STARTER_NTFY_TOPIC_KEY);
  } catch {
    // ignore
  }
}

const clientAlertDedup = new Map<string, number>();

function isDuplicateClientAlert(key: string): boolean {
  const now = Date.now();
  const prev = clientAlertDedup.get(key);
  if (prev && now - prev < 3_000) return true;
  clientAlertDedup.set(key, now);
  if (clientAlertDedup.size > 200) {
    const oldest = clientAlertDedup.keys().next().value;
    if (oldest !== undefined) clientAlertDedup.delete(oldest);
  }
  return false;
}

function buildClientNtfyAlert(siteName: string, payload: AdminAlertPayload): {
  title: string;
  body: string;
  priority: 'default' | 'high' | 'urgent';
  tags: string[];
} {
  const username = (payload.username || 'অজানা').trim().slice(0, 64);
  const amountNum = Number(payload.amount);
  const hasAmount = Number.isFinite(amountNum) && amountNum >= 0;
  const amountText = hasAmount ? `৳${amountNum.toFixed(0)}` : '';
  const amountTitle = hasAmount ? `BDT ${amountNum.toFixed(0)}` : '';
  const timeText = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' });

  if (payload.type === 'DEPOSIT') {
    return {
      title: `[${siteName}] New Deposit ${amountTitle}`.trim(),
      priority: 'high',
      tags: ['moneybag', 'arrow_down'],
      body: [
        `💰 নতুন ডিপোজিট রিকোয়েস্ট (${siteName})`,
        `ইউজার: ${username}`,
        ...(amountText ? [`পরিমাণ: ${amountText}`] : []),
        ...(payload.method ? [`মাধ্যম: ${payload.method}`] : []),
        ...(payload.senderPhone ? [`প্রেরক নম্বর: ${payload.senderPhone}`] : []),
        ...(payload.trxId ? [`TrxID: ${payload.trxId}`] : ['TrxID: দেওয়া হয়নি']),
        `সময়: ${timeText}`,
        `👉 অ্যাডমিন প্যানেল থেকে যাচাই করে অ্যাপ্রুভ করুন।`,
      ].join('\n'),
    };
  }
  if (payload.type === 'WITHDRAW') {
    return {
      title: `[${siteName}] New Withdraw ${amountTitle}`.trim(),
      priority: 'urgent',
      tags: ['warning', 'money_with_wings'],
      body: [
        `💸 নতুন উইথড্র আবেদন (${siteName})`,
        `ইউজার: ${username}`,
        ...(amountText ? [`পরিমাণ: ${amountText}`] : []),
        ...(payload.method ? [`মাধ্যম: ${payload.method}`] : []),
        ...(payload.receiverPhone ? [`রিসিভার নম্বর: ${payload.receiverPhone}`] : []),
        `সময়: ${timeText}`,
        `👉 অ্যাডমিন প্যানেল থেকে পেমেন্ট সম্পন্ন করুন।`,
      ].join('\n'),
    };
  }
  if (payload.type === 'REGISTER') {
    return {
      title: `[${siteName}] New User Registered`,
      priority: 'default',
      tags: ['tada', 'bust_in_silhouette'],
      body: [
        `🆕 নতুন ইউজার রেজিস্ট্রেশন (${siteName})`,
        `ইউজারনেম: ${username}`,
        ...(payload.phone ? [`মোবাইল: ${payload.phone}`] : []),
        ...(payload.referralCode ? [`রেফারেল কোড: ${payload.referralCode}`] : []),
        ...(hasAmount && amountNum > 0 ? [`সাইনআপ বোনাস: ${amountText}`] : []),
        `সময়: ${timeText}`,
      ].join('\n'),
    };
  }
  if (payload.type === 'AFFILIATE') {
    return {
      title: `[${siteName}] New Affiliate Application`,
      priority: 'high',
      tags: ['handshake', 'sparkles'],
      body: [
        `🤝 নতুন এফিলিয়েট/রেফারেল আবেদন (${siteName})`,
        `নাম: ${username}`,
        ...(payload.phone ? [`মোবাইল: ${payload.phone}`] : []),
        ...(payload.desiredCode ? [`পছন্দের কোড: ${payload.desiredCode}`] : []),
        ...(payload.message ? [`তথ্য: ${payload.message}`] : []),
        `সময়: ${timeText}`,
        `👉 অ্যাডমিন প্যানেল থেকে আবেদন যাচাই করুন।`,
      ].join('\n'),
    };
  }
  return {
    title: `[${siteName}] New Support Message`,
    priority: 'high',
    tags: ['speech_balloon'],
    body: [
      `💬 নতুন সাপোর্ট মেসেজ (${siteName})`,
      `ইউজার: ${username}`,
      ...(payload.phone ? [`মোবাইল: ${payload.phone}`] : []),
      ...(payload.message ? [`বার্তা: ${payload.message}`] : []),
      `সময়: ${timeText}`,
    ].join('\n'),
  };
}

export function sendAdminAlert(siteSettings: SiteSettings, payload: AdminAlertPayload): void {
  try {
    if (payload.type === 'DEPOSIT' && siteSettings.notifyOnDeposit === false) return;
    if (payload.type === 'WITHDRAW' && siteSettings.notifyOnWithdraw === false) return;
    if (payload.type === 'REGISTER' && siteSettings.notifyOnRegister === false) return;
    if (payload.type === 'SUPPORT' && siteSettings.notifyOnSupport === false) return;

    const telegramEnabled = siteSettings.notifyTelegramEnabled !== false;
    const ntfyEnabled = siteSettings.notifyNtfyEnabled !== false;
    if (!telegramEnabled && !ntfyEnabled) return;

    const siteName = siteSettings.siteName || '11xbdts';
    const fallbackTopic = (siteSettings.notifyNtfyTopic || '').trim();
    const fallbackServer = siteSettings.notifyNtfyServer;
    const canFallbackDirect = ntfyEnabled && isValidNtfyTopic(fallbackTopic);

    const triggerDirectFallback = () => {
      if (!canFallbackDirect) return;
      const dedupKey = payload.eventId
        ? `${payload.type}:id:${payload.eventId}`
        : `${payload.type}:${payload.username || ''}:${payload.amount || ''}:${payload.method || ''}:${payload.trxId || ''}:${payload.phone || payload.senderPhone || payload.receiverPhone || ''}`;
      if (isDuplicateClientAlert(dedupKey)) return;
      const msg = buildClientNtfyAlert(siteName, payload);
      void sendDirectNtfyPush({
        topic: fallbackTopic,
        server: fallbackServer,
        title: msg.title,
        body: msg.body,
        priority: msg.priority,
        tags: msg.tags,
      });
    };

    const postToServer = async (retryTelegramOnly = false): Promise<{
      ok: boolean;
      retryable: boolean;
      needNtfyFallback: boolean;
    }> => {
      try {
        const res = await fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          keepalive: true,
          body: JSON.stringify({
            siteName,
            channels: {
              telegram: telegramEnabled,
              ntfy: retryTelegramOnly ? false : ntfyEnabled,
            },
            event: payload,
          }),
        });
        if (!res.ok) {
          return {
            ok: false,
            retryable: res.status >= 500 || res.status === 429,
            needNtfyFallback: !retryTelegramOnly,
          };
        }
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          return { ok: false, retryable: false, needNtfyFallback: !retryTelegramOnly };
        }
        const data = (await res.json()) as {
          ok?: boolean;
          ntfy?: NotifyChannelResult;
          telegram?: NotifyChannelResult;
          deduplicated?: boolean;
        };
        if (data.deduplicated) {
          return { ok: true, retryable: false, needNtfyFallback: false };
        }
        const tgFailed = telegramEnabled && (!data.telegram || !data.telegram.ok);
        const ntfyFailed = !retryTelegramOnly && ntfyEnabled && data.ntfy && !data.ntfy.ok;
        const retryableTg = Boolean(
          tgFailed && data.telegram && !data.telegram.skipped
        );
        return {
          ok: Boolean(data.ok) && !tgFailed,
          retryable: retryableTg,
          needNtfyFallback: !retryTelegramOnly && Boolean(!data.ok || tgFailed || ntfyFailed),
        };
      } catch {
        return { ok: false, retryable: true, needNtfyFallback: !retryTelegramOnly };
      }
    };

    void postToServer(false).then((first) => {
      if (first.needNtfyFallback) {
        triggerDirectFallback();
      }
      if (!first.ok && first.retryable && telegramEnabled) {
        setTimeout(() => {
          void postToServer(true);
        }, 1500);
      }
    });
  } catch {
    // Non-blocking
  }
}

export async function sendDirectTelegramPush(params: {
  token: string;
  chatId: string;
  text: string;
}): Promise<NotifyChannelResult> {
  const token = (params.token || '').trim();
  const chatId = (params.chatId || '').trim();
  if (!token || !chatId) {
    return { ok: false, skipped: true, error: 'Bot Token এবং Chat ID দেওয়া হয়নি।' };
  }
  try {
    const resp = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: params.text,
          disable_web_page_preview: true,
        }),
      }
    );
    if (!resp.ok) {
      return { ok: false, error: `Telegram error (${resp.status})` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Telegram API সংযোগে সমস্যা হয়েছে।' };
  }
}

export async function syncTelegramConfigToServer(params: {
  idToken: string;
  token: string;
  chatId: string;
  enabled: boolean;
}): Promise<{ ok: boolean; telegramConfigured: boolean }> {
  if (!params.idToken) return { ok: false, telegramConfigured: false };
  try {
    const resp = await fetch('/api/notify/telegram-config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.idToken}`,
      },
      body: JSON.stringify({
        token: (params.token || '').trim(),
        chatId: (params.chatId || '').trim(),
        enabled: params.enabled !== false,
      }),
    });
    const contentType = resp.headers.get('content-type') || '';
    if (!resp.ok || !contentType.includes('application/json')) {
      return { ok: false, telegramConfigured: false };
    }
    const data = (await resp.json()) as { ok?: boolean; telegramConfigured?: boolean };
    return {
      ok: Boolean(data.ok),
      telegramConfigured: Boolean(data.telegramConfigured),
    };
  } catch {
    return { ok: false, telegramConfigured: false };
  }
}

export async function sendTelegramViaServerOrDirect(params: {
  siteName: string;
  event: AdminAlertPayload;
  fallbackText: string;
  token: string;
  chatId: string;
}): Promise<NotifyChannelResult> {
  const token = (params.token || '').trim();
  const chatId = (params.chatId || '').trim();

  try {
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        siteName: params.siteName || '11xbdts',
        channels: { telegram: true, ntfy: false },
        event: params.event,
      }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as {
        deduplicated?: boolean;
        telegram?: NotifyChannelResult;
      };
      if (data.deduplicated || data.telegram?.ok) {
        return { ok: true };
      }
    }
  } catch {
    // Fall through to direct Telegram Bot API push if credentials are present
  }

  if (!token || !chatId) {
    return { ok: false, skipped: true, error: 'Bot Token এবং Chat ID দেওয়া হয়নি।' };
  }

  return sendDirectTelegramPush({
    token,
    chatId,
    text: params.fallbackText,
  });
}

export async function sendDirectNtfyPush(params: {
  topic: string;
  server?: string;
  accessToken?: string;
  title: string;
  body: string;
  priority?: 'default' | 'high' | 'urgent';
  tags?: string[];
}): Promise<NotifyChannelResult> {
  const topic = (params.topic || '').trim();
  if (!isValidNtfyTopic(topic)) {
    return {
      ok: false,
      skipped: true,
      error: 'বৈধ গোপন টপিক নাম দিন (ইংরেজি অক্ষর, সংখ্যা, - বা _)।',
    };
  }
  const baseUrl = normalizeNtfyServerUrl(params.server);
  const token = (params.accessToken || '').replace(/[\r\n]+/g, '').trim().slice(0, 200);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'text/plain; charset=utf-8',
      Title:
        params.title
          .replace(/৳/g, 'BDT ')
          .replace(/[^\x20-\x7E]/g, '')
          .replace(/\s+/g, ' ')
          .trim() || 'Admin Alert',
      Priority: params.priority || 'high',
      Tags: (params.tags || ['bell']).join(','),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const resp = await fetch(`${baseUrl}/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers,
      body: params.body,
    });
    if (!resp.ok) {
      if (resp.status === 429) {
        return {
          ok: false,
          error: 'ntfy 429 লিমিট — Access Token (tk_...) যোগ করুন।',
        };
      }
      return { ok: false, error: `ntfy error (${resp.status})` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'ntfy সার্ভারে সংযোগ ব্যর্থ হয়েছে।' };
  }
}

export async function sendNtfyTestAlert(params: {
  idToken?: string;
  ntfy: NtfyClientConfig;
}): Promise<NotifyChannelResult> {
  const topic = (params.ntfy.topic || '').trim();
  if (!isValidNtfyTopic(topic)) {
    return {
      ok: false,
      error: 'বৈধ গোপন টপিক নাম দিন অথবা “নতুন গোপন টপিক বানান” চাপুন।',
    };
  }
  const server = normalizeNtfyServerUrl(params.ntfy.server);
  const accessToken = (params.ntfy.accessToken || '').trim();

  if (params.idToken) {
    try {
      const res = await fetch('/api/notify/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.idToken}`,
        },
        body: JSON.stringify({
          channel: 'ntfy',
          ntfy: { topic, server, accessToken },
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as {
          ok?: boolean;
          ntfy?: NotifyChannelResult;
          error?: string;
        };
        if (res.ok && data.ntfy) return data.ntfy;
        if (res.status !== 404 && res.status !== 405 && data.error) {
          return { ok: false, error: data.error };
        }
      }
    } catch {
      // Static deploy (e.g. Cloudflare Pages) — fall through to direct HTTPS push
    }
  }

  const timeText = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' });
  return sendDirectNtfyPush({
    topic,
    server,
    accessToken,
    title: 'Admin ntfy Test OK',
    body: `✅ টেস্ট নোটিফিকেশন সফল!\nআপনার গোপন ntfy চ্যানেল (${topic}) এখন সক্রিয় আছে।\nসময়: ${timeText}`,
    priority: 'high',
    tags: ['white_check_mark', 'bell'],
  });
}

export async function getNotificationStatus(): Promise<NotifyStatusResponse> {
  try {
    const res = await fetch('/api/notify/status');
    if (!res.ok) return { telegramConfigured: false, ntfyConfigured: false };
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { telegramConfigured: false, ntfyConfigured: false };
    }
    const data = (await res.json()) as Partial<NotifyStatusResponse>;
    return {
      telegramConfigured: Boolean(data.telegramConfigured),
      telegramSource:
        data.telegramSource === 'env' || data.telegramSource === 'runtime' || data.telegramSource === 'none'
          ? data.telegramSource
          : undefined,
      telegramEnvPresent:
        typeof data.telegramEnvPresent === 'boolean' ? data.telegramEnvPresent : undefined,
      telegramEnvFormatValid:
        typeof data.telegramEnvFormatValid === 'boolean' ? data.telegramEnvFormatValid : undefined,
      lastTelegramError:
        typeof data.lastTelegramError === 'string' || data.lastTelegramError === null
          ? data.lastTelegramError
          : undefined,
      lastTelegramOkAt:
        typeof data.lastTelegramOkAt === 'string' || data.lastTelegramOkAt === null
          ? data.lastTelegramOkAt
          : undefined,
      ntfyConfigured: Boolean(data.ntfyConfigured),
    };
  } catch {
    return { telegramConfigured: false, ntfyConfigured: false };
  }
}

export async function sendAdminTestAlert(
  idToken: string,
  ntfyOverride?: NtfyClientConfig
): Promise<{
  ok: boolean;
  telegram: NotifyChannelResult;
  ntfy: NotifyChannelResult;
  error?: string;
}> {
  const cleanNtfy =
    ntfyOverride && isValidNtfyTopic(ntfyOverride.topic)
      ? {
          topic: ntfyOverride.topic.trim(),
          server: normalizeNtfyServerUrl(ntfyOverride.server),
          accessToken: (ntfyOverride.accessToken || '').trim(),
        }
      : undefined;
  try {
    const res = await fetch('/api/notify/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        channel: 'all',
        ...(cleanNtfy ? { ntfy: cleanNtfy } : {}),
      }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      if (cleanNtfy) {
        const directNtfy = await sendNtfyTestAlert({ ntfy: cleanNtfy });
        return {
          ok: directNtfy.ok,
          telegram: { ok: false, skipped: true, error: 'সার্ভার API পাওয়া যায়নি' },
          ntfy: directNtfy,
        };
      }
      return {
        ok: false,
        telegram: { ok: false, error: 'সার্ভার সংযোগ পাওয়া যায়নি' },
        ntfy: { ok: false, error: 'সার্ভার সংযোগ পাওয়া যায়নি' },
        error: 'সার্ভার সংযোগ পাওয়া যায়নি',
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      telegram?: NotifyChannelResult;
      ntfy?: NotifyChannelResult;
      error?: string;
    };
    return {
      ok: Boolean(data.ok),
      telegram: data.telegram || { ok: false, error: 'অজানা ত্রুটি' },
      ntfy: data.ntfy || { ok: false, error: 'অজানা ত্রুটি' },
      error: data.error,
    };
  } catch {
    if (cleanNtfy) {
      const directNtfy = await sendNtfyTestAlert({ ntfy: cleanNtfy });
      return {
        ok: directNtfy.ok,
        telegram: { ok: false, error: 'সার্ভার সংযোগ পাওয়া যায়নি' },
        ntfy: directNtfy,
      };
    }
    return {
      ok: false,
      telegram: { ok: false, error: 'সার্ভার সংযোগ পাওয়া যায়নি' },
      ntfy: { ok: false, error: 'সার্ভার সংযোগ পাওয়া যায়নি' },
      error: 'সার্ভার সংযোগ পাওয়া যায়নি',
    };
  }
}
