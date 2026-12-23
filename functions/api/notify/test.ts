import {
  ChannelSendResult,
  NotifyEnv,
  NtfyOverrideConfig,
  PagesContext,
  jsonResponse,
  safeClip,
  sendNtfyAlert,
  sendTelegramAlert,
  verifyAdminBearerToken,
} from '../_shared';
import firebaseConfig from '../../../firebase-applet-config.json';

const TEST_RATE_WINDOW_MS = 60_000;
const TEST_MAX_PER_IP = 6;
const testIpHits = new Map<string, number[]>();

function isTestRateAllowed(ip: string): boolean {
  const now = Date.now();
  const prev = testIpHits.get(ip) || [];
  const fresh = prev.filter((ts) => now - ts < TEST_RATE_WINDOW_MS);
  if (fresh.length >= TEST_MAX_PER_IP) {
    testIpHits.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  testIpHits.set(ip, fresh);
  if (testIpHits.size > 1000) {
    const oldest = testIpHits.keys().next().value;
    if (oldest !== undefined) testIpHits.delete(oldest);
  }
  return true;
}

export async function onRequestPost(context: PagesContext<NotifyEnv>): Promise<Response> {
  const ip = (context.request.headers.get('cf-connecting-ip') || 'unknown').slice(0, 64);
  if (!isTestRateAllowed(ip)) {
    return jsonResponse(
      { ok: false, error: 'অনেকবার চেষ্টা করা হয়েছে। ১ মিনিট পর আবার চেষ্টা করুন।' },
      429
    );
  }
  const isAdmin = await verifyAdminBearerToken(
    context.request,
    context.env,
    firebaseConfig.apiKey || ''
  );
  if (!isAdmin) {
    return jsonResponse(
      { ok: false, error: 'শুধুমাত্র অনুমোদিত অ্যাডমিন টেস্ট নোটিফিকেশন পাঠাতে পারবেন।' },
      403
    );
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed = await context.request.json();
    if (parsed && typeof parsed === 'object') {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    body = {};
  }

  const channel = safeClip(body.channel, 16).toLowerCase();
  const ntfyBody =
    body.ntfy && typeof body.ntfy === 'object'
      ? (body.ntfy as Record<string, unknown>)
      : null;
  const ntfyOverride: NtfyOverrideConfig | undefined =
    ntfyBody && typeof ntfyBody.topic === 'string' && ntfyBody.topic.trim()
      ? {
          topic: safeClip(ntfyBody.topic, 128),
          server: typeof ntfyBody.server === 'string' ? safeClip(ntfyBody.server, 200) : undefined,
          accessToken:
            typeof ntfyBody.accessToken === 'string'
              ? safeClip(ntfyBody.accessToken, 200)
              : undefined,
        }
      : undefined;

  const timeText = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' });
  const text = `✅ টেস্ট নোটিফিকেশন সফল!\n11xbdts ওয়েবসাইটের ২৪/৭ ডিপোজিট, উইথড্র, রেজিস্ট্রেশন ও সাপোর্ট অ্যালার্ট এখন সক্রিয় আছে।\nসময়: ${timeText}`;

  const [telegram, ntfy] = await Promise.all([
    channel === 'ntfy'
      ? Promise.resolve({ ok: false, skipped: true } as ChannelSendResult)
      : sendTelegramAlert(context.env, text),
    channel === 'telegram'
      ? Promise.resolve({ ok: false, skipped: true } as ChannelSendResult)
      : sendNtfyAlert(
          context.env,
          '[11xbdts] Test Notification OK',
          text,
          'high',
          ['white_check_mark', 'bell'],
          ntfyOverride
        ),
  ]);

  return jsonResponse({
    ok: telegram.ok || ntfy.ok,
    telegram,
    ntfy,
  });
}
