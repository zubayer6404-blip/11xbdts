import {
  NotifyEnv,
  PagesContext,
  cleanSecretValue,
  getNtfyConfigured,
  getTelegramConfigured,
  jsonResponse,
} from '../_shared';

const TG_TOKEN_RE = /^[0-9]{5,15}:[A-Za-z0-9_-]{20,100}$/;
const TG_CHAT_RE = /^-?[0-9]{3,32}$|^@[a-zA-Z0-9_]{4,64}$/;

export async function onRequestGet(context: PagesContext<NotifyEnv>): Promise<Response> {
  const token = cleanSecretValue(context.env.TELEGRAM_BOT_TOKEN);
  const chatId = cleanSecretValue(context.env.TELEGRAM_CHAT_ID);
  const envPresent = Boolean(token || chatId);
  const envValid = Boolean(token && chatId && TG_TOKEN_RE.test(token) && TG_CHAT_RE.test(chatId));
  const telegramConfigured = getTelegramConfigured(context.env);
  return jsonResponse({
    telegramConfigured,
    telegramSource: envValid ? 'env' : 'none',
    telegramEnvPresent: envPresent,
    telegramEnvFormatValid: envValid,
    ntfyConfigured: getNtfyConfigured(context.env),
  });
}
