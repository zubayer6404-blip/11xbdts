const RESERVED_SHORT_PATHS = new Set([
  'quiz',
  'more-games',
  'login',
  'deposit',
  'withdraw',
  'promotions',
  'support',
  'profile',
  'register',
  'admin',
  'vip-club',
  'game',
  'api',
  'assets',
  'favicon',
  'robots',
  'sitemap',
  'manifest',
]);

export function getShortReferralOrigin(): string {
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return '';
}

export function getShortReferralHost(): string {
  return getShortReferralOrigin().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export function buildShortReferralUrl(code: string): string {
  const clean = code.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!clean) return getShortReferralOrigin();
  return `${getShortReferralOrigin()}/${encodeURIComponent(clean)}`;
}

export function buildShortReferralDisplay(code: string): string {
  const clean = code.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!clean) return getShortReferralHost();
  return `${getShortReferralHost()}/${clean}`;
}

export function extractReferralCodeFromPath(pathname: string): string {
  const clean = pathname.replace(/^\/+|\/+$/g, '');
  if (!clean || clean.includes('/')) return '';
  if (!/^[a-zA-Z0-9_-]{2,32}$/.test(clean)) return '';
  if (RESERVED_SHORT_PATHS.has(clean.toLowerCase())) return '';
  return clean.toUpperCase();
}

export function readReferralCodeFromLocation(): string {
  if (typeof window === 'undefined') return '';
  const queryRef = (new URLSearchParams(window.location.search).get('ref') || '')
    .trim()
    .toUpperCase();
  if (queryRef) return queryRef;
  return extractReferralCodeFromPath(window.location.pathname);
}
