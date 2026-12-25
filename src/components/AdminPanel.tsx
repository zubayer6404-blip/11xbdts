import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Users,
  CircleDollarSign,
  ArrowDownToLine,
  MessageSquare,
  Settings,
  Share2,
  Lock,
  LogOut,
  MoreVertical,
  X,
  LayoutDashboard,
  FileSpreadsheet,
  Gamepad2,
  Video,
  UserCog,
  ExternalLink,
} from 'lucide-react';
import {
  User as FirebaseUser,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  Transaction,
  SupportTicket,
  SiteSettings,
  ReferralCodeItem,
  AffiliateRequestItem,
  AdminSecretSettings,
  TutorialGuide,
  GameOverrideItem,
  PaymentMethod,
} from '../types';
import { auth, googleProvider, ADMIN_EMAIL } from '../firebase';
import {
  CloudUserRecord,
  subscribeAdminCloudData,
  subscribeAdminSupportTickets,
  subscribeAdminReferralCodes,
  subscribeAdminAffiliateRequests,
  adminSaveReferralCodeInFirestore,
  adminDeleteReferralCodeInFirestore,
  adminApproveAffiliateRequestInFirestore,
  adminRejectAffiliateRequestInFirestore,
  adminDeleteAffiliateRequestInFirestore,
  adminLoadSecretsFromFirestore,
  adminSaveSecretsToFirestore,
  adminLoadPanelCredentials,
  adminUpdateFirestoreUserBalance,
  adminUpdateFirestoreUserVipLevel,
  adminUpdateFirestoreUserReferralCode,
  adminUpdateFirestoreUserWinRate,
  adminSetFirestoreUserSuspended,
  adminDeleteFirestoreUser,
  adminUpdateFirestoreTxStatus,
  adminApproveDepositInFirestore,
  adminForceUpdateTxStatusInFirestore,
  adminDeleteTransactionInFirestore,
  adminRejectWithdrawInFirestore,
  adminDirectTransactionInFirestore,
  syncPlayerToFirestore,
  adminSyncLocalAccountsToFirestore,
  adminSyncAndRepairAllUsers,
  adminSetPlayerPasswordInFirestore,
  adminSyncLocalTicketsToFirestore,
  adminUpdateSupportTicketStatus,
  adminDeleteSupportTicket,
  hasSiteSettingsInFirestore,
  adminSaveSiteSettingsToFirestore,
  adminSaveMoreGamesUrlToFirestore,
  fetchPlayerProfileFromFirestore,
} from '../services/firestoreSync';
import {
  clearStarterNtfyTopic,
  getOrCreateStarterNtfyTopic,
  isValidNtfyTopic,
  sendDirectNtfyPush,
  sendTelegramViaServerOrDirect,
  syncTelegramConfigToServer,
} from '../utils/notify';
import {
  getAllRegisteredUsersForAdmin,
  adminUpdateUserBalance,
  adminUpdateUserVipLevel,
  adminUpdateUserReferralCode,
  adminUpdateUserWinRate,
  adminUpdateUserSuspended,
  adminUpdateUserPassword,
  adminDeleteUserAccount,
  getStoredSupportTickets,
  saveSupportTicketsList,
  getCachedAdminCloudUsers,
  saveCachedAdminCloudUsers,
  getCachedAdminCloudTxs,
  saveCachedAdminCloudTxs,
  getCachedAdminSupportTickets,
  saveCachedAdminSupportTickets,
  getCachedAdminReferralCodes,
  saveCachedAdminReferralCodes,
  getCachedAdminAffiliateRequests,
  saveCachedAdminAffiliateRequests,
  DEFAULT_SITE_SETTINGS,
  DEFAULT_SITE_LOGO_URL,
  saveSiteSettings,
  getEffectiveGames,
  normalizeExternalSiteUrl,
  promptBrowserSaveAccount,
} from '../utils/storage';
import { MINI_GAMES } from '../data/gamesData';
import { playClickSound, playSuccessSound, playErrorSound } from '../utils/audio';
import { AdminSection, exportRowsToCsv } from './admin/adminTypes';
import { AdminDashboardSection } from './admin/AdminDashboardSection';
import { AdminRegistrationsSection } from './admin/AdminRegistrationsSection';
import { AdminReferralsSection } from './admin/AdminReferralsSection';
import { AdminTransactionsSection } from './admin/AdminTransactionsSection';
import { AdminLiveSheetSection } from './admin/AdminLiveSheetSection';
import { AdminGamesSection } from './admin/AdminGamesSection';
import {
  AdminTutorialsSection,
  AdminSupportSection,
} from './admin/AdminTutorialsSupportSection';
import { AdminSettingsSection } from './admin/AdminSettingsSection';
import { AdminModeratorSection } from './admin/AdminModeratorSection';
import { adminSyncModeratorQueueStatus } from '../services/moderatorSync';
import { AdminAuthGate } from './admin/AdminAuthGate';
import { StoredAdminPanelCredentials } from '../utils/adminCredentials';
import { SavePasswordPopup } from './SavePasswordPopup';

interface AdminPanelProps {
  transactions: Transaction[];
  currentUserId: string | null;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  siteSettings: SiteSettings;
  onUpdateSiteSettings: (next: SiteSettings) => void;
  onSyncCurrentUserBalance: (targetId: string, newBalance: number) => void;
  onUpdateTransactionStatus: (
    txId: string,
    status: 'PENDING' | 'COMPLETED' | 'REJECTED',
    approvedAmount?: number,
    newTitle?: string
  ) => void;
  onDeleteTransaction?: (txId: string) => void;
  onApproveDepositCredit: (
    txId: string,
    targetUserId: string,
    approvedAmount: number,
    newBalance: number,
    newTitle: string
  ) => void;
  onDirectTransactionApplied?: (tx: Transaction, newBalance: number) => void;
  onBackHome: () => void;
  onOpenVipClub?: () => void;
}

function readLocalUsersAsAdminRecords(): CloudUserRecord[] {
  return getAllRegisteredUsersForAdmin().map(({ profile, password }) => ({
    uid: profile.id,
    username: profile.name,
    country: profile.country,
    phone: profile.phone,
    password,
    balance: profile.balance,
    totalEarnings: profile.totalEarnings,
    totalBetsCount: profile.totalBetsCount,
    winsCount: profile.winsCount,
    lossCount: profile.lossCount,
    vipLevel: profile.vipLevel,
    referralCode: profile.referralCode,
    suspended: profile.suspended === true,
    joinedAt: profile.joinedAt,
  }));
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  transactions,
  currentUserId,
  firebaseUser,
  authReady,
  siteSettings,
  onUpdateSiteSettings,
  onSyncCurrentUserBalance,
  onUpdateTransactionStatus,
  onDeleteTransaction,
  onApproveDepositCredit,
  onDirectTransactionApplied,
  onBackHome,
}) => {
  const [activeSection, setActiveSection] = useState<AdminSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [cloudUsers, setCloudUsers] = useState<CloudUserRecord[]>(() =>
    getCachedAdminCloudUsers<CloudUserRecord>()
  );
  const [localUsers, setLocalUsers] = useState<CloudUserRecord[]>(() =>
    readLocalUsersAsAdminRecords()
  );
  const [cloudTxs, setCloudTxs] = useState<Transaction[]>(() => getCachedAdminCloudTxs());
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>(() =>
    getCachedAdminSupportTickets()
  );
  const [localTickets, setLocalTickets] = useState<SupportTicket[]>(() =>
    getStoredSupportTickets()
  );
  const [referralCodes, setReferralCodes] = useState<ReferralCodeItem[]>(() =>
    getCachedAdminReferralCodes()
  );
  const [affiliateRequests, setAffiliateRequests] = useState<AffiliateRequestItem[]>(() =>
    getCachedAdminAffiliateRequests()
  );

  const [editBalances, setEditBalances] = useState<Record<string, string>>({});
  const [editVips, setEditVips] = useState<Record<string, string>>({});
  const [editReferrals, setEditReferrals] = useState<Record<string, string>>({});
  const [editWinRates, setEditWinRates] = useState<Record<string, string>>({});
  const [processingTxId, setProcessingTxId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string>('');
  const [popupIssue, setPopupIssue] = useState<boolean>(false);
  const [storageIssue, setStorageIssue] = useState<boolean>(false);
  const [pendingLogin, setPendingLogin] = useState<{ username: string; password: string } | null>(
    () => {
      try {
        const raw = window.sessionStorage.getItem('11xbdts_admin_pending_login_v1');
        if (!raw) return null;
        window.sessionStorage.removeItem('11xbdts_admin_pending_login_v1');
        const parsed = JSON.parse(raw) as {
          username?: unknown;
          password?: unknown;
          ts?: unknown;
        };
        const ts = typeof parsed.ts === 'number' ? parsed.ts : 0;
        if (Date.now() - ts > 5 * 60_000) return null;
        if (
          typeof parsed.username === 'string' &&
          parsed.username.trim() &&
          typeof parsed.password === 'string' &&
          parsed.password
        ) {
          return { username: parsed.username, password: parsed.password };
        }
        return null;
      } catch {
        return null;
      }
    }
  );
  const [syncingLogins, setSyncingLogins] = useState(false);
  const autoCloudSyncedRef = useRef(false);
  const repairedUidsRef = useRef<Set<string>>(new Set());

  const [draftSettings, setDraftSettings] = useState<SiteSettings>(siteSettings);
  const [draftSecrets, setDraftSecrets] = useState<AdminSecretSettings>({
    notifyTelegramBotToken: '',
    notifyTelegramChatId: '',
    notifyNtfyTopic: '',
    notifyNtfyServer: 'https://ntfy.sh',
    notifyNtfyAccessToken: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const draftSecretsRef = useRef<AdminSecretSettings>(draftSecrets);
  const siteSettingsRef = useRef<SiteSettings>(siteSettings);
  const usersByIdRef = useRef<Map<string, CloudUserRecord>>(new Map());
  const seenTxIdsRef = useRef<Set<string>>(new Set());
  const seenUserUidsRef = useRef<Set<string>>(new Set());
  const seenTicketIdsRef = useRef<Set<string>>(new Set());
  const seenAffiliateIdsRef = useRef<Set<string>>(new Set());
  const txSeededRef = useRef(false);
  const usersSeededRef = useRef(false);
  const ticketsSeededRef = useRef(false);
  const affiliatesSeededRef = useRef(false);
  const secretsLoadedRef = useRef(false);
  const pendingAdminAlertsRef = useRef<
    Array<{
      event: {
        type: 'DEPOSIT' | 'WITHDRAW' | 'REGISTER' | 'SUPPORT' | 'AFFILIATE';
        eventId: string;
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
      };
      title: string;
      body: string;
      priority: 'default' | 'high' | 'urgent';
      tags: string[];
    }>
  >([]);

  useEffect(() => {
    draftSecretsRef.current = draftSecrets;
  }, [draftSecrets]);

  useEffect(() => {
    siteSettingsRef.current = siteSettings;
  }, [siteSettings]);

  useEffect(() => {
    setDraftSettings(siteSettings);
  }, [siteSettings]);

  const isAdminVerified =
    !!firebaseUser &&
    firebaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const [panelCreds, setPanelCreds] = useState<StoredAdminPanelCredentials | null>(null);
  const [loadingPanelCreds, setLoadingPanelCreds] = useState(false);
  const [panelCredsLoaded, setPanelCredsLoaded] = useState(false);
  const [isPanelUnlocked, setIsPanelUnlocked] = useState(false);
  const [pendingSaveAdminCreds, setPendingSaveAdminCreds] = useState<{
    identifier: string;
    password: string;
    displayName?: string;
  } | null>(null);

  useEffect(() => {
    if (!authReady || !isAdminVerified) {
      setPanelCreds(null);
      setIsPanelUnlocked(false);
      setLoadingPanelCreds(false);
      setPanelCredsLoaded(false);
      return;
    }
    let cancelled = false;
    setLoadingPanelCreds(true);
    setPanelCredsLoaded(false);
    adminLoadPanelCredentials()
      .then((creds) => {
        if (!cancelled) setPanelCreds(creds);
      })
      .catch(() => {
        if (!cancelled) setPanelCreds(null);
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPanelCreds(false);
          setPanelCredsLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, isAdminVerified]);

  const refreshLocalUsers = () => {
    setLocalUsers(readLocalUsersAsAdminRecords());
    setLocalTickets(getStoredSupportTickets());
  };

  useEffect(() => {
    refreshLocalUsers();
  }, [transactions.length, currentUserId]);

  useEffect(() => {
    if (!authReady || !isAdminVerified || !isPanelUnlocked) {
      return;
    }
    const dispatchAdminAlert = (item: {
      event: {
        type: 'DEPOSIT' | 'WITHDRAW' | 'REGISTER' | 'SUPPORT' | 'AFFILIATE';
        eventId: string;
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
      };
      title: string;
      body: string;
      priority: 'default' | 'high' | 'urgent';
      tags: string[];
    }) => {
      if (!secretsLoadedRef.current) {
        if (pendingAdminAlertsRef.current.length < 50) {
          pendingAdminAlertsRef.current.push(item);
        }
        return;
      }
      const sec = draftSecretsRef.current;
      const st = siteSettingsRef.current;
      if (item.event.type === 'DEPOSIT' && st.notifyOnDeposit === false) return;
      if (item.event.type === 'WITHDRAW' && st.notifyOnWithdraw === false) return;
      if (item.event.type === 'REGISTER' && st.notifyOnRegister === false) return;
      if (item.event.type === 'SUPPORT' && st.notifyOnSupport === false) return;

      const topic = (sec.notifyNtfyTopic || '').trim();
      const canPushNtfy =
        st.notifyNtfyEnabled !== false &&
        isValidNtfyTopic(topic) &&
        !isValidNtfyTopic(st.notifyNtfyTopic);
      const tgToken = (sec.notifyTelegramBotToken || '').trim();
      const tgChatId = (sec.notifyTelegramChatId || '').trim();
      const canPushTg = st.notifyTelegramEnabled !== false;

      if (canPushNtfy) {
        void sendDirectNtfyPush({
          topic,
          server: sec.notifyNtfyServer,
          accessToken: sec.notifyNtfyAccessToken,
          title: item.title,
          body: item.body,
          priority: item.priority,
          tags: item.tags,
        });
      }
      if (canPushTg) {
        void sendTelegramViaServerOrDirect({
          siteName: st.siteName || '11xbdts',
          event: item.event,
          fallbackText: item.body,
          token: tgToken,
          chatId: tgChatId,
        });
      }
    };

    const unsubData = subscribeAdminCloudData(
      (users) => {
        const nextUserMap = new Map<string, CloudUserRecord>();
        users.forEach((u) => nextUserMap.set(u.uid, u));
        usersByIdRef.current = nextUserMap;
        setCloudUsers(users);
        saveCachedAdminCloudUsers(users);
        if (!usersSeededRef.current) {
          users.forEach((u) => seenUserUidsRef.current.add(u.uid));
          usersSeededRef.current = true;
        } else {
          const st = siteSettingsRef.current;
          users.forEach((u) => {
            if (seenUserUidsRef.current.has(u.uid)) return;
            seenUserUidsRef.current.add(u.uid);
            const msgBody = `🆕 নতুন ইউজার রেজিস্ট্রেশন (${st.siteName || '11xbdts'})\nইউজারনেম: ${u.username}\nমোবাইল: ${u.phone || 'নেই'}`;
            dispatchAdminAlert({
              event: {
                type: 'REGISTER',
                eventId: u.uid,
                username: u.username,
                phone: u.phone || undefined,
                referralCode: u.referralCode || undefined,
              },
              title: `[${st.siteName || '11xbdts'}] New User Registered`,
              body: msgBody,
              priority: 'default',
              tags: ['tada', 'bust_in_silhouette'],
            });
          });
        }
        const candidates = users.filter(
          (u) => u.password && u.password.trim().length > 0 && !repairedUidsRef.current.has(u.uid)
        );
        if (candidates.length > 0) {
          candidates.forEach((u) => repairedUidsRef.current.add(u.uid));
          void adminSyncAndRepairAllUsers(candidates).then(({ repaired }) => {
            if (repaired > 0) {
              setStatusMsg(
                `${repaired} টি অ্যাকাউন্টের ক্লাউড লগইন ইনডেক্স স্বয়ংক্রিয়ভাবে সচল করা হয়েছে।`
              );
            }
          });
        }
      },
      (txs) => {
        setCloudTxs(txs);
        saveCachedAdminCloudTxs(txs);
        if (!txSeededRef.current) {
          txs.forEach((t) => seenTxIdsRef.current.add(t.id));
          txSeededRef.current = true;
        } else {
          const st = siteSettingsRef.current;
          txs.forEach((t) => {
            if (seenTxIdsRef.current.has(t.id)) return;
            seenTxIdsRef.current.add(t.id);
            if (t.status !== 'PENDING') return;
            const resolvedName =
              usersByIdRef.current.get(t.userId)?.username || t.userId || 'অজানা';
            if (t.type === 'DEPOSIT') {
              const depBody = `💰 নতুন ডিপোজিট রিকোয়েস্ট (${st.siteName || '11xbdts'})\nইউজার: ${resolvedName}\nপরিমাণ: ৳${Math.round(t.amount)}\nমাধ্যম: ${t.method || '-'}\nপ্রেরক নম্বর: ${t.senderPhone || '-'}\nTrxID: ${t.trxId || 'নেই'}\n👉 অ্যাডমিন প্যানেল থেকে যাচাই করে অ্যাপ্রুভ করুন।`;
              dispatchAdminAlert({
                event: {
                  type: 'DEPOSIT',
                  eventId: t.id,
                  username: resolvedName,
                  amount: t.amount,
                  method: t.method || undefined,
                  senderPhone: t.senderPhone || undefined,
                  trxId: t.trxId || undefined,
                },
                title: `[${st.siteName || '11xbdts'}] New Deposit BDT ${Math.round(t.amount)}`,
                body: depBody,
                priority: 'high',
                tags: ['moneybag', 'arrow_down'],
              });
            } else if (t.type === 'WITHDRAW') {
              const wdBody = `💸 নতুন উইথড্র আবেদন (${st.siteName || '11xbdts'})\nইউজার: ${resolvedName}\nপরিমাণ: ৳${Math.round(t.amount)}\nমাধ্যম: ${t.method || '-'}\nরিসিভার নম্বর: ${t.receiverPhone || '-'}\n👉 অ্যাডমিন প্যানেল থেকে পেমেন্ট সম্পন্ন করুন।`;
              dispatchAdminAlert({
                event: {
                  type: 'WITHDRAW',
                  eventId: t.id,
                  username: resolvedName,
                  amount: t.amount,
                  method: t.method || undefined,
                  receiverPhone: t.receiverPhone || undefined,
                },
                title: `[${st.siteName || '11xbdts'}] New Withdraw BDT ${Math.round(t.amount)}`,
                body: wdBody,
                priority: 'urgent',
                tags: ['warning', 'money_with_wings'],
              });
            }
          });
        }
      },
      (err) => setStatusMsg(err.message)
    );
    const unsubTickets = subscribeAdminSupportTickets(
      (tickets) => {
        setSupportTickets(tickets);
        saveCachedAdminSupportTickets(tickets);
        if (!ticketsSeededRef.current) {
          tickets.forEach((tk) => seenTicketIdsRef.current.add(tk.id));
          ticketsSeededRef.current = true;
        } else {
          const st = siteSettingsRef.current;
          tickets.forEach((tk) => {
            if (seenTicketIdsRef.current.has(tk.id)) return;
            seenTicketIdsRef.current.add(tk.id);
            const supBody = `💬 নতুন সাপোর্ট মেসেজ (${st.siteName || '11xbdts'})\nইউজার: ${tk.username || 'অজানা'}\nবার্তা: ${tk.message}`;
            dispatchAdminAlert({
              event: {
                type: 'SUPPORT',
                eventId: tk.id,
                username: tk.username || 'অজানা',
                phone: tk.phone || undefined,
                message: tk.message,
              },
              title: `[${st.siteName || '11xbdts'}] New Support Message`,
              body: supBody,
              priority: 'high',
              tags: ['speech_balloon'],
            });
          });
        }
      },
      (err) => setStatusMsg(err.message)
    );
    const unsubReferrals = subscribeAdminReferralCodes(
      (codes) => {
        setReferralCodes(codes);
        saveCachedAdminReferralCodes(codes);
      },
      (err) => setStatusMsg(err.message)
    );
    const unsubAffiliateReqs = subscribeAdminAffiliateRequests(
      (reqs) => {
        setAffiliateRequests(reqs);
        saveCachedAdminAffiliateRequests(reqs);
        if (!affiliatesSeededRef.current) {
          reqs.forEach((r) => seenAffiliateIdsRef.current.add(r.id));
          affiliatesSeededRef.current = true;
        } else {
          const st = siteSettingsRef.current;
          reqs.forEach((r) => {
            if (seenAffiliateIdsRef.current.has(r.id)) return;
            seenAffiliateIdsRef.current.add(r.id);
            if (r.status !== 'PENDING') return;
            const affBody = `🤝 নতুন এফিলিয়েট/রেফারেল আবেদন (${st.siteName || '11xbdts'})\nনাম: ${r.applicantName}\nমোবাইল: ${r.phone}\nপছন্দের কোড: ${r.desiredCode}\nতথ্য: ${r.promotionInfo}`;
            dispatchAdminAlert({
              event: {
                type: 'AFFILIATE',
                eventId: r.id,
                username: r.applicantName,
                phone: r.phone,
                desiredCode: r.desiredCode,
                message: r.contactChannel
                  ? `${r.promotionInfo} (${r.contactChannel})`
                  : r.promotionInfo,
              },
              title: `[${st.siteName || '11xbdts'}] New Affiliate Application`,
              body: affBody,
              priority: 'high',
              tags: ['handshake', 'sparkles'],
            });
          });
        }
      },
      (err) => setStatusMsg(err.message)
    );

    adminLoadSecretsFromFirestore()
      .then((sec) => {
        const savedTopic = (sec.notifyNtfyTopic || '').trim();
        const savedServer = (sec.notifyNtfyServer || 'https://ntfy.sh').trim() || 'https://ntfy.sh';
        setDraftSecrets((prev) => {
          const next: AdminSecretSettings = {
            ...sec,
            notifyNtfyTopic:
              savedTopic || prev.notifyNtfyTopic?.trim() || getOrCreateStarterNtfyTopic(),
          };
          draftSecretsRef.current = next;
          return next;
        });
        secretsLoadedRef.current = true;
        if (pendingAdminAlertsRef.current.length > 0) {
          const queued = pendingAdminAlertsRef.current.splice(0);
          queued.forEach((item) => dispatchAdminAlert(item));
        }
        if (
          isValidNtfyTopic(savedTopic) &&
          ((siteSettingsRef.current.notifyNtfyTopic || '').trim() !== savedTopic ||
            (siteSettingsRef.current.notifyNtfyServer || 'https://ntfy.sh').trim() !== savedServer)
        ) {
          const syncedSettings: SiteSettings = {
            ...siteSettingsRef.current,
            notifyNtfyTopic: savedTopic,
            notifyNtfyServer: savedServer,
          };
          adminSaveSiteSettingsToFirestore(syncedSettings)
            .then(() => {
              saveSiteSettings(syncedSettings);
              onUpdateSiteSettings(syncedSettings);
            })
            .catch(() => {
              // Will retry on explicit save
            });
        }
        const savedTgToken = (sec.notifyTelegramBotToken || '').trim();
        const savedTgChatId = (sec.notifyTelegramChatId || '').trim();
        if (savedTgToken && savedTgChatId && firebaseUser) {
          firebaseUser
            .getIdToken()
            .then((idToken) =>
              syncTelegramConfigToServer({
                idToken,
                token: savedTgToken,
                chatId: savedTgChatId,
                enabled: siteSettingsRef.current.notifyTelegramEnabled !== false,
              })
            )
            .catch(() => {
              // Direct fallback remains active automatically
            });
        }
      })
      .catch(() => {
        secretsLoadedRef.current = true;
        pendingAdminAlertsRef.current = [];
      });

    if (!autoCloudSyncedRef.current) {
      autoCloudSyncedRef.current = true;
      (async () => {
        const notes: string[] = [];
        try {
          const exists = await hasSiteSettingsInFirestore();
          if (exists === false) {
            await adminSaveSiteSettingsToFirestore(siteSettings);
            notes.push('সাইট সেটিংস');
          }
        } catch {
          // ignore transient settings bootstrap failure
        }
        try {
          const localTkts = getStoredSupportTickets();
          if (localTkts.length > 0) {
            const count = await adminSyncLocalTicketsToFirestore(localTkts);
            if (count > 0) notes.push(`${count}টি সাপোর্ট বার্তা`);
          }
        } catch {
          // ignore transient ticket sync failure
        }
        if (notes.length > 0) {
          setStatusMsg(`অটো ক্লাউড সিঙ্ক সম্পন্ন: ${notes.join(', ')} Firebase-এ ব্যাকআপ করা হয়েছে।`);
        }
      })();
    }

    return () => {
      unsubData();
      unsubTickets();
      unsubReferrals();
      unsubAffiliateReqs();
    };
  }, [authReady, isAdminVerified, isPanelUnlocked]);

  const isRedirectPreferredBrowser = (): boolean => {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return /UCBrowser|UCWEB|UBrowser|Opera Mini|MiuiBrowser|FBAN|FBAV|Instagram|Line\/|MicroMessenger|\bwv\b/i.test(
      ua
    );
  };

  const hasRecentRedirectReturnFlag = (): boolean => {
    try {
      if (window.sessionStorage.getItem('11xbdts_admin_redirect_return_v1') === '1') {
        return true;
      }
    } catch {
      // ignore
    }
    try {
      const raw = window.localStorage.getItem('11xbdts_admin_redirect_return_v1');
      if (raw) {
        const ts = Number(raw);
        if (Number.isFinite(ts) && Date.now() - ts < 5 * 60_000) return true;
      }
    } catch {
      // ignore
    }
    return false;
  };

  const clearRedirectSessionFlags = () => {
    try {
      window.sessionStorage.removeItem('11xbdts_admin_redirect_return_v1');
    } catch {
      // ignore
    }
    try {
      window.localStorage.removeItem('11xbdts_admin_redirect_return_v1');
    } catch {
      // ignore
    }
  };

  const saveRedirectSessionFlags = (pending?: { username: string; password: string }) => {
    try {
      window.sessionStorage.setItem('11xbdts_admin_redirect_return_v1', '1');
      if (pending?.username && pending?.password) {
        window.sessionStorage.setItem(
          '11xbdts_admin_pending_login_v1',
          JSON.stringify({
            username: pending.username.trim(),
            password: pending.password,
            ts: Date.now(),
          })
        );
      }
    } catch {
      // ignore storage errors on restricted browsers
    }
    try {
      window.localStorage.setItem('11xbdts_admin_redirect_return_v1', String(Date.now()));
    } catch {
      // ignore storage errors on restricted browsers
    }
  };

  const formatAuthError = (
    code: string,
    message: string
  ): { text: string; isUnauthorized?: boolean; isPopup?: boolean; isStorage?: boolean } => {
    if (code === 'auth/unauthorized-domain' || message.includes('auth/unauthorized-domain')) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return {
        text: `এই ডোমেইনটি (${host}) এখনো Firebase-এ অনুমোদিত নয়। নিচের বাটন থেকে ডোমেইনটি কপি করে Firebase Authorized Domains-এ যুক্ত করুন।`,
        isUnauthorized: true,
      };
    }
    if (code === 'auth/popup-blocked') {
      return {
        text: 'এই ব্রাউজারে পপআপ ব্লক করা হয়েছে। নিচের "একই ট্যাবে গুগল দিয়ে সাইন-ইন" বাটন অথবা Chrome ব্রাউজারে খুলুন।',
        isPopup: true,
      };
    }
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      return {
        text: 'এই ব্রাউজারে পপআপ দিয়ে সাইন-ইন সম্পন্ন হয়নি। "একই ট্যাবে গুগল দিয়ে সাইন-ইন" বাটনে চাপুন অথবা নিচের বাটন দিয়ে Chrome ব্রাউজারে খুলুন।',
        isPopup: true,
      };
    }
    if (
      code === 'auth/missing-initial-state' ||
      code === 'auth/web-storage-unsupported' ||
      code === 'auth/internal-error' ||
      code === 'auth/timeout'
    ) {
      return {
        text: 'UC/মোবাইল ব্রাউজারের কুকি বা থার্ড-পার্টি স্টোরেজ ব্লক থাকায় Google সাইন-ইন যাচাই সম্পন্ন হয়নি। পপআপ দিয়ে চেষ্টা করুন অথবা নিচের বাটন দিয়ে Chrome ব্রাউজারে খুলুন।',
        isPopup: true,
        isStorage: true,
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        text: 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। সংযোগ যাচাই করে আবার চেষ্টা করুন।',
      };
    }
    return { text: message || 'সাইন-ইন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।' };
  };

  useEffect(() => {
    let active = true;
    const wasRedirectReturn = hasRecentRedirectReturnFlag();
    getRedirectResult(auth)
      .then((res) => {
        clearRedirectSessionFlags();
        if (!active) return;
        if (res?.user) {
          setPopupIssue(false);
          setStorageIssue(false);
          setStatusMsg('');
          playSuccessSound();
        } else if (wasRedirectReturn && !auth.currentUser) {
          setPopupIssue(true);
          setStorageIssue(true);
          setStatusMsg(
            'UC/মোবাইল ব্রাউজার থার্ড-পার্টি কুকি/স্টোরেজ ব্লক করায় রিডাইরেক্ট লগইন সম্পন্ন হয়নি। নিচের পপআপ বাটন দিয়ে চেষ্টা করুন অথবা Chrome ব্রাউজারে খুলুন।'
          );
        }
      })
      .catch((err: unknown) => {
        clearRedirectSessionFlags();
        if (!active) return;
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        const message = err instanceof Error ? err.message : '';
        const formatted = formatAuthError(code, message);
        if (formatted.isUnauthorized) {
          setUnauthorizedHost(typeof window !== 'undefined' ? window.location.hostname : '');
        }
        if (formatted.isPopup) setPopupIssue(true);
        if (formatted.isStorage) setStorageIssue(true);
        if (code) setStatusMsg(formatted.text);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGoogleRedirectLogin = async (pending?: { username: string; password: string }) => {
    setLoadingAuth(true);
    setStatusMsg('');
    setUnauthorizedHost('');
    setStorageIssue(false);
    if (pending) {
      setPendingLogin(pending);
    }
    saveRedirectSessionFlags(pending ?? pendingLogin ?? undefined);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err: unknown) {
      clearRedirectSessionFlags();
      setLoadingAuth(false);
      playErrorSound();
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const message = err instanceof Error ? err.message : '';
      const formatted = formatAuthError(code, message);
      if (formatted.isUnauthorized) {
        setUnauthorizedHost(typeof window !== 'undefined' ? window.location.hostname : '');
      }
      if (formatted.isPopup) setPopupIssue(true);
      if (formatted.isStorage) setStorageIssue(true);
      setStatusMsg(formatted.text);
    }
  };

  const handleGooglePopupLogin = async (pending?: { username: string; password: string }) => {
    setLoadingAuth(true);
    setStatusMsg('');
    setUnauthorizedHost('');
    setPopupIssue(false);
    setStorageIssue(false);
    if (pending) {
      setPendingLogin(pending);
    }
    try {
      await signInWithPopup(auth, googleProvider);
      playSuccessSound();
    } catch (err: unknown) {
      playErrorSound();
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const message = err instanceof Error ? err.message : '';
      const formatted = formatAuthError(code, message);
      if (formatted.isUnauthorized) {
        setUnauthorizedHost(typeof window !== 'undefined' ? window.location.hostname : '');
      }
      if (formatted.isPopup) {
        setPopupIssue(true);
      } else if (pending) {
        setPendingLogin(null);
      }
      if (formatted.isStorage) setStorageIssue(true);
      setStatusMsg(formatted.text);
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleGoogleLogin = async (pending?: { username: string; password: string }) => {
    await handleGooglePopupLogin(pending);
  };

  const handleSyncLocal = async () => {
    if (!isAdminVerified || syncingLogins) return;
    setSyncingLogins(true);
    try {
      const localRecords = getAllRegisteredUsersForAdmin();
      const localCount = await adminSyncLocalAccountsToFirestore(localRecords);
      const mergeMap = new Map<string, CloudUserRecord>();
      for (const lu of readLocalUsersAsAdminRecords()) mergeMap.set(lu.uid, lu);
      for (const cu of cloudUsers) {
        const existingLocal = mergeMap.get(cu.uid);
        mergeMap.set(cu.uid, {
          ...cu,
          phone: cu.phone || existingLocal?.phone || '',
          password: cu.password || existingLocal?.password,
          referralCode: cu.referralCode || existingLocal?.referralCode,
          suspended: cu.suspended === true,
        });
      }
      const { repaired, skippedNoPassword } = await adminSyncAndRepairAllUsers(
        Array.from(mergeMap.values())
      );
      playSuccessSound();
      const parts = [`${localCount} টি লোকাল সিঙ্ক`];
      if (repaired > 0) parts.push(`${repaired} টি লগইন ইনডেক্স ফিক্স`);
      if (skippedNoPassword > 0) {
        parts.push(`${skippedNoPassword} টি অ্যাকাউন্টে পাসওয়ার্ড সেট নেই`);
      }
      setStatusMsg(`সম্পন্ন: ${parts.join(', ')}।`);
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'সিঙ্ক ব্যর্থ হয়েছে।');
    } finally {
      setSyncingLogins(false);
    }
  };

  const mergedUsersMap = new Map<string, CloudUserRecord>();
  for (const lu of localUsers) mergedUsersMap.set(lu.uid, lu);
  for (const cu of cloudUsers) {
    const existingLocal = mergedUsersMap.get(cu.uid);
    mergedUsersMap.set(cu.uid, {
      ...cu,
      phone: cu.phone || existingLocal?.phone || '',
      password: cu.password || existingLocal?.password,
      referralCode: cu.referralCode || existingLocal?.referralCode,
      suspended: cu.suspended === true,
    });
  }
  const displayedUsers = Array.from(mergedUsersMap.values());

  const mergedTxMap = new Map<string, Transaction>();
  for (const lt of transactions) mergedTxMap.set(lt.id, lt);
  for (const ct of cloudTxs) mergedTxMap.set(ct.id, ct);
  const allTxs = Array.from(mergedTxMap.values());
  const depositTxs = allTxs.filter((t) => t.type === 'DEPOSIT');
  const withdrawTxs = allTxs.filter((t) => t.type === 'WITHDRAW');

  const pendingDepositCount = depositTxs.filter((t) => t.status === 'PENDING').length;
  const pendingWithdrawCount = withdrawTxs.filter((t) => t.status === 'PENDING').length;

  const mergedTicketsMap = new Map<string, SupportTicket>();
  for (const lt of localTickets) mergedTicketsMap.set(lt.id, lt);
  for (const ct of supportTickets) mergedTicketsMap.set(ct.id, ct);
  const allSupportTickets = Array.from(mergedTicketsMap.values());
  const openTicketsCount = allSupportTickets.filter((t) => t.status === 'OPEN').length;

  const activeReferralCodesCount = referralCodes.filter((r) => r.active).length;
  const pendingAffiliateCount = affiliateRequests.filter((r) => r.status === 'PENDING').length;
  const effectiveGamesCount = getEffectiveGames(
    MINI_GAMES,
    siteSettings.gameOverrides
  ).length;

  const updateCachedUserField = (
    uid: string,
    updater: (u: CloudUserRecord) => CloudUserRecord
  ) => {
    setCloudUsers((prev) => {
      if (!prev.some((u) => u.uid === uid)) return prev;
      const next = prev.map((u) => (u.uid === uid ? updater(u) : u));
      saveCachedAdminCloudUsers(next);
      return next;
    });
  };

  const updateCachedTx = (
    txId: string,
    status: 'PENDING' | 'COMPLETED' | 'REJECTED',
    newTitle: string
  ) => {
    setCloudTxs((prev) => {
      if (!prev.some((t) => t.id === txId)) return prev;
      const next = prev.map((t) =>
        t.id === txId ? { ...t, status, title: newTitle } : t
      );
      saveCachedAdminCloudTxs(next);
      return next;
    });
  };

  const removeCachedTx = (txId: string) => {
    setCloudTxs((prev) => {
      if (!prev.some((t) => t.id === txId)) return prev;
      const next = prev.filter((t) => t.id !== txId);
      saveCachedAdminCloudTxs(next);
      return next;
    });
  };

  const handleDirectTransaction = async (params: {
    userId: string;
    txType: 'DEPOSIT' | 'WITHDRAW';
    amount: number;
    method?: PaymentMethod;
    accountNumber?: string;
    note?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const isInCloud = cloudUsers.some((u) => u.uid === params.userId);
      if (!isInCloud) {
        const localRec = getAllRegisteredUsersForAdmin().find(
          (r) => r.profile.id === params.userId
        );
        if (localRec) {
          await syncPlayerToFirestore(
            localRec.profile.id,
            localRec.profile,
            undefined,
            localRec.password
          );
        }
      }

      const res = await adminDirectTransactionInFirestore(params);
      adminUpdateUserBalance(params.userId, res.newBalance);
      updateCachedUserField(params.userId, (u) => ({
        ...u,
        balance: res.newBalance,
      }));
      setCloudTxs((prev) => {
        const next = [res.tx, ...prev.filter((t) => t.id !== res.tx.id)];
        saveCachedAdminCloudTxs(next);
        return next;
      });
      refreshLocalUsers();
      setEditBalances((prev) => ({ ...prev, [params.userId]: String(res.newBalance) }));
      if (currentUserId === params.userId) {
        onSyncCurrentUserBalance(params.userId, res.newBalance);
      }
      if (onDirectTransactionApplied) {
        onDirectTransactionApplied(res.tx, res.newBalance);
      }
      playSuccessSound();
      const targetUser = displayedUsers.find((u) => u.uid === params.userId);
      const label = params.txType === 'DEPOSIT' ? 'ডিপোজিট' : 'উইথড্র';
      setStatusMsg(
        `${targetUser?.username || 'ইউজার'}-এর অ্যাকাউন্টে সরাসরি ৳${res.tx.amount} ${label} সম্পন্ন হয়েছে (নতুন ব্যালেন্স: ৳${res.newBalance}) এবং প্রোফাইল হিস্টোরিতে যুক্ত হয়েছে।`
      );
      return { ok: true };
    } catch (err) {
      playErrorSound();
      const msg = err instanceof Error ? err.message : 'সরাসরি লেনদেন ব্যর্থ হয়েছে।';
      setStatusMsg(msg);
      return { ok: false, error: msg };
    }
  };

  const handleSaveBalance = async (uid: string, overrideBalance?: number) => {
    const nextBal =
      overrideBalance !== undefined ? overrideBalance : Number(editBalances[uid]);
    if (!Number.isFinite(nextBal) || nextBal < 0) {
      playErrorSound();
      return;
    }
    const rounded = Math.round(nextBal * 100) / 100;
    const currentUser = displayedUsers.find((u) => u.uid === uid);
    const currentBal = currentUser ? Number(currentUser.balance || 0) : 0;
    const diff = Math.round((rounded - currentBal) * 100) / 100;

    if (diff !== 0) {
      await handleDirectTransaction({
        userId: uid,
        txType: diff > 0 ? 'DEPOSIT' : 'WITHDRAW',
        amount: Math.abs(diff),
        note: 'অ্যাডমিন ব্যালেন্স সমন্বয়',
      });
      return;
    }

    try {
      await adminUpdateFirestoreUserBalance(uid, rounded);
      adminUpdateUserBalance(uid, rounded);
      updateCachedUserField(uid, (u) => ({ ...u, balance: rounded }));
      refreshLocalUsers();
      setEditBalances((prev) => ({ ...prev, [uid]: String(rounded) }));
      if (currentUserId === uid) {
        onSyncCurrentUserBalance(uid, rounded);
      }
      playSuccessSound();
      setStatusMsg(`ইউজারের ব্যালেন্স ৳${rounded} আপডেট হয়েছে।`);
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'আপডেট ব্যর্থ হয়েছে।');
    }
  };

  const handleSaveVip = async (uid: string) => {
    const nextVip = Math.min(100, Math.max(1, Math.round(Number(editVips[uid])) || 1));
    try {
      await adminUpdateFirestoreUserVipLevel(uid, nextVip);
      adminUpdateUserVipLevel(uid, nextVip);
      updateCachedUserField(uid, (u) => ({ ...u, vipLevel: nextVip }));
      refreshLocalUsers();
      setEditVips((prev) => ({ ...prev, [uid]: String(nextVip) }));
      playSuccessSound();
      setStatusMsg(`ইউজারের VIP লেভেল ${nextVip} আপডেট হয়েছে।`);
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'VIP আপডেট ব্যর্থ হয়েছে।');
    }
  };

  const handleSaveUserReferral = async (uid: string) => {
    const raw = (editReferrals[uid] ?? '').trim().toUpperCase().slice(0, 32);
    try {
      await adminUpdateFirestoreUserReferralCode(uid, raw);
      adminUpdateUserReferralCode(uid, raw);
      updateCachedUserField(uid, (u) => ({ ...u, referralCode: raw || undefined }));
      refreshLocalUsers();
      setEditReferrals((prev) => ({ ...prev, [uid]: raw }));
      playSuccessSound();
      setStatusMsg(
        raw ? `রেফারেল কোড "${raw}" আপডেট হয়েছে।` : 'রেফারেল কোড মুছে ফেলা হয়েছে।'
      );
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'রেফারেল কোড আপডেট ব্যর্থ হয়েছে।');
    }
  };

  const handleSaveUserWinRate = async (uid: string, resetToDefault = false) => {
    const rawStr = (editWinRates[uid] ?? '').trim();
    const nextRate: number | null =
      resetToDefault || rawStr === ''
        ? null
        : Math.min(100, Math.max(0, Math.round(Number(rawStr))));
    if (nextRate !== null && !Number.isFinite(nextRate)) {
      playErrorSound();
      setStatusMsg('০ থেকে ১০০ এর মধ্যে সঠিক শতাংশ লিখুন।');
      return;
    }
    try {
      await adminUpdateFirestoreUserWinRate(uid, nextRate);
      adminUpdateUserWinRate(uid, nextRate);
      updateCachedUserField(uid, (u) => ({ ...u, customWinRate: nextRate }));
      refreshLocalUsers();
      setEditWinRates((prev) => ({
        ...prev,
        [uid]: nextRate === null ? '' : String(nextRate),
      }));
      playSuccessSound();
      setStatusMsg(
        nextRate === null
          ? 'ইউজারের জেতার হার ডিফল্ট/গ্লোবালে রিসেট করা হয়েছে।'
          : `ইউজারের কাস্টম জেতার হার ${nextRate}% সংরক্ষণ হয়েছে।`
      );
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'জেতার হার আপডেট ব্যর্থ হয়েছে।');
    }
  };

  const handleResetUserPassword = async (
    user: CloudUserRecord,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanPass = newPassword.trim();
    if (cleanPass.length < 4) {
      return { ok: false, error: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' };
    }
    try {
      await adminSetPlayerPasswordInFirestore(user, cleanPass);
      adminUpdateUserPassword(user.uid, cleanPass);
      updateCachedUserField(user.uid, (u) => ({ ...u, password: cleanPass }));
      repairedUidsRef.current.add(user.uid);
      refreshLocalUsers();
      playSuccessSound();
      setStatusMsg(
        `"${user.username}" এর নতুন পাসওয়ার্ড ও ক্লাউড লগইন সফলভাবে আপডেট হয়েছে।`
      );
      return { ok: true };
    } catch (err) {
      playErrorSound();
      const msg = err instanceof Error ? err.message : 'পাসওয়ার্ড আপডেট ব্যর্থ হয়েছে।';
      setStatusMsg(msg);
      return { ok: false, error: msg };
    }
  };

  const handleToggleUserSuspend = async (user: CloudUserRecord, suspended: boolean) => {
    try {
      await adminSetFirestoreUserSuspended(user.uid, suspended);
      adminUpdateUserSuspended(user.uid, suspended);
      updateCachedUserField(user.uid, (u) => ({ ...u, suspended }));
      refreshLocalUsers();
      playSuccessSound();
      setStatusMsg(
        suspended
          ? `"${user.username}" অ্যাকাউন্টটি সাময়িকভাবে সাসপেন্ড করা হয়েছে।`
          : `"${user.username}" অ্যাকাউন্টটি পুনরায় সচল (আনসাসপেন্ড) করা হয়েছে।`
      );
    } catch (err) {
      playErrorSound();
      setStatusMsg(
        err instanceof Error
          ? err.message
          : suspended
            ? 'সাসপেন্ড করতে সমস্যা হয়েছে।'
            : 'আনসাসপেন্ড করতে সমস্যা হয়েছে।'
      );
    }
  };

  const handleDeleteUser = async (user: CloudUserRecord) => {
    try {
      await adminDeleteFirestoreUser(user.uid, user.username, user.phone);
      adminDeleteUserAccount(user.uid);
      setCloudUsers((prev) => {
        const next = prev.filter((u) => u.uid !== user.uid);
        saveCachedAdminCloudUsers(next);
        return next;
      });
      refreshLocalUsers();
      playSuccessSound();
      setStatusMsg(`"${user.username}" অ্যাকাউন্টটি স্থায়ীভাবে ডিলিট করা হয়েছে।`);
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'ডিলিট ব্যর্থ হয়েছে।');
    }
  };

  const handleCreateReferralCode = async (
    code: string,
    agentName: string,
    bonusAmount: number
  ) => {
    const clean = code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);
    if (!clean) {
      playErrorSound();
      setStatusMsg('সঠিক ইংরেজি অক্ষর ও সংখ্যা দিয়ে রেফারেল কোড লিখুন।');
      return;
    }
    const nowLabel = new Date().toLocaleDateString('bn-BD');
    const item: ReferralCodeItem = {
      code: clean,
      agentName: agentName.trim() || clean,
      bonusAmount: Math.max(0, Math.min(5000, Math.round(bonusAmount))),
      active: true,
      createdAtLabel: nowLabel,
    };
    try {
      await adminSaveReferralCodeInFirestore(item, true);
      playSuccessSound();
      setStatusMsg(
        `রেফারেল কোড ${clean} (বোনাস ৳${item.bonusAmount}) সফলভাবে সেভ হয়েছে!`
      );
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'রেফারেল কোড সেভ ব্যর্থ হয়েছে।');
    }
  };

  const handleUpdateReferralCode = async (item: ReferralCodeItem) => {
    try {
      await adminSaveReferralCodeInFirestore(item, false);
      playSuccessSound();
      setStatusMsg(
        `কোড ${item.code} আপডেট হয়েছে (বোনাস: ৳${item.bonusAmount}, স্ট্যাটাস: ${
          item.active ? 'সক্রিয়' : 'বন্ধ'
        })।`
      );
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'আপডেট ব্যর্থ হয়েছে।');
    }
  };

  const handleDeleteReferralCode = async (code: string) => {
    try {
      await adminDeleteReferralCodeInFirestore(code);
      playClickSound();
      setStatusMsg(`রেফারেল কোড ${code} ডিলিট করা হয়েছে।`);
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'ডিলিট ব্যর্থ হয়েছে।');
    }
  };

  const handleApproveAffiliateRequest = async (
    req: AffiliateRequestItem,
    finalCode: string,
    bonusAmount: number
  ) => {
    try {
      const res = await adminApproveAffiliateRequestInFirestore(
        req.id,
        req.applicantName,
        finalCode,
        bonusAmount
      );
      playSuccessSound();
      setStatusMsg(
        `এফিলিয়েট আবেদন এপ্রুভ হয়েছে! কোড ${res.finalCode} (বোনাস ৳${res.bonusAmount}) এখন সক্রিয়।`
      );
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'আবেদন এপ্রুভ ব্যর্থ হয়েছে।');
    }
  };

  const handleRejectAffiliateRequest = async (reqId: string) => {
    try {
      await adminRejectAffiliateRequestInFirestore(reqId);
      playClickSound();
      setStatusMsg('এফিলিয়েট আবেদন বাতিল করা হয়েছে।');
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'বাতিল করতে সমস্যা হয়েছে।');
    }
  };

  const handleDeleteAffiliateRequest = async (reqId: string) => {
    try {
      await adminDeleteAffiliateRequestInFirestore(reqId);
      playClickSound();
      setStatusMsg('এফিলিয়েট আবেদনটি ডিলিট করা হয়েছে।');
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'ডিলিট ব্যর্থ হয়েছে।');
    }
  };

  const resolveCurrentBalance = async (userId: string): Promise<number | null> => {
    const listedCloud = cloudUsers.find((u) => u.uid === userId);
    if (listedCloud) return listedCloud.balance;
    const listedLocal = localUsers.find((u) => u.uid === userId);
    if (listedLocal) return listedLocal.balance;
    const fetched = await fetchPlayerProfileFromFirestore(userId);
    if (fetched && fetched.exists) return fetched.balance;
    return null;
  };

  const handleApproveTx = async (tx: Transaction) => {
    if (tx.status !== 'PENDING' || processingTxId === tx.id) return;
    setProcessingTxId(tx.id);
    const newTitle = `${tx.title} (অনুমোদিত)`;
    try {
      if (tx.type === 'DEPOSIT') {
        const res = await adminApproveDepositInFirestore(tx.id, tx.userId, tx.amount, newTitle);
        if (res.status === 'NOT_FOUND') {
          updateCachedTx(tx.id, 'COMPLETED', newTitle);
          onUpdateTransactionStatus(tx.id, 'COMPLETED', tx.amount, newTitle);
          playSuccessSound();
          setStatusMsg('এই ডিপোজিটটি ডাটাবেজে ছিল না — লোকাল তালিকা থেকে স্ট্যাটাস অনুমোদিত করা হয়েছে।');
          return;
        }
        if (res.status === 'ALREADY_PROCESSED') {
          playErrorSound();
          setStatusMsg('এই ডিপোজিট রিকোয়েস্টটি ইতিমধ্যেই প্রসেস করা হয়েছে।');
          return;
        }
        updateCachedTx(tx.id, 'COMPLETED', newTitle);
        const resolvedBal =
          res.newBalance !== null ? res.newBalance : await resolveCurrentBalance(tx.userId);
        if (resolvedBal !== null) {
          adminUpdateUserBalance(tx.userId, resolvedBal);
          updateCachedUserField(tx.userId, (u) => ({ ...u, balance: resolvedBal }));
          refreshLocalUsers();
          onApproveDepositCredit(tx.id, tx.userId, tx.amount, resolvedBal, newTitle);
        } else {
          onUpdateTransactionStatus(tx.id, 'COMPLETED', tx.amount, newTitle);
        }
      } else {
        await adminUpdateFirestoreTxStatus(tx.id, 'COMPLETED', tx.amount, newTitle, tx.userId);
        updateCachedTx(tx.id, 'COMPLETED', newTitle);
        onUpdateTransactionStatus(tx.id, 'COMPLETED', tx.amount, newTitle);
      }
      playSuccessSound();
      void adminSyncModeratorQueueStatus(tx.id, 'COMPLETED');
      setStatusMsg(`লেনদেন ${tx.id} অনুমোদন করা হয়েছে।`);
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'অনুমোদন ব্যর্থ হয়েছে।');
    } finally {
      setProcessingTxId(null);
    }
  };

  const handleRejectTx = async (tx: Transaction) => {
    if (tx.status !== 'PENDING' || processingTxId === tx.id) return;
    setProcessingTxId(tx.id);
    const newTitle =
      tx.type === 'WITHDRAW'
        ? `${tx.title} (বাতিল ও ৳${tx.amount} রিফান্ড)`
        : `${tx.title} (বাতিল)`;
    try {
      if (tx.type === 'WITHDRAW') {
        const res = await adminRejectWithdrawInFirestore(tx.id, tx.userId, newTitle);
        if (res.status === 'ALREADY_PROCESSED') {
          playErrorSound();
          setStatusMsg('এই উইথড্র আবেদনটি ইতিমধ্যেই প্রসেস করা হয়েছে।');
          return;
        }
        updateCachedTx(tx.id, 'REJECTED', newTitle);
        if (res.newBalance !== null) {
          adminUpdateUserBalance(tx.userId, res.newBalance);
          updateCachedUserField(tx.userId, (u) => ({ ...u, balance: res.newBalance! }));
          refreshLocalUsers();
          if (currentUserId === tx.userId) {
            onSyncCurrentUserBalance(tx.userId, res.newBalance);
          }
        }
      } else {
        await adminForceUpdateTxStatusInFirestore(tx.id, 'REJECTED', newTitle);
        updateCachedTx(tx.id, 'REJECTED', newTitle);
      }
      onUpdateTransactionStatus(tx.id, 'REJECTED', tx.amount, newTitle);
      void adminSyncModeratorQueueStatus(tx.id, 'REJECTED');
      playClickSound();
      setStatusMsg(
        tx.type === 'WITHDRAW'
          ? `উইথড্র ${tx.id} বাতিল করে ৳${tx.amount} ইউজারের ব্যালেন্সে রিফান্ড করা হয়েছে।`
          : `লেনদেন ${tx.id} বাতিল করা হয়েছে।`
      );
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'বাতিল করতে সমস্যা হয়েছে।');
    } finally {
      setProcessingTxId(null);
    }
  };

  const handleChangeTxStatus = async (
    tx: Transaction,
    nextStatus: 'PENDING' | 'COMPLETED' | 'REJECTED'
  ) => {
    if (tx.status === nextStatus || processingTxId === tx.id) return;
    const userExists = displayedUsers.some((u) => u.uid === tx.userId);
    if (userExists && tx.status === 'PENDING') {
      if (tx.type === 'DEPOSIT' && nextStatus === 'COMPLETED') {
        await handleApproveTx(tx);
        return;
      }
      if (tx.type === 'WITHDRAW' && nextStatus === 'REJECTED') {
        await handleRejectTx(tx);
        return;
      }
    }

    setProcessingTxId(tx.id);
    const baseTitle =
      tx.title
        .replace(/\s*\((অনুমোদিত|বাতিল|বাতিল ও ৳[\d.,]+ রিফান্ড|অপেক্ষমান)\)\s*$/g, '')
        .trim() || tx.title;
    const newTitle =
      nextStatus === 'COMPLETED'
        ? `${baseTitle} (অনুমোদিত)`
        : nextStatus === 'REJECTED'
          ? `${baseTitle} (বাতিল)`
          : baseTitle;

    try {
      const outcome = await adminForceUpdateTxStatusInFirestore(tx.id, nextStatus, newTitle);
      updateCachedTx(tx.id, nextStatus, newTitle);
      onUpdateTransactionStatus(tx.id, nextStatus, tx.amount, newTitle);
      void adminSyncModeratorQueueStatus(tx.id, nextStatus);
      playSuccessSound();
      const label =
        nextStatus === 'COMPLETED'
          ? tx.type === 'DEPOSIT'
            ? 'অনুমোদিত'
            : 'পরিশোধিত'
          : nextStatus === 'REJECTED'
            ? 'বাতিল'
            : 'অপেক্ষমান';
      setStatusMsg(
        outcome === 'NOT_FOUND'
          ? `লোকাল তালিকা থেকে লেনদেনটির স্ট্যাটাস "${label}" করা হয়েছে।`
          : `লেনদেন ${tx.id.slice(0, 12)} এর স্ট্যাটাস "${label}" করা হয়েছে।`
      );
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'স্ট্যাটাস পরিবর্তন করতে সমস্যা হয়েছে।');
    } finally {
      setProcessingTxId(null);
    }
  };

  const handleDeleteTx = async (tx: Transaction) => {
    if (processingTxId === tx.id) return;
    setProcessingTxId(tx.id);
    try {
      await adminDeleteTransactionInFirestore(tx.id);
      void adminSyncModeratorQueueStatus(tx.id, 'DELETE');
      removeCachedTx(tx.id);
      onDeleteTransaction?.(tx.id);
      playClickSound();
      setStatusMsg(`লেনদেন ${tx.id.slice(0, 12)} স্থায়ীভাবে মুছে ফেলা হয়েছে।`);
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'লেনদেন ডিলিট করতে সমস্যা হয়েছে।');
    } finally {
      setProcessingTxId(null);
    }
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSettings) return;
    setSavingSettings(true);

    const minDep = Math.max(1, Math.round(Number(draftSettings.minDeposit) || 50));
    const maxDep = Math.max(minDep, Math.round(Number(draftSettings.maxDeposit) || 25000));
    const minWd = Math.max(1, Math.round(Number(draftSettings.minWithdraw) || 50));

    const rawNtfyTopic = (draftSecrets.notifyNtfyTopic || '').trim();
    if (rawNtfyTopic && !isValidNtfyTopic(rawNtfyTopic)) {
      playErrorSound();
      setSavingSettings(false);
      setStatusMsg(
        'বৈধ ntfy গোপন টপিক নাম দিন (কমপক্ষে ৩ অক্ষর; শুধু ইংরেজি অক্ষর, সংখ্যা, - বা _) অথবা খালি রাখুন।'
      );
      return;
    }

    const rawMainSiteUrl = (draftSettings.mainSiteUrl || '').trim();
    const normalizedMainSiteUrl = rawMainSiteUrl ? normalizeExternalSiteUrl(rawMainSiteUrl) : '';
    if (rawMainSiteUrl && !normalizedMainSiteUrl) {
      playErrorSound();
      setSavingSettings(false);
      setStatusMsg('সঠিক "আরো গেম / মেইন সাইট লিংক" দিন (যেমন: https://example.com)।');
      return;
    }

    const cleaned: SiteSettings = {
      ...draftSettings,
      siteName: (draftSettings.siteName || '11xbdts').trim().slice(0, 40) || '11xbdts',
      siteLogoUrl: (draftSettings.siteLogoUrl || '').trim().slice(0, 16000),
      bkashNumber: draftSettings.bkashNumber.trim(),
      nagadNumber: draftSettings.nagadNumber.trim(),
      rocketNumber: draftSettings.rocketNumber.trim(),
      upayNumber: draftSettings.upayNumber.trim(),
      bankAccountInfo: (draftSettings.bankAccountInfo || '').trim(),
      minDeposit: minDep,
      maxDeposit: maxDep,
      minWithdraw: minWd,
      whatsappNumber: draftSettings.whatsappNumber.trim(),
      telegramSupport: draftSettings.telegramSupport.trim(),
      supportPhone: draftSettings.supportPhone.trim(),
      supportHours: draftSettings.supportHours.trim(),
      mainSiteUrl: normalizedMainSiteUrl,
      announcementText: draftSettings.announcementText.trim(),
      notifyWhatsappNumber: draftSettings.notifyWhatsappNumber.trim(),
      notifyTelegramTarget: draftSettings.notifyTelegramTarget.trim(),
      notifyNtfyTopic: (draftSecrets.notifyNtfyTopic || '').trim(),
      notifyNtfyServer: (draftSecrets.notifyNtfyServer || 'https://ntfy.sh').trim() || 'https://ntfy.sh',
      heroBannerUrl: (draftSettings.heroBannerUrl || '').trim(),
      regBannerUrl: (draftSettings.regBannerUrl || '').trim(),
      depositBannerUrl: (draftSettings.depositBannerUrl || '').trim(),
      depositTitle: (draftSettings.depositTitle || '').trim(),
      depositNotice: (draftSettings.depositNotice || '').trim(),
      withdrawBannerUrl: (draftSettings.withdrawBannerUrl || '').trim(),
      withdrawTitle: (draftSettings.withdrawTitle || '').trim(),
      withdrawNotice: (draftSettings.withdrawNotice || '').trim(),
    };

    try {
      await adminSaveSiteSettingsToFirestore(cleaned);
      await adminSaveSecretsToFirestore(draftSecrets);
      if (firebaseUser) {
        const idToken = await firebaseUser.getIdToken().catch(() => '');
        if (idToken) {
          await syncTelegramConfigToServer({
            idToken,
            token: draftSecrets.notifyTelegramBotToken,
            chatId: draftSecrets.notifyTelegramChatId,
            enabled: cleaned.notifyTelegramEnabled !== false,
          });
        }
      }
      saveSiteSettings(cleaned);
      onUpdateSiteSettings(cleaned);
      setDraftSettings(cleaned);
      playSuccessSound();
      setStatusMsg('সকল সেটিংস (পেমেন্ট, লোগো, ব্যানার ও নোটিফিকেশন) Firebase-এ স্থায়ীভাবে সেভ ও লাইভে আপডেট হয়েছে!');
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'Firebase-এ সেটিংস সেভ ব্যর্থ হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করুন।');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveNtfyConfig = async (): Promise<boolean> => {
    try {
      const cleanTopic = (draftSecrets.notifyNtfyTopic || '').trim();
      const cleanServer = (draftSecrets.notifyNtfyServer || 'https://ntfy.sh').trim() || 'https://ntfy.sh';
      const nextSettings: SiteSettings = {
        ...siteSettings,
        notifyNtfyEnabled: draftSettings.notifyNtfyEnabled !== false,
        notifyNtfyTopic: cleanTopic,
        notifyNtfyServer: cleanServer,
      };
      const cleanedSecrets: AdminSecretSettings = {
        ...draftSecrets,
        notifyNtfyTopic: cleanTopic,
        notifyNtfyServer: cleanServer,
      };
      await adminSaveSecretsToFirestore(cleanedSecrets);
      await adminSaveSiteSettingsToFirestore(nextSettings);
      if (cleanedSecrets.notifyNtfyTopic) {
        clearStarterNtfyTopic();
      }
      saveSiteSettings(nextSettings);
      onUpdateSiteSettings(nextSettings);
      setDraftSecrets(cleanedSecrets);
      setDraftSettings((prev) => ({
        ...prev,
        notifyNtfyEnabled: nextSettings.notifyNtfyEnabled,
        notifyNtfyTopic: cleanTopic,
        notifyNtfyServer: cleanServer,
      }));
      playSuccessSound();
      setStatusMsg('ntfy গোপন পুশ চ্যানেলের সেটিংস Firebase-এ স্থায়ীভাবে সেভ হয়েছে!');
      return true;
    } catch (err) {
      playErrorSound();
      setStatusMsg(
        err instanceof Error ? err.message : 'ntfy সেটিংস সেভ করতে সমস্যা হয়েছে।'
      );
      return false;
    }
  };

  const handleSaveTelegramConfig = async (
    override?: Partial<AdminSecretSettings>
  ): Promise<boolean> => {
    try {
      const cleanToken = (
        override?.notifyTelegramBotToken ?? draftSecrets.notifyTelegramBotToken
      ).trim();
      const cleanChatId = (
        override?.notifyTelegramChatId ?? draftSecrets.notifyTelegramChatId
      ).trim();
      const nextSettings: SiteSettings = {
        ...siteSettings,
        notifyTelegramEnabled: draftSettings.notifyTelegramEnabled !== false,
      };
      const cleanedSecrets: AdminSecretSettings = {
        ...draftSecrets,
        notifyTelegramBotToken: cleanToken,
        notifyTelegramChatId: cleanChatId,
      };
      await adminSaveSecretsToFirestore(cleanedSecrets);
      if (nextSettings.notifyTelegramEnabled !== siteSettings.notifyTelegramEnabled) {
        await adminSaveSiteSettingsToFirestore(nextSettings);
      }
      if (firebaseUser) {
        const idToken = await firebaseUser.getIdToken().catch(() => '');
        if (idToken) {
          await syncTelegramConfigToServer({
            idToken,
            token: cleanToken,
            chatId: cleanChatId,
            enabled: nextSettings.notifyTelegramEnabled !== false,
          });
        }
      }
      saveSiteSettings(nextSettings);
      onUpdateSiteSettings(nextSettings);
      setDraftSecrets(cleanedSecrets);
      draftSecretsRef.current = cleanedSecrets;
      playSuccessSound();
      setStatusMsg('টেলিগ্রাম বট টোকেন ও চ্যাট আইডি স্থায়ীভাবে সেভ হয়েছে এবং অটো অ্যালার্ট চালু হয়েছে!');
      return true;
    } catch (err) {
      playErrorSound();
      setStatusMsg(
        err instanceof Error ? err.message : 'টেলিগ্রাম সেটিংস সেভ করতে সমস্যা হয়েছে।'
      );
      return false;
    }
  };

  const persistQuickPartialSettings = async (patch: Partial<SiteSettings>, message: string) => {
    const next: SiteSettings = { ...siteSettings, ...patch };
    try {
      await adminSaveSiteSettingsToFirestore(next);
      saveSiteSettings(next);
      onUpdateSiteSettings(next);
      setDraftSettings(next);
      playSuccessSound();
      setStatusMsg(message);
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'Firebase-এ আপডেট ব্যর্থ হয়েছে।');
    }
  };

  const handleSaveGames = async (overrides: GameOverrideItem[]) => {
    await persistQuickPartialSettings(
      { gameOverrides: overrides },
      'গেম ক্যাটালগ পরিবর্তন লাইভে আপডেট হয়েছে!'
    );
  };

  const handleSaveTutorials = async (tutorials: TutorialGuide[]) => {
    await persistQuickPartialSettings(
      { tutorials },
      'ভিডিও গাইড তালিকা লাইভে আপডেট হয়েছে!'
    );
  };

  const handleSaveMoreGamesUrl = async (
    rawUrl: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const trimmed = rawUrl.trim();
    const normalized = trimmed ? normalizeExternalSiteUrl(trimmed) : '';
    if (trimmed && !normalized) {
      playErrorSound();
      const msg = 'সঠিক ওয়েবসাইট লিংক দিন (যেমন: https://11xbdt.win)।';
      setStatusMsg(msg);
      return { ok: false, error: msg };
    }
    const next: SiteSettings = {
      ...siteSettings,
      mainSiteUrl: normalized,
      showMoreGamesButton: draftSettings.showMoreGamesButton,
    };
    try {
      await adminSaveMoreGamesUrlToFirestore(
        normalized,
        draftSettings.showMoreGamesButton,
        next
      );
      saveSiteSettings(next);
      onUpdateSiteSettings(next);
      setDraftSettings(next);
      playSuccessSound();
      setStatusMsg(
        normalized
          ? `আরো গেম লিংক সফলভাবে আপডেট হয়েছে: ${normalized}`
          : 'আরো গেম লিংক খালি করা হয়েছে (ডিফল্ট লিংক চালু থাকবে)।'
      );
      return { ok: true };
    } catch (err) {
      playErrorSound();
      const rawErr = err instanceof Error ? err.message : '';
      let msg = 'Firebase-এ লিংক সেভ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।';
      if (rawErr.includes('Missing or insufficient permissions')) {
        msg = 'লিংক সেভ করার অনুমতি নেই — অনুগ্রহ করে অ্যাডমিন জিমেইল দিয়ে পুনরায় সাইন-ইন করে চেষ্টা করুন।';
      } else if (rawErr) {
        msg = 'লিংক সেভ করা যায়নি। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।';
      }
      setStatusMsg(msg);
      return { ok: false, error: msg };
    }
  };

  const handleToggleTicketStatus = async (ticket: SupportTicket) => {
    const nextStatus: 'OPEN' | 'RESOLVED' =
      ticket.status === 'OPEN' ? 'RESOLVED' : 'OPEN';
    try {
      await adminUpdateSupportTicketStatus(ticket.id, nextStatus);
      setLocalTickets((prev) => {
        const next = prev.map((t) =>
          t.id === ticket.id ? { ...t, status: nextStatus } : t
        );
        saveSupportTicketsList(next);
        return next;
      });
      setSupportTickets((prev) => {
        const next = prev.map((t) =>
          t.id === ticket.id ? { ...t, status: nextStatus } : t
        );
        saveCachedAdminSupportTickets(next);
        return next;
      });
      playSuccessSound();
      setStatusMsg(
        nextStatus === 'RESOLVED'
          ? 'সাপোর্ট মেসেজ সমাধান হিসেবে চিহ্নিত হয়েছে।'
          : 'সাপোর্ট মেসেজ পুনরায় ওপেন করা হয়েছে।'
      );
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'আপডেট ব্যর্থ হয়েছে।');
    }
  };

  const handleDeleteTicket = async (ticketId: string) => {
    try {
      await adminDeleteSupportTicket(ticketId);
      setLocalTickets((prev) => {
        const next = prev.filter((t) => t.id !== ticketId);
        saveSupportTicketsList(next);
        return next;
      });
      setSupportTickets((prev) => {
        const next = prev.filter((t) => t.id !== ticketId);
        saveCachedAdminSupportTickets(next);
        return next;
      });
      playClickSound();
      setStatusMsg('সাপোর্ট মেসেজ ডিলিট করা হয়েছে।');
    } catch (err) {
      playErrorSound();
      setStatusMsg(err instanceof Error ? err.message : 'ডিলিট ব্যর্থ হয়েছে।');
    }
  };

  const handleDownloadCsv = () => {
    const userMap = new Map(displayedUsers.map((u) => [u.uid, u]));
    const headers = [
      'Transaction ID',
      'Username',
      'User ID',
      'Type',
      'Title',
      'Method',
      'Phone',
      'TrxID',
      'Amount',
      'Status',
      'Date',
    ];
    const rows = allTxs.map((t) => {
      const usr = userMap.get(t.userId);
      return [
        t.id,
        usr?.username || 'Player',
        t.userId,
        t.type,
        t.title,
        t.method || '-',
        t.senderPhone || t.receiverPhone || '-',
        t.trxId || '-',
        t.amount,
        t.status,
        t.date,
      ];
    });
    exportRowsToCsv(`11xbdts_sheet_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    playSuccessSound();
  };

  const navSections: {
    id: AdminSection;
    label: string;
    subLabel: string;
    badge?: number;
    badgeTone?: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    {
      id: 'dashboard',
      label: 'ড্যাশবোর্ড',
      subLabel: 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'registrations',
      label: 'রেজিস্ট্রেশন',
      subLabel: 'Registrations',
      badge: displayedUsers.length,
      icon: Users,
    },
    {
      id: 'referrals',
      label: 'রেফারেল কোড',
      subLabel: 'Referral Codes',
      badge: pendingAffiliateCount > 0 ? pendingAffiliateCount : activeReferralCodesCount,
      badgeTone:
        pendingAffiliateCount > 0
          ? 'bg-amber-500/25 text-amber-300'
          : 'bg-emerald-500/20 text-emerald-300',
      icon: Share2,
    },
    {
      id: 'deposits',
      label: 'ডিপোজিট',
      subLabel: 'Deposits',
      badge: pendingDepositCount,
      icon: ArrowDownToLine,
    },
    {
      id: 'withdrawals',
      label: 'উইথড্র',
      subLabel: 'Withdrawals',
      badge: pendingWithdrawCount,
      icon: CircleDollarSign,
    },
    {
      id: 'live-sheet',
      label: 'হিসাব শিট',
      subLabel: 'Live Sheet',
      icon: FileSpreadsheet,
    },
    {
      id: 'games',
      label: 'গেম',
      subLabel: 'Games',
      badge: effectiveGamesCount,
      badgeTone: 'bg-indigo-500/25 text-indigo-200',
      icon: Gamepad2,
    },
    {
      id: 'tutorials',
      label: 'ভিডিও গাইড',
      subLabel: 'Tutorials',
      icon: Video,
    },
    {
      id: 'support',
      label: 'সাপোর্ট',
      subLabel: 'Support',
      badge: openTicketsCount,
      icon: MessageSquare,
    },
    {
      id: 'moderator',
      label: 'মডারেটর প্যানেল',
      subLabel: 'Moderator',
      icon: UserCog,
    },
    {
      id: 'settings',
      label: 'সেটিংস',
      subLabel: 'Settings',
      icon: Settings,
    },
  ];

  const activeSectionMeta =
    navSections.find((s) => s.id === activeSection) || navSections[0];

  const selectSection = (id: AdminSection) => {
    playClickSound();
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="max-w-md mx-auto bg-[#111622] border border-amber-500/25 rounded-2xl p-8 text-center space-y-3 shadow-xl">
        <ShieldCheck className="w-10 h-10 text-amber-400 mx-auto" />
        <h2 className="text-base font-black text-white">অ্যাডমিন সেশন যাচাই হচ্ছে...</h2>
        <p className="text-xs text-slate-400">অনুগ্রহ করে একটু অপেক্ষা করুন।</p>
      </div>
    );
  }

  if (!isAdminVerified || !isPanelUnlocked) {
    return (
      <AdminAuthGate
        logoUrl={siteSettings.siteLogoUrl?.trim() || DEFAULT_SITE_LOGO_URL}
        siteName={siteSettings.siteName || '11xbdts'}
        isCloudAdminVerified={isAdminVerified}
        loadingCloudCreds={isAdminVerified && (!panelCredsLoaded || loadingPanelCreds)}
        loadingGoogleAuth={loadingAuth}
        wrongEmailSignedIn={firebaseUser && !isAdminVerified ? firebaseUser.email : null}
        statusMsg={statusMsg}
        unauthorizedHost={unauthorizedHost}
        popupIssue={popupIssue}
        storageIssue={storageIssue}
        preferRedirect={isRedirectPreferredBrowser()}
        storedCreds={panelCreds}
        adminEmail={firebaseUser?.email}
        pendingLogin={pendingLogin}
        onClearPendingLogin={() => setPendingLogin(null)}
        onRequestGoogleAuth={handleGoogleLogin}
        onRequestGooglePopup={handleGooglePopupLogin}
        onRequestGoogleRedirect={handleGoogleRedirectLogin}
        onCredentialsSaved={(creds) => setPanelCreds(creds)}
        onUnlocked={(creds) => {
          setIsPanelUnlocked(true);
          if (creds?.username && creds?.password) {
            try {
              window.localStorage.setItem('11xbdts_admin_last_user_v1', creds.username.trim());
            } catch {
              // ignore storage errors
            }
            setPendingSaveAdminCreds({
              identifier: creds.username.trim(),
              password: creds.password,
              displayName: `${siteSettings.siteName || '11xbdts'} Admin`,
            });
          }
        }}
        onBackHome={onBackHome}
        onGoogleSignOut={() => {
          setPendingLogin(null);
          setPendingSaveAdminCreds(null);
          setIsPanelUnlocked(false);
          signOut(auth);
        }}
      />
    );
  }

  const renderSidebarContent = () => (
    <div className="flex flex-col justify-between h-full space-y-4">
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-white/10">
          <img
            src={siteSettings.siteLogoUrl?.trim() || DEFAULT_SITE_LOGO_URL}
            alt={siteSettings.siteName}
            className="h-8 w-auto max-w-[120px] object-contain"
            referrerPolicy="no-referrer"
          />
          <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/35 text-amber-300 text-[10px] font-black tracking-wider">
            ADMIN
          </span>
        </div>

        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
          ম্যানেজমেন্ট মেনু
        </div>

        <nav className="space-y-1">
          {navSections.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSection(item.id)}
                className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] text-slate-950 font-black shadow-md shadow-amber-500/20'
                    : 'text-slate-300 hover:bg-white/6 hover:text-amber-200'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-slate-950' : 'text-amber-400'}`}
                  />
                  <span className="truncate">{item.label}</span>
                  <span
                    className={`text-[10px] hidden xl:inline ${
                      active ? 'text-slate-900/70' : 'text-slate-500'
                    }`}
                  >
                    ({item.subLabel})
                  </span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black tabular-nums shrink-0 ${
                      active
                        ? 'bg-slate-950/20 text-slate-950'
                        : item.badgeTone || 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-3 border-t border-white/10 space-y-1.5 text-xs">
        <button
          type="button"
          onClick={onBackHome}
          className="w-full px-3 py-2 rounded-xl bg-white/6 hover:bg-white/12 text-slate-200 font-bold flex items-center justify-between cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
            <span>মূল ওয়েবসাইট ভিজিট</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            setIsPanelUnlocked(false);
            setMobileMenuOpen(false);
          }}
          className="w-full px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5 text-amber-400" />
          <span>প্যানেল লক করুন</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setIsPanelUnlocked(false);
            signOut(auth);
          }}
          className="w-full px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>সম্পূর্ণ লগআউট</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto">
      <SavePasswordPopup
        pendingCreds={pendingSaveAdminCreds}
        title="অ্যাডমিন লগইন সেভ করবেন?"
        subtitle="পরবর্তী লগইনের জন্য ব্রাউজার পাসওয়ার্ড ম্যানেজারে সেভ রাখুন"
        onSave={() => {
          if (pendingSaveAdminCreds) {
            try {
              window.localStorage.setItem(
                '11xbdts_admin_last_user_v1',
                pendingSaveAdminCreds.identifier
              );
            } catch {
              // ignore
            }
            promptBrowserSaveAccount(
              pendingSaveAdminCreds.identifier,
              pendingSaveAdminCreds.password,
              pendingSaveAdminCreds.displayName
            );
          }
          setPendingSaveAdminCreds(null);
        }}
        onDismiss={() => setPendingSaveAdminCreds(null)}
      />
      {/* Mobile Left Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-[#0D131F] border-r border-amber-500/30 p-4 overflow-y-auto shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3 right-3 p-1.5 rounded-lg bg-white/8 text-slate-300 hover:text-white cursor-pointer"
              aria-label="মেনু বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="lg:flex lg:items-start lg:gap-5">
        {/* Desktop Persistent Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-20 bg-[#111622] border border-white/10 rounded-2xl p-4 shadow-xl">
          {renderSidebarContent()}
        </aside>

        {/* Right Main Panel */}
        <div className="flex-1 min-w-0 space-y-4">
          {/* Top Bar */}
          <div className="bg-[#111622] border border-white/10 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setMobileMenuOpen(true);
                }}
                aria-label="মেনু খুলুন"
                className="lg:hidden w-10 h-10 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-300 flex items-center justify-center cursor-pointer shrink-0"
              >
                <MoreVertical className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <activeSectionMeta.icon className="w-5 h-5 text-amber-400 shrink-0" />
                  <span>{activeSectionMeta.label}</span>
                </h1>
                <p className="text-[11px] text-slate-400">
                  {activeSectionMeta.subLabel} · রিয়েল-টাইম অ্যাডমিন কন্ট্রোল
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onBackHome}
                className="px-3 py-2 rounded-xl bg-[#0A0E17] hover:bg-white/10 border border-white/15 text-slate-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                <span>ওয়েবসাইট</span>
              </button>

              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0A0E17] border border-emerald-500/25 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="leading-tight">
                  <div className="font-black text-white text-[11px]">অ্যাডমিনিস্ট্রেটর</div>
                  <div className="text-[10px] text-slate-400 truncate max-w-[150px]">
                    {firebaseUser?.email}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {statusMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold flex items-center justify-between gap-2">
              <span>{statusMsg}</span>
              <button
                type="button"
                onClick={() => setStatusMsg('')}
                className="text-emerald-200/70 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeSection === 'dashboard' && (
            <AdminDashboardSection
              siteName={siteSettings.siteName}
              users={displayedUsers}
              depositTxs={depositTxs}
              withdrawTxs={withdrawTxs}
              allTxs={allTxs}
              activeReferralsCount={activeReferralCodesCount}
              onNavigateSection={selectSection}
              onSyncLocal={handleSyncLocal}
              onDownloadCsv={handleDownloadCsv}
            />
          )}

          {activeSection === 'registrations' && (
            <AdminRegistrationsSection
              users={displayedUsers}
              editBalances={editBalances}
              editVips={editVips}
              editReferrals={editReferrals}
              editWinRates={editWinRates}
              globalWinRateEnabled={Boolean(siteSettings.globalWinRateEnabled)}
              globalWinRatePercent={siteSettings.globalWinRatePercent ?? 25}
              onChangeBalanceInput={(uid, val) =>
                setEditBalances((prev) => ({ ...prev, [uid]: val }))
              }
              onChangeVipInput={(uid, val) =>
                setEditVips((prev) => ({ ...prev, [uid]: val }))
              }
              onChangeReferralInput={(uid, val) =>
                setEditReferrals((prev) => ({ ...prev, [uid]: val }))
              }
              onChangeWinRateInput={(uid, val) =>
                setEditWinRates((prev) => ({ ...prev, [uid]: val }))
              }
              onSaveBalance={handleSaveBalance}
              onDirectTransaction={handleDirectTransaction}
              onSaveVip={handleSaveVip}
              onSaveReferral={handleSaveUserReferral}
              onSaveWinRate={handleSaveUserWinRate}
              onToggleSuspend={handleToggleUserSuspend}
              onDeleteUser={handleDeleteUser}
              onResetPassword={handleResetUserPassword}
              onSyncAllLogins={handleSyncLocal}
              syncingLogins={syncingLogins}
            />
          )}

          {activeSection === 'referrals' && (
            <AdminReferralsSection
              referralCodes={referralCodes}
              affiliateRequests={affiliateRequests}
              users={displayedUsers}
              onCreateReferralCode={handleCreateReferralCode}
              onUpdateReferralCode={handleUpdateReferralCode}
              onDeleteReferralCode={handleDeleteReferralCode}
              onApproveAffiliateRequest={handleApproveAffiliateRequest}
              onRejectAffiliateRequest={handleRejectAffiliateRequest}
              onDeleteAffiliateRequest={handleDeleteAffiliateRequest}
            />
          )}

          {activeSection === 'deposits' && (
            <AdminTransactionsSection
              mode="deposit"
              txs={depositTxs}
              users={displayedUsers}
              siteSettings={siteSettings}
              processingTxId={processingTxId}
              onApproveTx={handleApproveTx}
              onRejectTx={handleRejectTx}
              onChangeTxStatus={handleChangeTxStatus}
              onDeleteTx={handleDeleteTx}
              onDirectTransaction={handleDirectTransaction}
            />
          )}

          {activeSection === 'withdrawals' && (
            <AdminTransactionsSection
              mode="withdraw"
              txs={withdrawTxs}
              users={displayedUsers}
              siteSettings={siteSettings}
              processingTxId={processingTxId}
              onApproveTx={handleApproveTx}
              onRejectTx={handleRejectTx}
              onChangeTxStatus={handleChangeTxStatus}
              onDeleteTx={handleDeleteTx}
              onDirectTransaction={handleDirectTransaction}
            />
          )}

          {activeSection === 'live-sheet' && (
            <AdminLiveSheetSection allTxs={allTxs} users={displayedUsers} />
          )}

          {activeSection === 'games' && (
            <AdminGamesSection
              overrides={siteSettings.gameOverrides || []}
              onSaveOverrides={handleSaveGames}
              onVisitHome={onBackHome}
            />
          )}

          {activeSection === 'tutorials' && (
            <AdminTutorialsSection
              tutorials={siteSettings.tutorials || []}
              onSaveTutorials={handleSaveTutorials}
            />
          )}

          {activeSection === 'support' && (
            <AdminSupportSection
              tickets={allSupportTickets}
              siteSettings={siteSettings}
              onGoSettings={() => selectSection('settings')}
              onToggleStatus={handleToggleTicketStatus}
              onDeleteTicket={handleDeleteTicket}
            />
          )}

          {activeSection === 'moderator' && (
            <AdminModeratorSection
              allTxs={allTxs}
              users={displayedUsers}
              onStatusMsg={(msg) => setStatusMsg(msg)}
            />
          )}

          {activeSection === 'settings' && (
            <AdminSettingsSection
              draftSettings={draftSettings}
              setDraftSettings={setDraftSettings}
              draftSecrets={draftSecrets}
              setDraftSecrets={setDraftSecrets}
              saving={savingSettings}
              onSaveAll={handleSaveSiteSettings}
              onSaveNtfy={handleSaveNtfyConfig}
              onSaveTelegram={handleSaveTelegramConfig}
              onSaveMoreGamesUrl={handleSaveMoreGamesUrl}
              onResetDefaults={() => {
                playClickSound();
                setDraftSettings(DEFAULT_SITE_SETTINGS);
              }}
              onOpenTutorials={() => selectSection('tutorials')}
              onStatusMsg={(msg) => setStatusMsg(msg)}
              panelCreds={panelCreds}
              onPanelCredsUpdated={(creds) => setPanelCreds(creds)}
            />
          )}
        </div>
      </div>
    </div>
  );
};
