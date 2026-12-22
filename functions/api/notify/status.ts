import {
  NotifyEnv,
  PagesContext,
  getNtfyConfigured,
  getTelegramConfigured,
  jsonResponse,
} from '../_shared';

export async function onRequestGet(context: PagesContext<NotifyEnv>): Promise<Response> {
  return jsonResponse({
    telegramConfigured: getTelegramConfigured(context.env),
    ntfyConfigured: getNtfyConfigured(context.env),
  });
}
