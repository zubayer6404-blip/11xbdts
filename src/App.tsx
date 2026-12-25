import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { AlertTriangle, ArrowLeft, ChevronDown, ExternalLink, Gamepad2, HelpCircle } from 'lucide-react';
import {
  UserProfile,
  Transaction,
  PaymentMethod,
  MiniGame,
  ActiveTab,
  SiteSettings,
} from './types';
import {
  getStoredUser,
  saveUser,
  syncAccountProfile,
  getStoredTransactions,
  saveTransactions,
  getStoredSoundPreference,
  getSavedLoginCredentials,
  saveLoginCredentials,
  promptBrowserSaveAccount,
  getStoredSiteSettings,
  saveSiteSettings,
  getEffectiveGames,
  getLastSubmittedRequestAmount,
  saveLastSubmittedRequestAmount,
  resolveMoreGamesUrl,
} from './utils/storage';
import { auth, ADMIN_EMAIL } from './firebase';
import {
  recordGameUpdateInFirestore,
  submitDepositInFirestore,
  submitWithdrawalInFirestore,
  subscribePlayerCloudState,
  fetchPlayerProfileFromFirestore,
  fetchTransactionsByIdsFromFirestore,
  subscribeSiteSettings,
  adminLoadSecretsFromFirestore,
} from './services/firestoreSync';
import { setMuted } from './utils/audio';
import {
  sendAdminAlert,
  getNotificationStatus,
  syncTelegramConfigToServer,
} from './utils/notify';
import {
  extractReferralCodeFromPath,
  readReferralCodeFromLocation,
} from './utils/referralUrl';
import { resolveEffectiveWinRate, setRuntimeEffectiveWinRate } from './utils/winRate';
import { MINI_GAMES } from './data/gamesData';
import { Header } from './components/Header';
import { LiveTicker } from './components/LiveTicker';
import { HeroBanner } from './components/HeroBanner';
import { GameCard } from './components/GameCard';
import { BottomNav } from './components/BottomNav';
import { Footer } from './components/Footer';
import { SavePasswordPopup } from './components/SavePasswordPopup';
import { GameProviders } from './components/GameProviders';
import { useLanguage, getLocalizedGame } from './i18n/LanguageContext';

const GamePlayModal = lazy(() =>
  import('./components/GamePlayModal').then((m) => ({ default: m.GamePlayModal }))
);
const CashierPage = lazy(() =>
  import('./components/CashierPage').then((m) => ({ default: m.CashierPage }))
);
const PromotionsView = lazy(() =>
  import('./components/PromotionsView').then((m) => ({ default: m.PromotionsView }))
);
const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const ModeratorPanel = lazy(() =>
  import('./components/ModeratorPanel').then((m) => ({ default: m.ModeratorPanel }))
);
const SupportPage = lazy(() =>
  import('./components/SupportPage').then((m) => ({ default: m.SupportPage }))
);
const LoginPage = lazy(() =>
  import('./components/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const RegisterPage = lazy(() =>
  import('./components/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const ExternalPortalView = lazy(() =>
  import('./components/ExternalPortalView').then((m) => ({ default: m.ExternalPortalView }))
);

const RouteLoadingFallback: React.FC<{ isEn: boolean }> = ({ isEn }) => (
  <div className="min-h-[45vh] flex flex-col items-center justify-center gap-3 text-slate-300">
    <div className="w-9 h-9 rounded-full border-2 border-amber-400/25 border-t-amber-400 animate-spin" />
    <span className="text-xs font-bold tracking-wide text-slate-400">
      {isEn ? 'Loading...' : 'লোড হচ্ছে...'}
    </span>
  </div>
);

const VIP_SESSION_KEY = 'pp_vip_unlocked';

const TAB_PATHS: Partial<Record<ActiveTab, string>> = {
  home: '/',
  quiz: '/quiz',
  'more-games': '/more-games',
  login: '/login',
  deposit: '/deposit',
  withdraw: '/withdraw',
  promotions: '/promotions',
  support: '/support',
  profile: '/profile',
  register: '/register',
  admin: '/admin',
  moderator: '/moderator',
  'vip-club': '/vip-club',
};

const TAB_TITLES: Partial<Record<ActiveTab, string>> = {
  home: '11xbdts - ক্যাজুয়াল মোবাইল গেমস ও সাধারণ জ্ঞান কুইজ',
  quiz: 'সাধারণ জ্ঞান কুইজ - 11xbdts',
  'more-games': 'আরো গেমস - 11xbdts',
  login: 'অ্যাকাউন্ট লগইন - 11xbdts',
  deposit: 'ওয়ালেট টপ-আপ - 11xbdts',
  withdraw: 'টাকা উত্তোলন - 11xbdts',
  promotions: 'বোনাস ও অফার - 11xbdts',
  support: '২৪/৭ সাপোর্ট - 11xbdts',
  profile: 'আমার প্রোফাইল - 11xbdts',
  register: 'নতুন একাউন্ট খুলুন - 11xbdts',
  admin: 'অ্যাডমিন প্যানেল - 11xbdts',
  moderator: 'মডারেটর প্যানেল - 11xbdts',
  'vip-club': 'VIP স্পেশাল জোন - 11xbdts',
  game: 'গেম প্লে - 11xbdts',
};

function parseRoute(pathname: string): {
  tab: ActiveTab;
  gameId: string | null;
  refCode: string;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean.startsWith('/game/')) {
    const gameId = decodeURIComponent(clean.slice('/game/'.length));
    return { tab: gameId ? 'game' : 'home', gameId: gameId || null, refCode: '' };
  }
  const matched = (Object.entries(TAB_PATHS) as [ActiveTab, string][]).find(
    ([, path]) => path === clean
  );
  if (matched) {
    return { tab: matched[0], gameId: null, refCode: '' };
  }
  const shortRef = extractReferralCodeFromPath(clean);
  if (shortRef) {
    return { tab: 'register', gameId: null, refCode: shortRef };
  }
  return { tab: 'home', gameId: null, refCode: '' };
}

function getPathForTab(tab: ActiveTab): string {
  return TAB_PATHS[tab] || '/';
}

function readInitialVipState(): boolean {
  if (typeof window === 'undefined') return false;
  const route = parseRoute(window.location.pathname);
  const foundGame = route.gameId ? MINI_GAMES.find((g) => g.id === route.gameId) : null;
  if (route.tab === 'vip-club' || route.tab === 'more-games' || foundGame?.isHidden) {
    try {
      sessionStorage.setItem(VIP_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    return true;
  }
  try {
    return sessionStorage.getItem(VIP_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function mergeTransactionsList(
  prev: Transaction[],
  incoming: Transaction[]
): Transaction[] {
  if (incoming.length === 0) return prev;
  const incomingMap = new Map<string, Transaction>();
  for (const tx of incoming) {
    incomingMap.set(tx.id, tx);
  }
  const updatedExisting = prev.map((t) => {
    const upd = incomingMap.get(t.id);
    if (!upd) return t;
    incomingMap.delete(t.id);
    return {
      ...t,
      ...upd,
      title: upd.title || t.title,
    };
  });
  const brandNew = Array.from(incomingMap.values());
  return [...brandNew, ...updatedExisting].slice(0, 120);
}

export default function App() {
  const { lang, isEn } = useLanguage();
  const [user, setUser] = useState<UserProfile | null>(() => getStoredUser());
  const [transactions, setTransactions] = useState<Transaction[]>(() => getStoredTransactions());
  const [roundsPlayed, setRoundsPlayed] = useState<number>(0);
  const [vipUnlocked, setVipUnlocked] = useState<boolean>(() => readInitialVipState());

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (typeof window === 'undefined') return 'home';
    try {
      const hasSessionFlag =
        window.sessionStorage.getItem('11xbdts_admin_redirect_return_v1') === '1';
      let hasRecentLocalFlag = false;
      const localTsRaw = window.localStorage.getItem('11xbdts_admin_redirect_return_v1');
      if (localTsRaw) {
        const ts = Number(localTsRaw);
        if (Number.isFinite(ts) && Date.now() - ts < 5 * 60_000) {
          hasRecentLocalFlag = true;
        } else {
          window.localStorage.removeItem('11xbdts_admin_redirect_return_v1');
        }
      }
      if (hasSessionFlag || hasRecentLocalFlag) {
        if (window.location.pathname !== '/admin') {
          window.history.replaceState(null, '', '/admin');
        }
        return 'admin';
      }
    } catch {
      // ignore storage restrictions
    }
    const parsed = parseRoute(window.location.pathname);
    if (parsed.tab === 'game' && parsed.gameId) {
      const initialGames = getEffectiveGames(MINI_GAMES, getStoredSiteSettings().gameOverrides);
      const found = initialGames.find((g) => g.id === parsed.gameId);
      if (found) return 'game';
      return 'home';
    }
    return parsed.tab;
  });

  const [activeGame, setActiveGame] = useState<MiniGame | null>(() => {
    if (typeof window === 'undefined') return null;
    const { gameId } = parseRoute(window.location.pathname);
    if (!gameId) return null;
    const initialGames = getEffectiveGames(MINI_GAMES, getStoredSiteSettings().gameOverrides);
    return initialGames.find((g) => g.id === gameId) || null;
  });
  const [initialRefCode, setInitialRefCode] = useState<string>(() =>
    readReferralCodeFromLocation()
  );

  const lastNonGameTabRef = useRef<ActiveTab>('home');
  const pendingReturnGameRef = useRef<MiniGame | null>(null);
  const userRef = useRef<UserProfile | null>(user);
  userRef.current = user;
  const depositLockRef = useRef<boolean>(false);
  const withdrawLockRef = useRef<boolean>(false);

  const [pendingSaveCreds, setPendingSaveCreds] = useState<{
    identifier: string;
    password: string;
    displayName?: string;
  } | null>(null);

  const [soundEnabled] = useState(() => getStoredSoundPreference());
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => getStoredSiteSettings());
  const siteSettingsRef = useRef<SiteSettings>(siteSettings);
  siteSettingsRef.current = siteSettings;
  const effectiveGames = React.useMemo(
    () => getEffectiveGames(MINI_GAMES, siteSettings.gameOverrides),
    [siteSettings.gameOverrides]
  );
  const effectiveGamesRef = useRef<MiniGame[]>(effectiveGames);
  effectiveGamesRef.current = effectiveGames;
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [sessionNotice, setSessionNotice] = useState<string>('');
  const [showMoreGamesWarning, setShowMoreGamesWarning] = useState<boolean>(false);

  const safeMoreGamesUrl = React.useMemo(
    () => resolveMoreGamesUrl(siteSettings.mainSiteUrl),
    [siteSettings.mainSiteUrl]
  );

  useEffect(() => {
    if (!showMoreGamesWarning) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMoreGamesWarning(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showMoreGamesWarning]);

  const persistVipState = (next: boolean) => {
    setVipUnlocked(next);
    try {
      if (next) {
        sessionStorage.setItem(VIP_SESSION_KEY, '1');
      } else {
        sessionStorage.removeItem(VIP_SESSION_KEY);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = subscribeSiteSettings((next) => {
      setSiteSettings(next);
      saveSiteSettings(next);
    });
    return () => unsub();
  }, []);

  const tgAutoSyncLastCheckRef = useRef<number>(0);
  const tgAutoSyncInFlightRef = useRef<boolean>(false);

  useEffect(() => {
    const isVerifiedAdmin =
      authReady &&
      !!firebaseUser &&
      firebaseUser.emailVerified === true &&
      firebaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
    if (!isVerifiedAdmin || !firebaseUser) return;

    let cancelled = false;
    const ensureServerTelegramSynced = async (force = false) => {
      const now = Date.now();
      if (tgAutoSyncInFlightRef.current) return;
      if (!force && now - tgAutoSyncLastCheckRef.current < 60_000) return;
      tgAutoSyncInFlightRef.current = true;
      tgAutoSyncLastCheckRef.current = now;
      try {
        const status = await getNotificationStatus();
        if (
          cancelled ||
          (status.telegramConfigured &&
            status.telegramSource === 'env' &&
            !status.lastTelegramError)
        ) {
          return;
        }
        const sec = await adminLoadSecretsFromFirestore();
        if (cancelled) return;
        const token = (sec.notifyTelegramBotToken || '').trim();
        const chatId = (sec.notifyTelegramChatId || '').trim();
        if (!token || !chatId) return;
        const idToken = await firebaseUser.getIdToken().catch(() => '');
        if (!idToken || cancelled) return;
        await syncTelegramConfigToServer({
          idToken,
          token,
          chatId,
          enabled: siteSettings.notifyTelegramEnabled !== false,
        });
      } catch {
        // Non-blocking auto-sync
      } finally {
        tgAutoSyncInFlightRef.current = false;
      }
    };

    void ensureServerTelegramSynced(true);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void ensureServerTelegramSynced(false);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [authReady, firebaseUser, siteSettings.notifyTelegramEnabled]);

  useEffect(() => {
    setMuted(!soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    saveUser(user);
    syncAccountProfile(user);
  }, [user]);

  useEffect(() => {
    saveTransactions(transactions);
  }, [transactions]);

  const pendingTxKey = user
    ? transactions
        .filter((t) => t.userId === user.id && t.status === 'PENDING')
        .map((t) => t.id)
        .join(',')
    : '';

  useEffect(() => {
    const effective = resolveEffectiveWinRate(user?.customWinRate ?? null, siteSettings);
    setRuntimeEffectiveWinRate(effective);
  }, [user?.customWinRate, siteSettings.globalWinRateEnabled, siteSettings.globalWinRatePercent]);

  useEffect(() => {
    if (!user) return;
    const pendingIds = pendingTxKey ? pendingTxKey.split(',') : [];
    const unsub = subscribePlayerCloudState(
      user.id,
      pendingIds,
      (cloud) => {
        if (!cloud.exists) {
          saveUser(null);
          setUser(null);
          persistVipState(false);
          setSessionNotice(
            isEn
              ? 'This account is no longer available. Please contact support.'
              : 'এই অ্যাকাউন্টটি আর সক্রিয় নেই। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।'
          );
          navigateTo('login');
          return;
        }
        if (cloud.suspended) {
          saveUser(null);
          setUser(null);
          persistVipState(false);
          setSessionNotice(
            isEn
              ? 'Your account has been temporarily suspended by admin. Please contact support.'
              : 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।'
          );
          navigateTo('login');
          return;
        }
        setUser((prev) => {
          if (!prev || prev.id !== user.id) return prev;
          const nextCustomWr =
            typeof cloud.customWinRate === 'number' ? cloud.customWinRate : null;
          const prevCustomWr =
            typeof prev.customWinRate === 'number' ? prev.customWinRate : null;
          if (
            prev.balance === cloud.balance &&
            prev.totalEarnings === cloud.totalEarnings &&
            prevCustomWr === nextCustomWr &&
            Boolean(prev.suspended) === Boolean(cloud.suspended)
          ) {
            return prev;
          }
          return {
            ...prev,
            balance: cloud.balance,
            totalEarnings: Math.max(prev.totalEarnings, cloud.totalEarnings),
            customWinRate: nextCustomWr,
            suspended: false,
          };
        });
      },
      (cloudTx) => {
        setTransactions((prev) => mergeTransactionsList(prev, [cloudTx]));
      }
    );
    return () => unsub();
  }, [user?.id, pendingTxKey]);

  useEffect(() => {
    if (activeGame) {
      document.title = `${getLocalizedGame(activeGame, lang).title} - 11xbdts`;
    } else if (isEn) {
      const EN_TITLES: Partial<Record<ActiveTab, string>> = {
        home: '11xbdts - Casual Mobile Games & Trivia Quiz',
        quiz: 'General Knowledge Quiz - 11xbdts',
        'more-games': 'More Games - 11xbdts',
        login: 'Member Login - 11xbdts',
        deposit: 'Wallet Deposit - 11xbdts',
        withdraw: 'Withdraw Funds - 11xbdts',
        promotions: 'Bonuses & Offers - 11xbdts',
        support: '24/7 Customer Support - 11xbdts',
        profile: 'My Profile - 11xbdts',
        register: 'Create Account - 11xbdts',
        admin: 'Admin Panel - 11xbdts',
        moderator: 'Moderator Panel - 11xbdts',
        'vip-club': 'VIP Special Zone - 11xbdts',
        game: 'Game Play - 11xbdts',
      };
      document.title = EN_TITLES[activeTab] || '11xbdts';
    } else {
      document.title = TAB_TITLES[activeTab] || '11xbdts';
    }
  }, [activeTab, activeGame, lang, isEn]);

  const navigateTo = React.useCallback((tab: ActiveTab, replace = false) => {
    const normalizedTab: ActiveTab = tab === 'game' ? 'home' : tab;
    if (normalizedTab === 'vip-club' || normalizedTab === 'more-games') {
      persistVipState(true);
    }
    if (normalizedTab !== 'login' && normalizedTab !== 'register') {
      pendingReturnGameRef.current = null;
    }
    lastNonGameTabRef.current = normalizedTab;
    setActiveGame(null);
    setActiveTab(normalizedTab);
    const targetPath = getPathForTab(normalizedTab);
    if (window.location.pathname !== targetPath) {
      if (replace) {
        window.history.replaceState({ tab: normalizedTab }, '', targetPath);
      } else {
        window.history.pushState({ tab: normalizedTab }, '', targetPath);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const { tab, gameId, refCode } = parseRoute(window.location.pathname);
      if (refCode) {
        setInitialRefCode(refCode);
      } else {
        const queryRef = (new URLSearchParams(window.location.search).get('ref') || '')
          .trim()
          .toUpperCase();
        if (queryRef) setInitialRefCode(queryRef);
      }
      if (tab === 'vip-club' || tab === 'more-games') {
        persistVipState(true);
      }
      if (gameId) {
        const found = effectiveGamesRef.current.find((g) => g.id === gameId) || null;
        if (found) {
          if (found.isHidden) persistVipState(true);
          setActiveGame(found);
          setActiveTab('game');
          return;
        }
      }
      setActiveGame(null);
      const nextTab = tab === 'game' ? 'home' : tab;
      setActiveTab(nextTab);
      lastNonGameTabRef.current = nextTab;
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleOpenAuthModal = (mode: 'login' | 'register' = 'login') => {
    navigateTo(mode === 'register' ? 'register' : 'login');
  };

  const openGameRoute = (selected: MiniGame) => {
    if (selected.isHidden && !vipUnlocked && activeTab !== 'more-games' && activeTab !== 'vip-club') {
      return;
    }
    if (selected.isHidden) {
      persistVipState(true);
    }
    if (activeTab !== 'game' && activeTab !== 'login' && activeTab !== 'register') {
      lastNonGameTabRef.current = activeTab;
    }
    setActiveGame(selected);
    setActiveTab('game');
    const gamePath = `/game/${encodeURIComponent(selected.id)}`;
    if (window.location.pathname !== gamePath) {
      window.history.pushState({ tab: 'game', gameId: selected.id }, '', gamePath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeGameRoute = () => {
    setActiveGame(null);
    const backTab =
      lastNonGameTabRef.current === 'game' ||
      lastNonGameTabRef.current === 'login' ||
      lastNonGameTabRef.current === 'register'
        ? 'home'
        : lastNonGameTabRef.current;
    navigateTo(backTab);
  };

  const handleSecretToggleVip = () => {
    const next = !vipUnlocked;
    persistVipState(next);
    if (next) {
      navigateTo('more-games');
    } else {
      if (activeTab === 'vip-club' || activeTab === 'more-games') {
        navigateTo('home');
      }
    }
  };

  const handleUpdateBalance = (
    delta: number,
    reason: string,
    type:
      | 'GAME_WIN'
      | 'GAME_LOSS'
      | 'GAME_ENTRY'
      | 'BET_WON'
      | 'BET_CASHOUT'
      | 'QUIZ_WIN'
      | 'QUIZ_LOSS'
  ) => {
    const curUser = userRef.current;
    if (!curUser || curUser.suspended) return;

    const nowStr = new Date().toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const txDate = `আজ, ${nowStr}`;
    const txId = 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);

    const isWin =
      type === 'GAME_WIN' ||
      type === 'BET_WON' ||
      type === 'BET_CASHOUT' ||
      type === 'QUIZ_WIN';
    const isLoss = type === 'GAME_LOSS' || type === 'QUIZ_LOSS';
    const isEntry = type === 'GAME_ENTRY';
    const txType = type === 'QUIZ_LOSS' ? 'GAME_LOSS' : type;

    const effectiveAmount = isLoss
      ? Math.round(Math.min(Math.max(0, Math.abs(delta)), curUser.balance, 10) * 100) / 100
      : isEntry
        ? Math.round(Math.max(0, Math.abs(delta)) * 100) / 100
        : Math.round(Math.max(0, delta) * 100) / 100;

    const effectiveDelta = isEntry || isLoss ? -effectiveAmount : effectiveAmount;

    setUser((prev) => {
      if (!prev || prev.id !== curUser.id) return prev;
      const clampedLossAmt = isLoss
        ? Math.round(Math.min(Math.max(0, Math.abs(delta)), prev.balance, 10) * 100) / 100
        : effectiveAmount;
      const appliedDelta = isEntry
        ? -effectiveAmount
        : isLoss
          ? -clampedLossAmt
          : effectiveAmount;
      return {
        ...prev,
        balance: Math.max(0, Math.round((prev.balance + appliedDelta) * 100) / 100),
        totalEarnings:
          isWin && effectiveAmount > 0
            ? Math.round((prev.totalEarnings + effectiveAmount) * 100) / 100
            : prev.totalEarnings,
        totalBetsCount:
          isEntry || type === 'QUIZ_WIN' || type === 'QUIZ_LOSS'
            ? prev.totalBetsCount + 1
            : prev.totalBetsCount,
        winsCount: isWin && effectiveAmount > 0 ? prev.winsCount + 1 : prev.winsCount,
        lossCount: isLoss ? prev.lossCount + 1 : prev.lossCount,
      };
    });

    if (effectiveDelta !== 0 || isLoss) {
      const newTx: Transaction = {
        id: txId,
        userId: curUser.id,
        type: txType,
        title: reason,
        amount: effectiveAmount,
        status: 'COMPLETED',
        date: txDate,
      };
      setTransactions((prev) => [newTx, ...prev].slice(0, 60));
    }

    if (isWin && effectiveAmount <= 0) return;

    recordGameUpdateInFirestore(curUser.id, {
      txId,
      type: txType,
      title: reason,
      amount: effectiveAmount,
      date: txDate,
      incrementBetCount: isEntry || type === 'QUIZ_WIN' || type === 'QUIZ_LOSS',
    })
      .then((res) => {
        if (res.synced) {
          setUser((prev) =>
            prev && prev.id === curUser.id
              ? {
                  ...prev,
                  balance: res.balance,
                  totalEarnings: Math.max(prev.totalEarnings, res.totalEarnings),
                }
              : prev
          );
        } else if (res.reason === 'INSUFFICIENT' && typeof res.balance === 'number') {
          setUser((prev) =>
            prev && prev.id === curUser.id ? { ...prev, balance: res.balance! } : prev
          );
        }
      })
      .catch(() => {});
  };

  const handleDepositSubmit = async (
    amount: number,
    method: PaymentMethod,
    senderPhone: string,
    trxId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const curUser = userRef.current;
    if (!curUser) {
      return {
        ok: false,
        error: isEn ? 'Please login first.' : 'অনুগ্রহ করে প্রথমে লগইন করুন।',
      };
    }
    if (curUser.suspended) {
      return {
        ok: false,
        error: isEn
          ? 'Your account has been temporarily suspended by admin. Please contact support.'
          : 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।',
      };
    }
    if (depositLockRef.current) {
      return {
        ok: false,
        error: isEn
          ? 'A deposit request is already being processed. Please wait.'
          : 'একটি ডিপোজিট রিকোয়েস্ট প্রসেস হচ্ছে, একটু অপেক্ষা করুন।',
      };
    }

    const cleanAmount = Math.round(amount * 100) / 100;
    const prevDepositAmount =
      transactions.find(
        (t) =>
          t.userId === curUser.id && t.type === 'DEPOSIT' && !t.id.startsWith('dep_adm_')
      )?.amount ?? getLastSubmittedRequestAmount(curUser.id, 'DEPOSIT');
    if (
      prevDepositAmount !== null &&
      Math.round(prevDepositAmount * 100) === Math.round(cleanAmount * 100)
    ) {
      const altA = Math.round(cleanAmount) + 1;
      const altB = Math.round(cleanAmount) + 10;
      return {
        ok: false,
        error: isEn
          ? `You cannot send two consecutive deposit requests with the exact same amount (৳${Math.round(cleanAmount)}). Please try a different amount (e.g. ৳${altA} or ৳${altB}).`
          : `পরপর দুইবার একই পরিমাণ (৳${Math.round(cleanAmount)}) ডিপোজিট রিকোয়েস্ট পাঠানো যাবে না! অনুগ্রহ করে ভিন্ন পরিমাণ (যেমন: ৳${altA} বা ৳${altB}) দিয়ে চেষ্টা করুন।`,
      };
    }

    const cleanTrxId = trxId.trim();
    if (cleanTrxId) {
      const isDuplicateTrx = transactions.some(
        (t) => t.type === 'DEPOSIT' && t.trxId && t.trxId.trim().toLowerCase() === cleanTrxId.toLowerCase()
      );
      if (isDuplicateTrx) {
        return {
          ok: false,
          error: isEn
            ? 'A request with this TrxID has already been submitted!'
            : 'এই ট্রানজেকশন আইডি (TrxID) দিয়ে আগেই রিকোয়েস্ট পাঠানো হয়েছে!',
        };
      }
    }

    depositLockRef.current = true;
    try {
      const nowStr = new Date().toLocaleTimeString(isEn ? 'en-US' : 'bn-BD', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const newTx: Transaction = {
        id: 'dep_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        userId: curUser.id,
        type: 'DEPOSIT',
        title: isEn ? `${method} Deposit Request` : `${method} ডিপোজিট রিকোয়েস্ট`,
        amount: cleanAmount,
        method,
        senderPhone,
        ...(cleanTrxId ? { trxId: cleanTrxId } : {}),
        status: 'PENDING',
        date: isEn ? `Today, ${nowStr}` : `আজ, ${nowStr}`,
      };
      const cloudRes = await submitDepositInFirestore(curUser.id, newTx, curUser.name);
      if (!cloudRes.ok) {
        return { ok: false, error: cloudRes.error };
      }
      saveLastSubmittedRequestAmount(curUser.id, 'DEPOSIT', cleanAmount);
      setTransactions((prev) => [newTx, ...prev]);
      sendAdminAlert(siteSettingsRef.current, {
        type: 'DEPOSIT',
        eventId: newTx.id,
        username: curUser.name,
        amount: newTx.amount,
        method,
        senderPhone,
        trxId: cleanTrxId || undefined,
      });
      return { ok: true };
    } finally {
      depositLockRef.current = false;
    }
  };

  const handleWithdrawSubmit = async (
    amount: number,
    method: PaymentMethod,
    receiverPhone: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const curUser = userRef.current;
    if (!curUser) {
      return {
        ok: false,
        error: isEn ? 'Please login first.' : 'অনুগ্রহ করে প্রথমে লগইন করুন।',
      };
    }
    if (curUser.suspended) {
      return {
        ok: false,
        error: isEn
          ? 'Your account has been temporarily suspended by admin. Please contact support.'
          : 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।',
      };
    }
    if (withdrawLockRef.current) {
      return {
        ok: false,
        error: isEn
          ? 'A withdrawal request is already being processed. Please wait.'
          : 'একটি উইথড্র আবেদন প্রসেস হচ্ছে, একটু অপেক্ষা করুন।',
      };
    }

    const cleanAmount = Math.round(amount * 100) / 100;
    const prevWithdrawAmount =
      transactions.find(
        (t) =>
          t.userId === curUser.id && t.type === 'WITHDRAW' && !t.id.startsWith('wd_adm_')
      )?.amount ?? getLastSubmittedRequestAmount(curUser.id, 'WITHDRAW');
    if (
      prevWithdrawAmount !== null &&
      Math.round(prevWithdrawAmount * 100) === Math.round(cleanAmount * 100)
    ) {
      const altA = Math.round(cleanAmount) + 1;
      const altB = Math.round(cleanAmount) + 10;
      return {
        ok: false,
        error: isEn
          ? `You cannot send two consecutive withdrawal requests with the exact same amount (৳${Math.round(cleanAmount)}). Please try a different amount (e.g. ৳${altA} or ৳${altB}).`
          : `পরপর দুইবার একই পরিমাণ (৳${Math.round(cleanAmount)}) উইথড্র রিকোয়েস্ট পাঠানো যাবে না! অনুগ্রহ করে ভিন্ন পরিমাণ (যেমন: ৳${altA} বা ৳${altB}) দিয়ে চেষ্টা করুন।`,
      };
    }
    if (curUser.balance < cleanAmount) {
      return {
        ok: false,
        error: isEn
          ? `Your current balance is ৳${curUser.balance.toFixed(0)} — cannot withdraw more than available balance.`
          : `আপনার বর্তমান ব্যালেন্স ৳${curUser.balance.toFixed(0)} — এর বেশি উত্তোলন করা যাবে না।`,
      };
    }

    withdrawLockRef.current = true;
    try {
      const nowStr = new Date().toLocaleTimeString(isEn ? 'en-US' : 'bn-BD', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const newTx: Transaction = {
        id: 'wd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        userId: curUser.id,
        type: 'WITHDRAW',
        title: isEn ? `${method} Withdraw Request` : `${method} উইথড্র আবেদন`,
        amount: cleanAmount,
        method,
        receiverPhone,
        status: 'PENDING',
        date: isEn ? `Today, ${nowStr}` : `আজ, ${nowStr}`,
      };
      const cloudRes = await submitWithdrawalInFirestore(curUser.id, newTx, curUser.name);
      if (!cloudRes.ok) {
        if (typeof cloudRes.balance === 'number') {
          setUser((prev) =>
            prev && prev.id === curUser.id ? { ...prev, balance: cloudRes.balance! } : prev
          );
        }
        return {
          ok: false,
          error:
            cloudRes.error ||
            (isEn
              ? 'Withdrawal request failed. Please try again.'
              : 'উইথড্র আবেদন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।'),
        };
      }

      saveLastSubmittedRequestAmount(curUser.id, 'WITHDRAW', cleanAmount);
      setUser((prev) =>
        prev && prev.id === curUser.id ? { ...prev, balance: cloudRes.balance } : prev
      );
      setTransactions((prev) => [newTx, ...prev]);
      sendAdminAlert(siteSettingsRef.current, {
        type: 'WITHDRAW',
        eventId: newTx.id,
        username: curUser.name,
        amount: newTx.amount,
        method,
        receiverPhone,
      });
      return { ok: true };
    } finally {
      withdrawLockRef.current = false;
    }
  };

  const publicCasualGames = effectiveGames.filter(
    (g) => g.category !== 'quiz' && !g.isHidden
  );
  const hiddenVipGames = effectiveGames.filter((g) => g.isHidden);

  return (
    <div className="min-h-screen bg-[#0A0E17] bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.08)_0%,_transparent_58%)] text-slate-100 flex flex-col font-['Hind_Siliguri',sans-serif]">
      {/* 1. Header (Hidden on dedicated Moderator Panel) */}
      {activeTab !== 'moderator' && (
        <Header
          user={user}
          activeTab={activeTab}
          siteName={siteSettings.siteName}
          siteLogoUrl={siteSettings.siteLogoUrl}
          onNavigate={navigateTo}
          onOpenAuth={handleOpenAuthModal}
          onOpenProfile={() => navigateTo('profile')}
          onGoHome={() => navigateTo('home')}
          onSecretToggleVip={handleSecretToggleVip}
          onLogout={() => {
            setUser(null);
            saveUser(null);
            setActiveGame(null);
            setPendingSaveCreds(null);
            persistVipState(false);
            navigateTo('home');
          }}
        />
      )}

      {/* 2. Live Ticker (Hidden while inside a game, live portal, or moderator panel) */}
      {activeTab !== 'game' && activeTab !== 'more-games' && activeTab !== 'vip-club' && activeTab !== 'moderator' && (
        <LiveTicker
          newsEnabled={siteSettings.newsEnabled}
          announcementText={siteSettings.announcementText}
        />
      )}

      {/* 3. Main Multi-Page Content */}
      <main
        className={
          activeTab === 'more-games' || activeTab === 'vip-club' || activeTab === 'moderator'
            ? 'flex-1 w-full pb-6'
            : `flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-5 ${
                activeTab === 'home' ? 'pb-4 lg:pb-6' : 'pb-20 lg:pb-8'
              }`
        }
      >
        {sessionNotice && (
          <div className="max-w-xl mx-auto rounded-2xl bg-rose-950/85 border border-rose-500/45 px-4 py-3 text-xs sm:text-sm font-bold text-rose-100 flex items-start justify-between gap-3 shadow-lg">
            <span>{sessionNotice}</span>
            <button
              type="button"
              onClick={() => setSessionNotice('')}
              className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-rose-100 text-xs font-black cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>
        )}

        {/* HOME PAGE (/) — 10 Popular Casual Games + Quiz Switcher (Hidden Games Invisible Unless Unlocked) */}
        {activeTab === 'home' && (
          <>
            <HeroBanner
              onOpenRegister={() => navigateTo('register')}
              isLoggedIn={Boolean(user)}
              heroBannerUrl={siteSettings.heroBannerUrl}
              siteName={siteSettings.siteName}
            />

            {/* Two Switcher Buttons */}
            <div className="bg-[#121826] p-1.5 rounded-2xl border border-amber-500/25 shadow-md shadow-black/25 grid grid-cols-2 gap-2 sm:w-[340px]">
              <button
                type="button"
                onClick={() => {
                  navigateTo('home');
                }}
                className="py-2.5 sm:py-3 px-4 rounded-xl text-sm sm:text-base font-black transition-all flex items-center justify-center gap-2 cursor-pointer bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] text-slate-950 shadow-sm shadow-amber-500/20"
              >
                <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>{isEn ? 'All Games' : 'সকল গেম'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  navigateTo('quiz');
                }}
                className="py-2.5 sm:py-3 px-4 rounded-xl text-sm sm:text-base font-black transition-all flex items-center justify-center gap-2 cursor-pointer bg-transparent text-slate-300 hover:bg-white/6 hover:text-amber-200"
              >
                <HelpCircle className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
                <span>{isEn ? 'Quiz' : 'কুইজ'}</span>
              </button>
            </div>

            {/* Public Casual Games Grid (10 Popular Games) */}
            <section className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {publicCasualGames.map((game) => (
                  <GameCard key={game.id} game={game} onPlay={openGameRoute} />
                ))}
              </div>

              {siteSettings.showMoreGamesButton && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreGamesWarning(true);
                    }}
                    className="px-7 py-3 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm shadow-md shadow-amber-500/20 flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
                  >
                    <Gamepad2 className="w-4 h-4" />
                    <span>{isEn ? 'More Games' : 'আরো গেম'}</span>
                    <ChevronDown className="w-4 h-4 -rotate-90" />
                  </button>
                </div>
              )}
            </section>

            {/* Major Game Providers & Studios Logo Strip Above Footer */}
            <GameProviders />
          </>
        )}

        {/* DEDICATED MORE GAMES PORTAL PAGE (/more-games & /vip-club) */}
        {(activeTab === 'more-games' || activeTab === 'vip-club') && (
          <Suspense fallback={<RouteLoadingFallback isEn={isEn} />}>
            <ExternalPortalView
              portalUrl={safeMoreGamesUrl}
              hiddenGames={hiddenVipGames}
              onPlayGame={openGameRoute}
              onBackHome={() => navigateTo('home')}
            />
          </Suspense>
        )}

        {/* DEDICATED QUIZ PAGE (/quiz) — Restored 4 Quiz Cards Grid Matching All Games Format */}
        {activeTab === 'quiz' && (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="bg-[#121826] p-1.5 rounded-2xl border border-amber-500/25 shadow-md shadow-black/25 grid grid-cols-2 gap-2 sm:w-[340px]">
                <button
                  type="button"
                  onClick={() => {
                    navigateTo('home');
                  }}
                  className="py-2.5 sm:py-3 px-4 rounded-xl text-sm sm:text-base font-black transition-all flex items-center justify-center gap-2 cursor-pointer text-slate-300 hover:bg-white/6 hover:text-amber-200"
                >
                  <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
                  <span>{isEn ? 'All Games' : 'সকল গেম'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigateTo('quiz');
                  }}
                  className="py-2.5 sm:py-3 px-4 rounded-xl text-sm sm:text-base font-black transition-all flex items-center justify-center gap-2 cursor-pointer bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] text-slate-950 shadow-sm shadow-amber-500/20"
                >
                  <HelpCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span>{isEn ? 'Quiz' : 'কুইজ'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  navigateTo('home');
                }}
                className="self-start px-3.5 py-2 rounded-xl bg-[#121826] border border-white/10 hover:border-amber-400/40 text-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4 text-amber-400" />
                <span>{isEn ? 'Back to Lobby' : 'গেম লবিতে ফিরুন'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {effectiveGames.filter((g) => g.category === 'quiz').map((game) => (
                <GameCard key={game.id} game={game} onPlay={openGameRoute} />
              ))}
            </div>
          </section>
        )}

        {/* DEDICATED DEPOSIT / WITHDRAW CASHIER PAGES (/deposit, /withdraw) */}
        {(activeTab === 'deposit' || activeTab === 'withdraw') && (
          <Suspense fallback={<RouteLoadingFallback isEn={isEn} />}>
            <CashierPage
              mode={activeTab === 'withdraw' ? 'withdraw' : 'deposit'}
              onSwitchMode={(m) => navigateTo(m)}
              user={user}
              transactions={transactions}
              siteSettings={siteSettings}
              onDepositSubmit={handleDepositSubmit}
              onWithdrawSubmit={handleWithdrawSubmit}
              onOpenAuth={() => handleOpenAuthModal('login')}
              onBackHome={() => navigateTo('home')}
            />
          </Suspense>
        )}

        {/* DEDICATED PROMOTIONS PAGE (/promotions) */}
        {activeTab === 'promotions' && (
          <Suspense fallback={<RouteLoadingFallback isEn={isEn} />}>
            <PromotionsView
              onOpenDeposit={() => navigateTo('deposit')}
              onOpenAuth={() => handleOpenAuthModal('login')}
              isLoggedIn={Boolean(user)}
              onBackHome={() => navigateTo('home')}
            />
          </Suspense>
        )}

        {/* DEDICATED SUPPORT PAGE (/support) */}
        {activeTab === 'support' && (
          <Suspense fallback={<RouteLoadingFallback isEn={isEn} />}>
            <SupportPage
              user={user}
              siteSettings={siteSettings}
              onBackHome={() => navigateTo('home')}
            />
          </Suspense>
        )}

        {/* DEDICATED GAME PAGE (/game/:id) */}
        {activeTab === 'game' && activeGame && (
          <Suspense fallback={<RouteLoadingFallback isEn={isEn} />}>
            <GamePlayModal
              game={activeGame}
              onClose={closeGameRoute}
              user={user}
              roundsPlayed={roundsPlayed}
              onStartRound={() => setRoundsPlayed((prev) => prev + 1)}
              onOpenDeposit={() => navigateTo('deposit')}
              onUpdateBalance={(delta, reason, type) =>
                handleUpdateBalance(delta, reason, type)
              }
              onOpenAuth={() => {
                pendingReturnGameRef.current = activeGame;
                navigateTo('login');
              }}
            />
          </Suspense>
        )}

        {/* DEDICATED LOGIN PAGE (/login) */}
        {activeTab === 'login' && (
          <Suspense fallback={<RouteLoadingFallback isEn={isEn} />}>
          <LoginPage
            siteName={siteSettings.siteName}
            siteLogoUrl={siteSettings.siteLogoUrl}
            onBackHome={() => navigateTo('home')}
            onGoRegister={() => navigateTo('register')}
            onLoginSuccess={async (loggedUser, submittedCreds) => {
              let finalUser = loggedUser;
              try {
                const latest = await fetchPlayerProfileFromFirestore(loggedUser.id);
                if (latest && latest.exists) {
                  if (latest.suspended) {
                    saveUser(null);
                    setUser(null);
                    persistVipState(false);
                    setSessionNotice(
                      isEn
                        ? 'Your account has been temporarily suspended by admin. Please contact support.'
                        : 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।'
                    );
                    navigateTo('login');
                    return;
                  }
                  finalUser = {
                    ...loggedUser,
                    balance: latest.balance,
                    totalEarnings: Math.max(loggedUser.totalEarnings, latest.totalEarnings),
                    suspended: false,
                  };
                  const txIds = [
                    ...(latest.recentTxIds || []),
                    ...(latest.lastTxId ? [latest.lastTxId] : []),
                  ];
                  if (txIds.length > 0) {
                    const syncedTxs = await fetchTransactionsByIdsFromFirestore(txIds);
                    if (syncedTxs.length > 0) {
                      setTransactions((prev) => mergeTransactionsList(prev, syncedTxs));
                    }
                  }
                }
              } catch {
                // fallback to returned profile
              }
              setSessionNotice('');
              saveUser(finalUser, { remember: Boolean(submittedCreds?.alreadySaved) });
              setUser(finalUser);
              if (submittedCreds && !submittedCreds.alreadySaved) {
                const existingSaved = getSavedLoginCredentials();
                if (
                  !existingSaved ||
                  existingSaved.identifier !== submittedCreds.identifier ||
                  existingSaved.password !== submittedCreds.password
                ) {
                  setPendingSaveCreds({
                    identifier: submittedCreds.identifier,
                    password: submittedCreds.password,
                    displayName: finalUser.name,
                  });
                }
              }
              const returnGame = pendingReturnGameRef.current;
              pendingReturnGameRef.current = null;
              if (returnGame) {
                openGameRoute(returnGame);
              } else {
                navigateTo('home');
              }
            }}
          />
          </Suspense>
        )}

        {/* DEDICATED REGISTRATION PAGE (/register) */}
        {activeTab === 'register' && (
          <Suspense fallback={<RouteLoadingFallback isEn={isEn} />}>
          <RegisterPage
            siteName={siteSettings.siteName}
            siteLogoUrl={siteSettings.siteLogoUrl}
            regBannerUrl={siteSettings.regBannerUrl}
            initialRefCode={initialRefCode}
            onBackHome={() => navigateTo('home')}
            onGoLogin={() => navigateTo('login')}
            onRegisterSuccess={(newUser, regPassword, bonusTx) => {
              saveUser(newUser, { remember: false });
              setUser(newUser);
              if (bonusTx) {
                setTransactions((prev) => [bonusTx, ...prev]);
              }
              sendAdminAlert(siteSettingsRef.current, {
                type: 'REGISTER',
                eventId: newUser.id,
                username: newUser.name,
                phone: newUser.phone,
                referralCode: newUser.referralCode,
                amount: bonusTx?.amount || undefined,
              });
              const existingSaved = getSavedLoginCredentials();
              if (
                !existingSaved ||
                existingSaved.identifier !== newUser.name ||
                existingSaved.password !== regPassword
              ) {
                setPendingSaveCreds({
                  identifier: newUser.name,
                  password: regPassword,
                  displayName: newUser.name,
                });
              }
              const returnGame = pendingReturnGameRef.current;
              pendingReturnGameRef.current = null;
              if (returnGame) {
                openGameRoute(returnGame);
              } else {
                navigateTo('home');
              }
            }}
            onAffiliateSubmitted={(aff) => {
              sendAdminAlert(siteSettingsRef.current, {
                type: 'AFFILIATE',
                eventId: aff.eventId,
                username: aff.applicantName,
                phone: aff.phone,
                desiredCode: aff.desiredCode,
                message: aff.promotionInfo,
              });
            }}
          />
          </Suspense>
        )}

        {/* DEDICATED PROFILE PAGE (/profile) */}
        {activeTab === 'profile' && (
          <Suspense fallback={<RouteLoadingFallback isEn={isEn} />}>
          <ProfileView
            user={user}
            transactions={transactions}
            onLogout={() => {
              setUser(null);
              saveUser(null);
              setPendingSaveCreds(null);
              persistVipState(false);
              navigateTo('home');
            }}
            onOpenAuth={() => handleOpenAuthModal('login')}
            setActiveTab={(t) => navigateTo(t)}
            onCloudSyncComplete={(balance, totalEarnings) => {
              setUser((prev) =>
                prev
                  ? {
                      ...prev,
                      balance,
                      totalEarnings: Math.max(prev.totalEarnings, totalEarnings),
                    }
                  : prev
              );
            }}
            onSyncedTransactions={(syncedTxs) => {
              setTransactions((prev) => mergeTransactionsList(prev, syncedTxs));
            }}
          />
          </Suspense>
        )}

        {/* DEDICATED ADMIN PANEL PAGE (/admin) */}
        {activeTab === 'admin' && (
          <Suspense fallback={<RouteLoadingFallback isEn={isEn} />}>
          <AdminPanel
            transactions={transactions}
            currentUserId={user?.id || null}
            firebaseUser={firebaseUser}
            authReady={authReady}
            siteSettings={siteSettings}
            onUpdateSiteSettings={(next) => {
              setSiteSettings(next);
              saveSiteSettings(next);
            }}
            onOpenVipClub={() => navigateTo('more-games')}
            onSyncCurrentUserBalance={(targetId, newBalance) => {
              setUser((prev) =>
                prev && prev.id === targetId ? { ...prev, balance: newBalance } : prev
              );
            }}
            onUpdateTransactionStatus={(txId, status, approvedAmount, newTitle) => {
              setTransactions((prev) =>
                prev.map((t) =>
                  t.id === txId
                    ? {
                        ...t,
                        status,
                        amount: approvedAmount ?? t.amount,
                        title: newTitle || t.title,
                      }
                    : t
                )
              );
            }}
            onDeleteTransaction={(txId) => {
              setTransactions((prev) => prev.filter((t) => t.id !== txId));
            }}
            onApproveDepositCredit={(txId, targetUserId, approvedAmount, newBalance, newTitle) => {
              setTransactions((prev) =>
                prev.map((t) =>
                  t.id === txId
                    ? {
                        ...t,
                        status: 'COMPLETED',
                        amount: approvedAmount,
                        title: newTitle,
                      }
                    : t
                )
              );
              setUser((prev) =>
                prev && prev.id === targetUserId ? { ...prev, balance: newBalance } : prev
              );
            }}
            onDirectTransactionApplied={(tx, newBalance) => {
              setTransactions((prev) => mergeTransactionsList(prev, [tx]));
              setUser((prev) =>
                prev && prev.id === tx.userId ? { ...prev, balance: newBalance } : prev
              );
            }}
            onBackHome={() => navigateTo('home')}
          />
          </Suspense>
        )}
        {/* DEDICATED MODERATOR PANEL PAGE (/moderator) */}
        {activeTab === 'moderator' && (
          <Suspense fallback={<RouteLoadingFallback isEn={isEn} />}>
            <ModeratorPanel
              siteName={siteSettings.siteName}
              siteLogoUrl={siteSettings.siteLogoUrl}
              onBackHome={() => navigateTo('home')}
            />
          </Suspense>
        )}
      </main>

      {/* 4. Footer (Home Page Only) */}
      {activeTab === 'home' && (
        <Footer
          siteName={siteSettings.siteName}
          siteLogoUrl={siteSettings.siteLogoUrl}
          onNavigate={navigateTo}
          onOpenSupport={() => navigateTo('support')}
          onOpenDeposit={() => navigateTo('deposit')}
          onOpenWithdraw={() => navigateTo('withdraw')}
        />
      )}

      {/* 5. Mobile Bottom Navigation (Hidden on dedicated Moderator Panel) */}
      {activeTab !== 'moderator' && (
        <BottomNav
          activeTab={activeTab}
          setActiveTab={navigateTo}
          onOpenDeposit={() => navigateTo('deposit')}
          onOpenWithdraw={() => navigateTo('withdraw')}
          onOpenSupport={() => navigateTo('support')}
        />
      )}

      {/* 6. Save Password Popup */}
      <SavePasswordPopup
        pendingCreds={pendingSaveCreds}
        onSave={() => {
          if (pendingSaveCreds) {
            saveLoginCredentials({
              identifier: pendingSaveCreds.identifier,
              password: pendingSaveCreds.password,
            });
            promptBrowserSaveAccount(
              pendingSaveCreds.identifier,
              pendingSaveCreds.password,
              pendingSaveCreds.displayName
            );
          }
          setPendingSaveCreds(null);
        }}
        onDismiss={() => setPendingSaveCreds(null)}
      />

      {/* 7. 18+ Warning Popup for More Games */}
      {showMoreGamesWarning && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="more-games-18-title"
          onClick={() => setShowMoreGamesWarning(false)}
        >
          <div
            className="w-full max-w-sm bg-[#111622] border border-amber-400/35 rounded-2xl p-6 shadow-2xl shadow-black/60 text-center space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-400">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <div className="px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-black tracking-wide">
                18+ ONLY
              </div>
              <h2
                id="more-games-18-title"
                className="text-lg font-black text-white"
              >
                {isEn ? 'Age Verification Notice' : 'সতর্কবার্তা (18+)'}
              </h2>
            </div>

            <p className="text-sm text-slate-200 leading-relaxed">
              {isEn
                ? 'This is a betting site game. Strictly for adults (18+) only. Do you want to continue to the game site?'
                : 'এটি একটি বেটিং সাইট গেম। শুধুমাত্র প্রাপ্তবয়স্কদের জন্য (18+)। আপনি কি ভেতরে প্রবেশ করতে চান?'}
            </p>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowMoreGamesWarning(false)}
                className="h-11 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-slate-200 font-bold text-sm cursor-pointer transition-colors"
              >
                {isEn ? 'Go Back' : 'ফিরে যান'}
              </button>
              <a
                href={safeMoreGamesUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowMoreGamesWarning(false)}
                className="h-11 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 transition-all"
              >
                <span>{isEn ? 'Enter (18+)' : 'প্রবেশ করুন'}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
