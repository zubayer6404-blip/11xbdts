export interface NotifyEnv {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  NTFY_TOPIC?: string;
  NTFY_SERVER?: string;
  NTFY_TOKEN?: string;
  FIREBASE_WEB_API_KEY?: string;
}

export interface PagesContext<E = NotifyEnv> {
  request: Request;
  env: E;
}

export interface ChannelSendResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

export interface NtfyOverrideConfig {
  topic?: string;
  server?: string;
  accessToken?: string;
}

export const ADMIN_NOTIFY_EMAIL = 'zubayer6404@gmail.com';
const NTFY_TOPIC_REGEX = /^[a-zA-Z0-9_-]{3,128}$/;

export function safeClip(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\x00-\x1F\x7F]+/g, ' ').trim().slice(0, maxLen);
}

export function safeNtfyServerUrl(raw?: string): string {
  const fallback = 'https://ntfy.sh';
  const candidate = (raw || '').trim();
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return fallback;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return fallback;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

export function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function cleanSecretValue(raw?: string): string {
  return (raw || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\u00A0]+/g, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

export function getTelegramConfigured(env: NotifyEnv): boolean {
  return Boolean(cleanSecretValue(env.TELEGRAM_BOT_TOKEN) && cleanSecretValue(env.TELEGRAM_CHAT_ID));
}

export function getNtfyConfigured(env: NotifyEnv): boolean {
  const rawTopic = cleanSecretValue(env.NTFY_TOPIC);
  return Boolean(rawTopic && NTFY_TOPIC_REGEX.test(rawTopic));
}

export async function sendTelegramAlert(env: NotifyEnv, text: string): Promise<ChannelSendResult> {
  const token = cleanSecretValue(env.TELEGRAM_BOT_TOKEN);
  const chatId = cleanSecretValue(env.TELEGRAM_CHAT_ID);
  if (!token || !chatId) {
    return {
      ok: false,
      skipped: true,
      error: 'TELEGRAM_BOT_TOKEN বা TELEGRAM_CHAT_ID সেট করা হয়নি',
    };
  }
  try {
    const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      return { ok: false, error: `Telegram error (${resp.status})` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Telegram সংযোগ ব্যর্থ হয়েছে' };
  }
}

export async function sendNtfyAlert(
  env: NotifyEnv,
  title: string,
  text: string,
  priority: 'default' | 'high' | 'urgent' = 'high',
  tags: string[] = ['bell'],
  override?: NtfyOverrideConfig
): Promise<ChannelSendResult> {
  const topic = ((override?.topic ?? env.NTFY_TOPIC) || '').trim();
  if (!topic || !NTFY_TOPIC_REGEX.test(topic)) {
    return { ok: false, skipped: true, error: 'গোপন ntfy টপিক নাম সেট করা হয়নি' };
  }
  const baseUrl = safeNtfyServerUrl(override?.server ?? env.NTFY_SERVER);
  const rawToken = ((override?.accessToken ?? env.NTFY_TOKEN) || '')
    .replace(/[\r\n\x00-\x1F\x7F]+/g, '')
    .trim()
    .slice(0, 200);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'text/plain; charset=utf-8',
      Title: title.replace(/[^\x20-\x7E]/g, '').trim() || '11xbdts Alert',
      Priority: priority,
      Tags: tags.join(','),
    };
    if (rawToken) {
      headers.Authorization = `Bearer ${rawToken}`;
    }
    const resp = await fetch(`${baseUrl}/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers,
      body: text,
      signal: AbortSignal.timeout(8000),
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
    return { ok: false, error: 'ntfy সংযোগ ব্যর্থ হয়েছে' };
  }
}

export async function verifyAdminBearerToken(
  request: Request,
  env: NotifyEnv,
  fallbackApiKey = ''
): Promise<boolean> {
  const authHeader = request.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 20) return false;
  const apiKey = (env.FIREBASE_WEB_API_KEY || fallbackApiKey || '').trim();
  if (!apiKey) return false;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!resp.ok) return false;
    const data = (await resp.json()) as {
      users?: { email?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    return (
      !!user &&
      typeof user.email === 'string' &&
      user.email.toLowerCase() === ADMIN_NOTIFY_EMAIL &&
      user.emailVerified === true
    );
  } catch {
    return false;
  }
}
