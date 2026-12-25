import {
  UserProfile,
  Transaction,
  SiteSettings,
  MiniGame,
  GameOverrideItem,
  ReferralCodeItem,
  AffiliateRequestItem,
} from '../types';

const USER_KEY = '11xbdts_user_session_v4';
const USER_REMEMBER_KEY = '11xbdts_user_session_remember_v4';
const LEGACY_USER_KEYS = ['11xbdts_user_session_v3', 'halal_play_user_session_v3'];
const SAVED_LOGIN_KEY = '11xbdts_saved_login_v1';
const ACCOUNTS_KEY = '11xbdts_accounts_v1';
const TRANSACTIONS_KEY = '11xbdts_transactions_v3';
const SOUND_KEY = '11xbdts_sound_v2';
const SITE_SETTINGS_KEY = '11xbdts_site_settings_v1';

function readMigratedItem(primaryKey: string, legacyKey: string): string | null {
  try {
    const current = localStorage.getItem(primaryKey);
    if (current !== null) return current;
    const oldVal = localStorage.getItem(legacyKey);
    if (oldVal !== null) {
      localStorage.setItem(primaryKey, oldVal);
      localStorage.removeItem(legacyKey);
      return oldVal;
    }
    return null;
  } catch {
    return null;
  }
}

export const DEFAULT_SITE_LOGO_URL =
  '/assets/aistudio/Gemini_Generated_Image_e0eyp4e0eyp4e0ey_880c6e7e.png';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteName: '11xbdts',
  siteLogoUrl: '',
  bkashNumber: '01812-345678',
  nagadNumber: '01711-223344',
  rocketNumber: '01912-876543',
  upayNumber: '01615-556677',
  bkashEnabled: true,
  nagadEnabled: true,
  rocketEnabled: true,
  upayEnabled: true,
  bkashAccountType: 'Personal',
  nagadAccountType: 'Personal',
  rocketAccountType: 'Agent',
  upayAccountType: 'Personal',
  bankAccountInfo: '',
  bankAccountType: 'Personal',
  bankEnabled: false,
  defaultPaymentMethod: 'বিকাশ',
  minDeposit: 50,
  maxDeposit: 25000,
  minWithdraw: 50,
  depositsEnabled: true,
  withdrawalsEnabled: true,
  whatsappNumber: '+880 1812-345678',
  telegramSupport: '@11xbdts_support',
  supportPhone: '+880 1812-345678',
  supportHours: 'সকাল ৯টা – রাত ১২টা',
  mainSiteUrl: 'https://11xbdt.live/',
  showMoreGamesButton: true,
  newsEnabled: true,
  announcementText: '',
  notifyWhatsappEnabled: true,
  notifyWhatsappNumber: '+880 1812-345678',
  notifyTelegramEnabled: true,
  notifyTelegramTarget: '@11xbdts_alerts',
  notifyNtfyEnabled: true,
  notifyOnDeposit: true,
  notifyOnWithdraw: true,
  notifyOnRegister: true,
  notifyOnSupport: true,
  heroBannerUrl: '',
  regBannerUrl: '',
  depositBannerUrl: '',
  depositTitle: 'টাকা জমা দিন (ডিপোজিট)',
  depositNotice:
    'টাকা পাঠানোর আগে পেমেন্ট নাম্বারটি সতর্কতার সাথে যাচাই করুন। পেমেন্ট সম্পন্ন হবার পর, যাচাইকরণের জন্য নিচে আপনার লেনদেনের তথ্য জমা দিন।',
  withdrawBannerUrl: '',
  withdrawTitle: 'টাকা উত্তোলন (উইথড্র)',
  withdrawNotice: 'আপনার একাউন্ট থেকে উত্তোলনের জন্য নিচের ফর্মটি সঠিক তথ্য দিয়ে পূরণ করে সাবমিট করুন।',
  tutorials: [],
  gameOverrides: [],
  globalWinRateEnabled: false,
  globalWinRatePercent: 25,
};

export interface SavedLoginCredentials {
  identifier: string;
  password: string;
}

export interface StoredAccountRecord {
  profile: UserProfile;
  password: string;
}

export const DEFAULT_BETTING_USER: UserProfile = {
  id: 'usr_bet_882',
  name: 'মো. রফিকুল ইসলাম',
  phone: '+966 50 123 4567',
  country: '🇸🇦 সৌদি আরব (রিয়াদ)',
  balance: 0,
  totalEarnings: 0,
  totalBetsCount: 0,
  winsCount: 0,
  lossCount: 0,
  vipLevel: 1,
  avatarSeed: 'rafiq',
  joinedAt: '২০২৫-০১-১০',
  freeSpinAvailable: true,
};

export const INITIAL_TRANSACTIONS: Transaction[] = [];

function clearLegacyUserSessions(): void {
  try {
    for (const key of LEGACY_USER_KEYS) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

export function getStoredUser(): UserProfile | null {
  try {
    clearLegacyUserSessions();
    const sessionRaw = sessionStorage.getItem(USER_KEY);
    if (sessionRaw) {
      return JSON.parse(sessionRaw);
    }
    if (localStorage.getItem(USER_REMEMBER_KEY) === '1') {
      const persistedRaw = localStorage.getItem(USER_KEY);
      if (persistedRaw) {
        sessionStorage.setItem(USER_KEY, persistedRaw);
        return JSON.parse(persistedRaw);
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function saveUser(
  user: UserProfile | null,
  options?: { remember?: boolean }
): void {
  try {
    clearLegacyUserSessions();
    if (!user) {
      sessionStorage.removeItem(USER_KEY);
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(USER_REMEMBER_KEY);
      return;
    }

    const serialized = JSON.stringify(user);
    sessionStorage.setItem(USER_KEY, serialized);

    const shouldPersist =
      options?.remember !== undefined
        ? options.remember
        : localStorage.getItem(USER_REMEMBER_KEY) === '1';

    if (shouldPersist) {
      localStorage.setItem(USER_KEY, serialized);
      localStorage.setItem(USER_REMEMBER_KEY, '1');
    } else {
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(USER_REMEMBER_KEY);
    }
  } catch (e) {
    console.error('Failed to save user', e);
  }
}

export function getStoredTransactions(): Transaction[] {
  try {
    const raw = readMigratedItem(TRANSACTIONS_KEY, 'halal_play_transactions_v3');
    return raw ? JSON.parse(raw) : INITIAL_TRANSACTIONS;
  } catch {
    return INITIAL_TRANSACTIONS;
  }
}

export function saveTransactions(txs: Transaction[]): void {
  try {
    localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(txs));
    localStorage.removeItem('halal_play_transactions_v3');
  } catch (e) {
    console.error('Failed to save txs', e);
  }
}

export function getStoredSoundPreference(): boolean {
  try {
    const raw = readMigratedItem(SOUND_KEY, 'probashi_bet_sound_v2');
    return raw !== 'muted';
  } catch {
    return true;
  }
}

export function saveSoundPreference(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, enabled ? 'enabled' : 'muted');
  } catch {
    // ignore
  }
}

export function getSavedLoginCredentials(): SavedLoginCredentials | null {
  try {
    const raw = readMigratedItem(SAVED_LOGIN_KEY, 'halal_play_saved_login_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.identifier === 'string' &&
      typeof parsed.password === 'string' &&
      parsed.identifier.trim().length > 0
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLoginCredentials(creds: SavedLoginCredentials | null): void {
  try {
    if (creds && creds.identifier.trim()) {
      localStorage.setItem(SAVED_LOGIN_KEY, JSON.stringify(creds));
    } else {
      localStorage.removeItem(SAVED_LOGIN_KEY);
    }
    localStorage.removeItem('halal_play_saved_login_v1');
  } catch {
    // ignore
  }
}

function getAllAccountRecords(): StoredAccountRecord[] {
  try {
    const raw = readMigratedItem(ACCOUNTS_KEY, 'halal_play_accounts_v1');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveAllAccountRecords(records: StoredAccountRecord[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(records));
    localStorage.removeItem('halal_play_accounts_v1');
  } catch {
    // ignore
  }
}

function normalizePhoneDigits(val: string): string {
  return val.replace(/[^\d]/g, '');
}

export function registerAccountRecord(profile: UserProfile, password: string): void {
  const records = getAllAccountRecords();
  const filtered = records.filter(
    (r) =>
      r.profile.id !== profile.id &&
      r.profile.name.toLowerCase() !== profile.name.toLowerCase()
  );
  filtered.unshift({ profile, password });
  saveAllAccountRecords(filtered);
}

export function syncAccountProfile(profile: UserProfile | null): void {
  if (!profile) return;
  const records = getAllAccountRecords();
  const idx = records.findIndex((r) => r.profile.id === profile.id);
  if (idx !== -1) {
    records[idx] = { ...records[idx], profile };
    saveAllAccountRecords(records);
  }
}

export function findAccountRecord(identifier: string): StoredAccountRecord | null {
  const clean = identifier.trim();
  const lower = clean.toLowerCase();
  const digits = normalizePhoneDigits(clean);
  const records = getAllAccountRecords();

  return (
    records.find((r) => {
      if (r.profile.name.toLowerCase() === lower) return true;
      const storedDigits = normalizePhoneDigits(r.profile.phone);
      if (digits.length >= 6 && storedDigits.endsWith(digits)) return true;
      if (digits.length >= 6 && digits.endsWith(storedDigits) && storedDigits.length >= 6) return true;
      return r.profile.phone.trim() === clean;
    }) || null
  );
}

export function isUsernameTaken(username: string): boolean {
  const clean = username.replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!clean) return false;
  if (clean === DEFAULT_BETTING_USER.name.trim().toLowerCase()) return true;
  const records = getAllAccountRecords();
  return records.some(
    (r) =>
      r.profile.name.replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim().toLowerCase() ===
      clean
  );
}

const LAST_REQ_AMOUNT_KEY = '11xbdts_last_req_amount_v1';

export function getLastSubmittedRequestAmount(
  userId: string,
  type: 'DEPOSIT' | 'WITHDRAW'
): number | null {
  try {
    const raw = localStorage.getItem(LAST_REQ_AMOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const val = Number(parsed?.[`${userId}:${type}`]);
    return Number.isFinite(val) && val > 0 ? val : null;
  } catch {
    return null;
  }
}

export function saveLastSubmittedRequestAmount(
  userId: string,
  type: 'DEPOSIT' | 'WITHDRAW',
  amount: number
): void {
  try {
    const raw = localStorage.getItem(LAST_REQ_AMOUNT_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const safeMap = parsed && typeof parsed === 'object' ? parsed : {};
    safeMap[`${userId}:${type}`] = Math.round(amount * 100) / 100;
    localStorage.setItem(LAST_REQ_AMOUNT_KEY, JSON.stringify(safeMap));
  } catch {
    // ignore
  }
}

export function getAllRegisteredUsersForAdmin(): StoredAccountRecord[] {
  return getAllAccountRecords();
}

export function adminUpdateUserBalance(userId: string, newBalance: number): void {
  const records = getAllAccountRecords();
  const idx = records.findIndex((r) => r.profile.id === userId);
  if (idx !== -1) {
    const safeBalance = Math.max(0, newBalance);
    records[idx] = {
      ...records[idx],
      profile: {
        ...records[idx].profile,
        balance: safeBalance,
      },
    };
    saveAllAccountRecords(records);
  }
}

export function adminUpdateUserReferralCode(userId: string, referralCode: string): void {
  const cleanCode = referralCode.trim().slice(0, 32);
  const records = getAllAccountRecords();
  const idx = records.findIndex((r) => r.profile.id === userId);
  if (idx !== -1) {
    records[idx] = {
      ...records[idx],
      profile: {
        ...records[idx].profile,
        referralCode: cleanCode || undefined,
      },
    };
    saveAllAccountRecords(records);
  }
}

export function adminUpdateUserVipLevel(userId: string, vipLevel: number): void {
  const safeVip = Math.min(100, Math.max(1, Math.round(vipLevel) || 1));
  const records = getAllAccountRecords();
  const idx = records.findIndex((r) => r.profile.id === userId);
  if (idx !== -1) {
    records[idx] = {
      ...records[idx],
      profile: {
        ...records[idx].profile,
        vipLevel: safeVip,
      },
    };
    saveAllAccountRecords(records);
  }
}

export function adminUpdateUserWinRate(userId: string, customWinRate: number | null): void {
  const records = getAllAccountRecords();
  const idx = records.findIndex((r) => r.profile.id === userId);
  if (idx !== -1) {
    const nextProfile = { ...records[idx].profile };
    if (customWinRate === null || !Number.isFinite(customWinRate)) {
      delete nextProfile.customWinRate;
    } else {
      nextProfile.customWinRate = Math.min(100, Math.max(0, Math.round(customWinRate)));
    }
    records[idx] = {
      ...records[idx],
      profile: nextProfile,
    };
    saveAllAccountRecords(records);
  }
}

export function adminUpdateUserSuspended(userId: string, suspended: boolean): void {
  const records = getAllAccountRecords();
  const idx = records.findIndex((r) => r.profile.id === userId);
  if (idx !== -1) {
    records[idx] = {
      ...records[idx],
      profile: {
        ...records[idx].profile,
        suspended,
      },
    };
    saveAllAccountRecords(records);
  }
}

export function adminUpdateUserPassword(userId: string, newPassword: string): void {
  const cleanPass = newPassword.slice(0, 128);
  if (!cleanPass) return;
  const records = getAllAccountRecords();
  const idx = records.findIndex((r) => r.profile.id === userId);
  if (idx !== -1) {
    records[idx] = {
      ...records[idx],
      password: cleanPass,
    };
    saveAllAccountRecords(records);
  }
}

export function adminDeleteUserAccount(userId: string): void {
  const records = getAllAccountRecords().filter((r) => r.profile.id !== userId);
  saveAllAccountRecords(records);
}

const LOCAL_SUPPORT_TICKETS_KEY = '11xbdts_support_tickets_v1';
const ADMIN_CLOUD_USERS_CACHE_KEY = '11xbdts_admin_cloud_users_v1';
const ADMIN_CLOUD_TXS_CACHE_KEY = '11xbdts_admin_cloud_txs_v1';
const ADMIN_CLOUD_TICKETS_CACHE_KEY = '11xbdts_admin_cloud_tickets_v1';

export function getStoredSupportTickets(): import('../types').SupportTicket[] {
  try {
    const raw = localStorage.getItem(LOCAL_SUPPORT_TICKETS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSupportTicketsList(tickets: import('../types').SupportTicket[]): void {
  try {
    localStorage.setItem(LOCAL_SUPPORT_TICKETS_KEY, JSON.stringify(tickets.slice(0, 100)));
  } catch {
    // ignore
  }
}

export function saveSupportTicketLocal(ticket: import('../types').SupportTicket): void {
  const current = getStoredSupportTickets().filter((t) => t.id !== ticket.id);
  saveSupportTicketsList([ticket, ...current]);
}

export function getCachedAdminCloudUsers<T>(): T[] {
  try {
    const raw = localStorage.getItem(ADMIN_CLOUD_USERS_CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCachedAdminCloudUsers<T>(users: T[]): void {
  try {
    localStorage.setItem(ADMIN_CLOUD_USERS_CACHE_KEY, JSON.stringify(users));
  } catch {
    // ignore
  }
}

export function getCachedAdminCloudTxs(): Transaction[] {
  try {
    const raw = localStorage.getItem(ADMIN_CLOUD_TXS_CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCachedAdminCloudTxs(txs: Transaction[]): void {
  try {
    localStorage.setItem(ADMIN_CLOUD_TXS_CACHE_KEY, JSON.stringify(txs));
  } catch {
    // ignore
  }
}

export function getCachedAdminSupportTickets(): import('../types').SupportTicket[] {
  try {
    const raw = localStorage.getItem(ADMIN_CLOUD_TICKETS_CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCachedAdminSupportTickets(tickets: import('../types').SupportTicket[]): void {
  try {
    localStorage.setItem(ADMIN_CLOUD_TICKETS_CACHE_KEY, JSON.stringify(tickets));
  } catch {
    // ignore
  }
}

export function promptBrowserSaveAccount(id: string, password: string, name?: string): void {
  try {
    const win = window as unknown as {
      PasswordCredential?: new (data: {
        id: string;
        password: string;
        name?: string;
      }) => Credential;
    };
    if (win.PasswordCredential && navigator.credentials && typeof navigator.credentials.store === 'function') {
      const cred = new win.PasswordCredential({ id, password, name: name || id });
      navigator.credentials.store(cred).catch(() => {
        // Ignore if user/context blocks credential storage
      });
    }
  } catch {
    // Ignore unsupported browsers
  }
}

export function normalizeExternalSiteUrl(raw?: string): string {
  const cleaned = (raw || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\u00A0]+/g, '')
    .trim();
  if (!cleaned) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) {
    if (!/^https?:\/\//i.test(cleaned)) return '';
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return parsed.href.slice(0, 500);
    } catch {
      return '';
    }
  }
  if (/\s/.test(cleaned) || !cleaned.includes('.')) return '';
  try {
    const parsed = new URL(`https://${cleaned}`);
    if (!parsed.hostname || !parsed.hostname.includes('.')) return '';
    return parsed.href.slice(0, 500);
  } catch {
    return '';
  }
}

export function resolveMoreGamesUrl(raw?: string): string {
  return normalizeExternalSiteUrl(raw) || 'https://11xbdt.live/';
}

export function getStoredSiteSettings(): SiteSettings {
  try {
    const raw = localStorage.getItem(SITE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SITE_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SITE_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export function saveSiteSettings(settings: SiteSettings): void {
  try {
    localStorage.setItem(SITE_SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {
    console.error('Failed to save site settings', e);
  }
}

const ADMIN_REFERRAL_CODES_CACHE_KEY = '11xbdts_admin_referral_codes_v1';
const ADMIN_AFFILIATE_REQUESTS_CACHE_KEY = '11xbdts_admin_affiliate_reqs_v1';
const MY_AFFILIATE_SUBMISSION_KEY = '11xbdts_my_affiliate_app_v1';

export interface SavedAffiliateSubmission {
  id: string;
  applicantName: string;
  desiredCode: string;
  submittedAt: string;
}

export function getCachedAdminReferralCodes(): ReferralCodeItem[] {
  try {
    const raw = localStorage.getItem(ADMIN_REFERRAL_CODES_CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCachedAdminReferralCodes(codes: ReferralCodeItem[]): void {
  try {
    localStorage.setItem(ADMIN_REFERRAL_CODES_CACHE_KEY, JSON.stringify(codes));
  } catch {
    // ignore
  }
}

export function getCachedAdminAffiliateRequests(): AffiliateRequestItem[] {
  try {
    const raw = localStorage.getItem(ADMIN_AFFILIATE_REQUESTS_CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCachedAdminAffiliateRequests(reqs: AffiliateRequestItem[]): void {
  try {
    localStorage.setItem(ADMIN_AFFILIATE_REQUESTS_CACHE_KEY, JSON.stringify(reqs));
  } catch {
    // ignore
  }
}

export function getLastAffiliateSubmission(): SavedAffiliateSubmission | null {
  try {
    const raw = localStorage.getItem(MY_AFFILIATE_SUBMISSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.desiredCode === 'string') {
      return parsed as SavedAffiliateSubmission;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLastAffiliateSubmission(sub: SavedAffiliateSubmission | null): void {
  try {
    if (sub) {
      localStorage.setItem(MY_AFFILIATE_SUBMISSION_KEY, JSON.stringify(sub));
    } else {
      localStorage.removeItem(MY_AFFILIATE_SUBMISSION_KEY);
    }
  } catch {
    // ignore
  }
}

export function getEffectiveGames(
  baseGames: MiniGame[],
  overrides?: GameOverrideItem[]
): MiniGame[] {
  if (!overrides || overrides.length === 0) return baseGames;

  const overrideMap = new Map<string, GameOverrideItem>();
  for (const ov of overrides) {
    if (ov && ov.id) overrideMap.set(ov.id, ov);
  }

  const merged: { game: MiniGame; order: number }[] = [];

  baseGames.forEach((base, idx) => {
    const ov = overrideMap.get(base.id);
    if (ov?.deleted) return;
    const game: MiniGame = ov
      ? {
          ...base,
          title: ov.title ?? base.title,
          category: ov.category ?? base.category,
          categoryLabel: ov.categoryLabel ?? base.categoryLabel,
          image: ov.image || base.image,
          badge: ov.badge !== undefined ? ov.badge : base.badge,
          multiplier:
            typeof ov.multiplier === 'number' && ov.multiplier > 0
              ? ov.multiplier
              : base.multiplier,
          minEntryFee:
            typeof ov.minEntryFee === 'number' && ov.minEntryFee >= 1
              ? ov.minEntryFee
              : base.minEntryFee,
          description: ov.description ?? base.description,
          isHidden: ov.isHidden !== undefined ? ov.isHidden : base.isHidden,
          isLiveBetting:
            ov.isLiveBetting !== undefined ? ov.isLiveBetting : base.isLiveBetting,
        }
      : base;
    merged.push({ game, order: typeof ov?.order === 'number' ? ov.order : idx });
  });

  const baseIds = new Set(baseGames.map((g) => g.id));
  overrides.forEach((ov, idx) => {
    if (!ov || !ov.id || ov.deleted || baseIds.has(ov.id)) return;
    merged.push({
      game: {
        id: ov.id,
        title: ov.title || 'নতুন গেম',
        category: ov.category || 'arcade',
        categoryLabel: ov.categoryLabel || 'আর্কেড গেম',
        image: ov.image || baseGames[0]?.image || '',
        badge: ov.badge || 'নতুন',
        multiplier:
          typeof ov.multiplier === 'number' && ov.multiplier > 0 ? ov.multiplier : 2,
        minEntryFee:
          typeof ov.minEntryFee === 'number' && ov.minEntryFee >= 1 ? ov.minEntryFee : 10,
        description: ov.description || 'দক্ষতাভিত্তিক আকর্ষণীয় গেম খেলে পুরস্কার জিতুন!',
        rules: ['গেমে অংশগ্রহণ করে লক্ষ্য অর্জন করুন ও ২x পুরস্কার জিতুন।'],
        isHidden: Boolean(ov.isHidden),
        isLiveBetting: Boolean(ov.isLiveBetting),
      },
      order: typeof ov.order === 'number' ? ov.order : baseGames.length + idx,
    });
  });

  merged.sort((a, b) => a.order - b.order);
  return merged.map((m) => m.game);
}

