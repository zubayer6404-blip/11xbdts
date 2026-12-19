import { SiteSettings } from '../types';

export type AdminAlertType = 'DEPOSIT' | 'WITHDRAW' | 'REGISTER' | 'SUPPORT';

export interface AdminAlertPayload {
  type: AdminAlertType;
  username?: string;
  phone?: string;
  amount?: number;
  method?: string;
  senderPhone?: string;
  receiverPhone?: string;
  trxId?: string;
  referralCode?: string;
  message?: string;
}

export interface NotifyChannelResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

export interface NotifyStatusResponse {
  telegramConfigured: boolean;
  ntfyConfigured: boolean;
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

    void fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        siteName: siteSettings.siteName || '11xbdts',
        channels: {
          telegram: telegramEnabled,
          ntfy: ntfyEnabled,
        },
        event: payload,
      }),
    }).catch(() => {
      // Never block user flows if notification delivery fails
    });
  } catch {
    // Non-blocking
  }
}

export async function getNotificationStatus(): Promise<NotifyStatusResponse> {
  try {
    const res = await fetch('/api/notify/status');
    if (!res.ok) return { telegramConfigured: false, ntfyConfigured: false };
    const data = (await res.json()) as Partial<NotifyStatusResponse>;
    return {
      telegramConfigured: Boolean(data.telegramConfigured),
      ntfyConfigured: Boolean(data.ntfyConfigured),
    };
  } catch {
    return { telegramConfigured: false, ntfyConfigured: false };
  }
}

export async function sendAdminTestAlert(idToken: string): Promise<{
  ok: boolean;
  telegram: NotifyChannelResult;
  ntfy: NotifyChannelResult;
  error?: string;
}> {
  try {
    const res = await fetch('/api/notify/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({}),
    });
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
    return {
      ok: false,
      telegram: { ok: false, error: 'সার্ভার সংযোগ পাওয়া যায়নি' },
      ntfy: { ok: false, error: 'সার্ভার সংযোগ পাওয়া যায়নি' },
      error: 'সার্ভার সংযোগ পাওয়া যায়নি',
    };
  }
}
