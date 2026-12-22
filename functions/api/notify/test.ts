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

export async function onRequestPost(context: PagesContext<NotifyEnv>): Promise<Response> {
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
