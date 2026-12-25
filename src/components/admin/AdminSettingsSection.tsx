import React, { useEffect, useRef, useState } from 'react';
import {
  Video,
  MessageCircle,
  Send,
  Bell,
  Wallet,
  ArrowDownToLine,
  Building2,
  Image as ImageIcon,
  Upload,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Globe,
  Sparkles,
  Copy,
  Check,
  HelpCircle,
} from 'lucide-react';
import {
  StoredAdminPanelCredentials,
  createAdminPanelCredentials,
  validateAdminCredentialInputs,
  verifyAdminPanelCredentials,
} from '../../utils/adminCredentials';
import { adminSavePanelCredentials } from '../../services/firestoreSync';
import { playErrorSound, playSuccessSound } from '../../utils/audio';
import { auth } from '../../firebase';
import {
  getNotificationStatus,
  sendAdminTestAlert,
  sendNtfyTestAlert,
  generateSecretNtfyTopic,
  getOrCreateStarterNtfyTopic,
  isValidNtfyTopic,
  normalizeNtfyServerUrl,
  NotifyStatusResponse,
} from '../../utils/notify';
import { DEFAULT_TRUST_TICKER_BN } from '../LiveTicker';
import {
  SiteSettings,
  AdminSecretSettings,
  PaymentMethod,
  AccountChannelType,
} from '../../types';
import { DEFAULT_SITE_LOGO_URL, resolveMoreGamesUrl } from '../../utils/storage';
import heroBannerImg from '../../assets/images/11xbdts_hero_banner.jpg';
import { buildWhatsAppHref, compressImageFile } from './adminTypes';
import { PaymentLogoBadge } from '../PaymentLogos';

interface AdminSettingsSectionProps {
  draftSettings: SiteSettings;
  setDraftSettings: React.Dispatch<React.SetStateAction<SiteSettings>>;
  draftSecrets: AdminSecretSettings;
  setDraftSecrets: React.Dispatch<React.SetStateAction<AdminSecretSettings>>;
  saving: boolean;
  onSaveAll: (e: React.FormEvent) => Promise<void>;
  onSaveNtfy: () => Promise<boolean>;
  onSaveTelegram: (override?: Partial<AdminSecretSettings>) => Promise<boolean>;
  onSaveMoreGamesUrl?: (rawUrl: string) => Promise<{ ok: boolean; error?: string }>;
  onResetDefaults: () => void;
  onOpenTutorials: () => void;
  onStatusMsg: (msg: string) => void;
  panelCreds: StoredAdminPanelCredentials | null;
  onPanelCredsUpdated: (creds: StoredAdminPanelCredentials) => void;
}

export const AdminSettingsSection: React.FC<AdminSettingsSectionProps> = ({
  draftSettings,
  setDraftSettings,
  draftSecrets,
  setDraftSecrets,
  saving,
  onSaveAll,
  onSaveNtfy,
  onSaveTelegram,
  onSaveMoreGamesUrl,
  onResetDefaults,
  onOpenTutorials,
  onStatusMsg,
  panelCreds,
  onPanelCredsUpdated,
}) => {
  const [oldAdminUser, setOldAdminUser] = useState('');
  const [oldAdminPass, setOldAdminPass] = useState('');
  const [newAdminUser, setNewAdminUser] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmAdminPass, setConfirmAdminPass] = useState('');
  const [showCredPass, setShowCredPass] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);
  const [credError, setCredError] = useState('');
  const [credSuccess, setCredSuccess] = useState('');

  const handleChangeAdminCredentials = async () => {
    setCredError('');
    setCredSuccess('');
    if (!panelCreds) {
      setCredError('আগে অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড সেট করুন।');
      return;
    }
    if (!oldAdminUser.trim() || !oldAdminPass) {
      playErrorSound();
      setCredError('আগে পুরাতন ইউজারনেম এবং পুরাতন পাসওয়ার্ড দিন।');
      return;
    }
    const validation = validateAdminCredentialInputs(newAdminUser, newAdminPass, confirmAdminPass);
    if (!validation.ok) {
      playErrorSound();
      setCredError(validation.error);
      return;
    }
    setSavingCreds(true);
    try {
      const ok = await verifyAdminPanelCredentials(oldAdminUser, oldAdminPass, panelCreds);
      if (!ok) {
        playErrorSound();
        setCredError('পুরাতন ইউজারনেম অথবা পুরাতন পাসওয়ার্ড সঠিক নয়।');
        return;
      }
      const nextCreds = await createAdminPanelCredentials(validation.username, newAdminPass);
      await adminSavePanelCredentials(nextCreds);
      onPanelCredsUpdated(nextCreds);
      setOldAdminUser('');
      setOldAdminPass('');
      setNewAdminUser('');
      setNewAdminPass('');
      setConfirmAdminPass('');
      playSuccessSound();
      const msg = 'অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!';
      setCredSuccess(msg);
      onStatusMsg(msg);
    } catch (err) {
      playErrorSound();
      setCredError(err instanceof Error ? err.message : 'পরিবর্তন করতে সমস্যা হয়েছে।');
    } finally {
      setSavingCreds(false);
    }
  };
  const [selectedGateway, setSelectedGateway] = useState<PaymentMethod>('বিকাশ');
  const [testingTg, setTestingTg] = useState(false);
  const [tgFeedback, setTgFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [savingMoreUrl, setSavingMoreUrl] = useState(false);
  const [moreUrlFeedback, setMoreUrlFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [testingDual, setTestingDual] = useState(false);
  const [testingNtfy, setTestingNtfy] = useState(false);
  const [savingNtfy, setSavingNtfy] = useState(false);
  const [copiedNtfyTopic, setCopiedNtfyTopic] = useState(false);
  const [showNtfyToken, setShowNtfyToken] = useState(false);
  const [ntfyFeedback, setNtfyFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [notifyStatus, setNotifyStatus] = useState<NotifyStatusResponse>({
    telegramConfigured: false,
    ntfyConfigured: false,
  });

  useEffect(() => {
    let active = true;
    getNotificationStatus().then((st) => {
      if (active) setNotifyStatus(st);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setDraftSecrets((prev) => {
      if ((prev.notifyNtfyTopic || '').trim()) return prev;
      return {
        ...prev,
        notifyNtfyTopic: getOrCreateStarterNtfyTopic(),
        notifyNtfyServer: prev.notifyNtfyServer?.trim() || 'https://ntfy.sh',
      };
    });
  }, []);

  const handleGenerateNtfyTopic = () => {
    const nextTopic = generateSecretNtfyTopic();
    setDraftSecrets((prev) => ({
      ...prev,
      notifyNtfyTopic: nextTopic,
      notifyNtfyServer: prev.notifyNtfyServer?.trim() || 'https://ntfy.sh',
    }));
    setCopiedNtfyTopic(false);
    setNtfyFeedback({
      ok: true,
      text: `নতুন গোপন টপিক তৈরি হয়েছে: ${nextTopic} — কার্যকর করতে “সেভ করুন” বাটনে চাপুন।`,
    });
  };

  const handleCopyNtfyTopic = async () => {
    const topic = (draftSecrets.notifyNtfyTopic || '').trim();
    if (!topic) {
      setNtfyFeedback({ ok: false, text: 'কপি করার আগে টপিক নাম লিখুন বা নতুন টপিক বানান।' });
      return;
    }
    try {
      await navigator.clipboard.writeText(topic);
      setCopiedNtfyTopic(true);
      onStatusMsg(`ntfy টপিক কপি হয়েছে: ${topic}`);
      setTimeout(() => setCopiedNtfyTopic(false), 2000);
    } catch {
      setNtfyFeedback({ ok: false, text: 'কপি করা যায়নি, অনুগ্রহ করে হাতে কপি করুন।' });
    }
  };

  const handleTestNtfyOnly = async () => {
    setTestingNtfy(true);
    setNtfyFeedback(null);
    try {
      const topic = (draftSecrets.notifyNtfyTopic || '').trim();
      const server = (draftSecrets.notifyNtfyServer || 'https://ntfy.sh').trim();
      const accessToken = (draftSecrets.notifyNtfyAccessToken || '').trim();
      if (!isValidNtfyTopic(topic)) {
        playErrorSound();
        const msg = 'বৈধ গোপন টপিক নাম দিন অথবা “নতুন গোপন টপিক বানান” চাপুন।';
        setNtfyFeedback({ ok: false, text: msg });
        onStatusMsg(msg);
        return;
      }
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : undefined;
      const res = await sendNtfyTestAlert({
        idToken,
        ntfy: { topic, server, accessToken },
      });
      if (res.ok) {
        playSuccessSound();
        const msg = `ntfy টেস্ট নোটিফিকেশন সফলভাবে “${topic}” চ্যানেলে পাঠানো হয়েছে!`;
        setNtfyFeedback({ ok: true, text: msg });
        onStatusMsg(msg);
      } else {
        playErrorSound();
        const msg = res.error || 'ntfy টেস্ট নোটিফিকেশন পাঠানো যায়নি।';
        setNtfyFeedback({ ok: false, text: msg });
        onStatusMsg(msg);
      }
    } catch {
      playErrorSound();
      const msg = 'ntfy টেস্ট নোটিফিকেশন পাঠাতে সমস্যা হয়েছে।';
      setNtfyFeedback({ ok: false, text: msg });
      onStatusMsg(msg);
    } finally {
      setTestingNtfy(false);
    }
  };

  const handleSaveNtfyOnly = async () => {
    setNtfyFeedback(null);
    const topic = (draftSecrets.notifyNtfyTopic || '').trim();
    if (topic && !isValidNtfyTopic(topic)) {
      playErrorSound();
      const msg = 'টপিক নামে শুধু ইংরেজি অক্ষর, সংখ্যা, - বা _ ব্যবহার করুন (কমপক্ষে ৩ অক্ষর)।';
      setNtfyFeedback({ ok: false, text: msg });
      onStatusMsg(msg);
      return;
    }
    const server = (draftSecrets.notifyNtfyServer || '').trim();
    if (server && !/^https:\/\/.+/i.test(server)) {
      playErrorSound();
      const msg = 'সার্ভার URL অবশ্যই https:// দিয়ে শুরু হতে হবে (ডিফল্ট: https://ntfy.sh)।';
      setNtfyFeedback({ ok: false, text: msg });
      onStatusMsg(msg);
      return;
    }
    setSavingNtfy(true);
    try {
      const ok = await onSaveNtfy();
      if (ok) {
        setNtfyFeedback({
          ok: true,
          text: 'ntfy গোপন পুশ চ্যানেলের সেটিংস সফলভাবে সেভ হয়েছে!',
        });
      }
    } finally {
      setSavingNtfy(false);
    }
  };

  const handleTestDualNotifications = async () => {
    setTestingDual(true);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        onStatusMsg('টেস্ট নোটিফিকেশন পাঠাতে আগে Google দিয়ে অ্যাডমিন যাচাই করুন।');
        return;
      }
      const idToken = await currentUser.getIdToken();
      const ntfyTopic = (draftSecrets.notifyNtfyTopic || '').trim();
      const res = await sendAdminTestAlert(
        idToken,
        ntfyTopic
          ? {
              topic: ntfyTopic,
              server: draftSecrets.notifyNtfyServer || 'https://ntfy.sh',
              accessToken: draftSecrets.notifyNtfyAccessToken || '',
            }
          : undefined
      );
      const st = await getNotificationStatus();
      setNotifyStatus(st);

      const tgLabel = res.telegram.ok
        ? 'Telegram: সফল'
        : res.telegram.skipped
          ? 'Telegram: সেট করা হয়নি'
          : `Telegram: ব্যর্থ (${res.telegram.error || 'ত্রুটি'})`;
      const ntfyLabel = res.ntfy.ok
        ? 'ntfy: সফল'
        : res.ntfy.skipped
          ? 'ntfy: সেট করা হয়নি'
          : `ntfy: ব্যর্থ (${res.ntfy.error || 'ত্রুটি'})`;

      if (res.ok) playSuccessSound();
      else playErrorSound();
      onStatusMsg(`${tgLabel} | ${ntfyLabel}`);
    } catch {
      playErrorSound();
      onStatusMsg('টেস্ট নোটিফিকেশন পাঠাতে সমস্যা হয়েছে।');
    } finally {
      setTestingDual(false);
    }
  };

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const heroInputRef = useRef<HTMLInputElement | null>(null);
  const regInputRef = useRef<HTMLInputElement | null>(null);
  const depInputRef = useRef<HTMLInputElement | null>(null);
  const wdInputRef = useRef<HTMLInputElement | null>(null);

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field:
      | 'siteLogoUrl'
      | 'heroBannerUrl'
      | 'regBannerUrl'
      | 'depositBannerUrl'
      | 'withdrawBannerUrl',
    maxW: number,
    maxH: number,
    maxLen: number
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, maxW, maxH, maxLen);
      setDraftSettings((prev) => ({ ...prev, [field]: dataUrl }));
      onStatusMsg('নতুন ছবি লোড হয়েছে — সংরক্ষণ করতে নিচের "সকল সেটিংস সেভ করুন" বাটনে চাপুন।');
    } catch (err) {
      onStatusMsg(err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ হয়েছে।');
    } finally {
      e.target.value = '';
    }
  };

  const handleTestTelegramBot = async () => {
    const token = draftSecrets.notifyTelegramBotToken.trim();
    const chatId = draftSecrets.notifyTelegramChatId.trim();
    setTgFeedback(null);
    if (!token || !chatId) {
      const msg = 'আগে টেলিগ্রাম Bot Token এবং Chat ID লিখুন।';
      setTgFeedback({ ok: false, msg });
      onStatusMsg(msg);
      return;
    }
    setTestingTg(true);
    try {
      const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `✅ টেস্ট টেলিগ্রাম নোটিফিকেশন সফল!\nআপনার ওয়েবসাইটের (${draftSettings.siteName || '11xbdts'}) ডিপোজিট, উইথড্র ও রেজিস্ট্রেশন অ্যালার্ট এখন সক্রিয় আছে।`,
          disable_web_page_preview: true,
        }),
      });
      if (resp.ok) {
        const saved = await onSaveTelegram({
          notifyTelegramBotToken: token,
          notifyTelegramChatId: chatId,
        });
        const msg = saved
          ? 'টেলিগ্রাম টেস্ট মেসেজ সফলভাবে পাঠানো হয়েছে এবং টোকেন ও চ্যাট আইডি স্থায়ীভাবে সেভ হয়েছে!'
          : 'টেলিগ্রাম টেস্ট মেসেজ সফল হয়েছে! স্থায়ী করতে নিচে "সকল সেটিংস সেভ করুন" বাটনে চাপুন।';
        setTgFeedback({ ok: true, msg });
        onStatusMsg(msg);
      } else {
        const msg = 'টেলিগ্রাম বট টোকেন বা চ্যাট আইডি সঠিক নয়। অনুগ্রহ করে যাচাই করুন এবং বটে /start চাপুন।';
        setTgFeedback({ ok: false, msg });
        onStatusMsg(msg);
      }
    } catch {
      const msg = 'টেলিগ্রাম API সংযোগে সমস্যা হয়েছে।';
      setTgFeedback({ ok: false, msg });
      onStatusMsg(msg);
    } finally {
      setTestingTg(false);
    }
  };

  const gateways: {
    id: PaymentMethod;
    title: string;
    numberKey: 'bkashNumber' | 'nagadNumber' | 'rocketNumber' | 'bankAccountInfo' | 'upayNumber';
    typeKey:
      | 'bkashAccountType'
      | 'nagadAccountType'
      | 'rocketAccountType'
      | 'bankAccountType'
      | 'upayAccountType';
    enabledKey:
      | 'bkashEnabled'
      | 'nagadEnabled'
      | 'rocketEnabled'
      | 'bankEnabled'
      | 'upayEnabled';
    accent: string;
    brand?: 'bkash' | 'nagad' | 'rocket' | 'upay';
  }[] = [
    {
      id: 'বিকাশ',
      title: 'বিকাশ (bKash)',
      numberKey: 'bkashNumber',
      typeKey: 'bkashAccountType',
      enabledKey: 'bkashEnabled',
      accent: 'from-pink-600/30 to-rose-900/20 border-pink-500/45 text-pink-200',
      brand: 'bkash',
    },
    {
      id: 'নগদ',
      title: 'নগদ (Nagad)',
      numberKey: 'nagadNumber',
      typeKey: 'nagadAccountType',
      enabledKey: 'nagadEnabled',
      accent: 'from-orange-600/30 to-amber-900/20 border-orange-500/45 text-orange-200',
      brand: 'nagad',
    },
    {
      id: 'রকেট',
      title: 'রকেট (Rocket)',
      numberKey: 'rocketNumber',
      typeKey: 'rocketAccountType',
      enabledKey: 'rocketEnabled',
      accent: 'from-fuchsia-600/30 to-purple-900/20 border-fuchsia-500/45 text-fuchsia-200',
      brand: 'rocket',
    },
    {
      id: 'ব্যাংক',
      title: 'ব্যাংক ডিপোজিট',
      numberKey: 'bankAccountInfo',
      typeKey: 'bankAccountType',
      enabledKey: 'bankEnabled',
      accent: 'from-emerald-600/30 to-teal-900/20 border-emerald-500/45 text-emerald-200',
    },
    {
      id: 'উপায়',
      title: 'উপায় (Upay)',
      numberKey: 'upayNumber',
      typeKey: 'upayAccountType',
      enabledKey: 'upayEnabled',
      accent: 'from-sky-600/30 to-blue-900/20 border-sky-500/45 text-sky-200',
      brand: 'upay',
    },
  ];

  const activeGw = gateways.find((g) => g.id === selectedGateway) || gateways[0];
  const telegramHref = draftSettings.telegramSupport.trim().startsWith('http')
    ? draftSettings.telegramSupport.trim()
    : draftSettings.telegramSupport.trim()
      ? `https://t.me/${draftSettings.telegramSupport.trim().replace(/^@/, '')}`
      : '';

  return (
    <form onSubmit={onSaveAll} className="space-y-4">
      {/* Top Header */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black text-white">সিস্টেম ও পেমেন্ট সেটিংস</h2>
          <p className="text-xs text-slate-400">
            সাপোর্ট, অটো নোটিফিকেশন, ডিপোজিট ও উইথড্র সবকিছু এখান থেকে রিয়েল-টাইমে নিয়ন্ত্রণ করুন।
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenTutorials}
          className="px-3.5 py-2 rounded-xl bg-[#0A0E17] hover:bg-white/10 border border-white/15 text-amber-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Video className="w-3.5 h-3.5 text-amber-400" />
          <span>ভিডিও গাইড ম্যানেজ করুন →</span>
        </button>
      </div>

      {/* Section 1: Clean Support System */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
            <MessageCircle className="w-4 h-4" />
            <span>১. সাপোর্ট সিস্টেম</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            সাপোর্ট পেজে শুধুমাত্র হোয়াটসঅ্যাপ ও টেলিগ্রাম সাপোর্ট বাটন দেখাবে। নিচে আপনার সঠিক নম্বর ও ইউজারনেম দিন।
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* WhatsApp Support */}
          <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-emerald-500/20 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="font-black text-emerald-300 inline-flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5" />
                <span>হোয়াটসঅ্যাপ সাপোর্ট</span>
              </label>
              {draftSettings.whatsappNumber.replace(/[^\d]/g, '') && (
                <a
                  href={buildWhatsAppHref(draftSettings.whatsappNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/25 text-emerald-300 text-[10px] font-bold"
                >
                  টেস্ট চ্যাট
                </a>
              )}
            </div>
            <input
              type="text"
              maxLength={64}
              value={draftSettings.whatsappNumber}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, whatsappNumber: e.target.value }))
              }
              placeholder="+880 1812-345678"
              className="w-full h-10 rounded-lg bg-[#111622] border border-white/15 px-3 font-mono font-bold text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          {/* Telegram Support */}
          <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-sky-500/20 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="font-black text-sky-300 inline-flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5" />
                <span>টেলিগ্রাম সাপোর্ট</span>
              </label>
              {telegramHref && (
                <a
                  href={telegramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/25 text-sky-300 text-[10px] font-bold"
                >
                  টেস্ট চ্যাট
                </a>
              )}
            </div>
            <input
              type="text"
              maxLength={128}
              value={draftSettings.telegramSupport}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, telegramSupport: e.target.value }))
              }
              placeholder="@11xbdts_support"
              className="w-full h-10 rounded-lg bg-[#111622] border border-white/15 px-3 font-mono font-bold text-white focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>
      </div>

      {/* Section 2: Auto Notifications (Separate Telegram & ntfy Sections) */}
      <div className="bg-[#111622] border border-sky-500/25 rounded-2xl p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="text-sm font-black text-sky-300 flex items-center gap-2">
            <Bell className="w-4 h-4" />
            <span>২. অটো মোবাইল নোটিফিকেশন</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            ডিপোজিট, উইথড্র বা নতুন রেজিস্ট্রেশন হলেই সাথে সাথে আপনার মোবাইলে স্বয়ংক্রিয় বার্তা যাবে।
          </p>
        </div>

        {/* Which Events Trigger Alerts */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-slate-300">কোন কোন ঘটনায় নোটিফিকেশন যাবে:</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <label className="p-2.5 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
              <span className="text-slate-200">ডিপোজিট</span>
              <input
                type="checkbox"
                checked={draftSettings.notifyOnDeposit}
                onChange={(e) =>
                  setDraftSettings((prev) => ({ ...prev, notifyOnDeposit: e.target.checked }))
                }
                className="accent-amber-500 w-4 h-4 cursor-pointer"
              />
            </label>
            <label className="p-2.5 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
              <span className="text-slate-200">উইথড্র</span>
              <input
                type="checkbox"
                checked={draftSettings.notifyOnWithdraw}
                onChange={(e) =>
                  setDraftSettings((prev) => ({ ...prev, notifyOnWithdraw: e.target.checked }))
                }
                className="accent-amber-500 w-4 h-4 cursor-pointer"
              />
            </label>
            <label className="p-2.5 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
              <span className="text-slate-200">রেজিস্ট্রেশন</span>
              <input
                type="checkbox"
                checked={draftSettings.notifyOnRegister !== false}
                onChange={(e) =>
                  setDraftSettings((prev) => ({ ...prev, notifyOnRegister: e.target.checked }))
                }
                className="accent-amber-500 w-4 h-4 cursor-pointer"
              />
            </label>
            <label className="p-2.5 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
              <span className="text-slate-200">সাপোর্ট</span>
              <input
                type="checkbox"
                checked={draftSettings.notifyOnSupport}
                onChange={(e) =>
                  setDraftSettings((prev) => ({ ...prev, notifyOnSupport: e.target.checked }))
                }
                className="accent-amber-500 w-4 h-4 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Separate Section A: Telegram Bot Alert */}
        <div className="p-5 sm:p-6 rounded-2xl bg-[#0D131D] border border-white/10 space-y-4 text-xs shadow-lg">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-400 flex items-center justify-center shrink-0">
                <Send className="w-3.5 h-3.5" />
              </div>
              <h3 className="text-sm sm:text-base font-black text-white tracking-wide">
                ২. টেলিগ্রাম অটো নটিফিকেশন (TELEGRAM BOT ALERT)
              </h3>
            </div>

            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0A0E17] border border-white/15 font-bold cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draftSettings.notifyTelegramEnabled}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    notifyTelegramEnabled: e.target.checked,
                  }))
                }
                className="accent-sky-500 w-4 h-4 rounded cursor-pointer"
              />
              <span className="text-slate-100">টেলিগ্রাম নোটিফিকেশন</span>
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  draftSettings.notifyTelegramEnabled ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              <span
                className={
                  draftSettings.notifyTelegramEnabled ? 'text-emerald-300' : 'text-slate-400'
                }
              >
                {draftSettings.notifyTelegramEnabled ? 'চালু' : 'বন্ধ'}
              </span>
            </label>
          </div>

          {/* Description */}
          <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">
            কোনো ব্যবহারকারী{' '}
            <strong className="text-emerald-400">ডিপোজিট</strong>,{' '}
            <strong className="text-rose-400">উইথড্র</strong> বা{' '}
            <strong className="text-amber-400">রেজিস্ট্রেশন</strong> করার সাথে সাথে আপনার
            টেলিগ্রাম চ্যাট বা গ্রুপে তৎক্ষণাৎ স্বয়ংক্রিয় মেসেজ চলে আসবে।
          </p>

          {/* Live Server Telegram Status Diagnostic */}
          <div
            className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-start justify-between gap-2.5 ${
              notifyStatus.telegramConfigured && notifyStatus.telegramSource === 'env'
                ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-100'
                : notifyStatus.telegramConfigured && notifyStatus.telegramSource === 'runtime'
                  ? 'bg-amber-500/10 border-amber-400/35 text-amber-100'
                  : 'bg-rose-500/10 border-rose-400/35 text-rose-100'
            }`}
          >
            <div className="space-y-1 min-w-0 flex-1">
              <div className="font-black flex items-center gap-1.5">
                {notifyStatus.telegramConfigured && notifyStatus.telegramSource === 'env' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>২৪/৭ সার্ভার অটো-টেলিগ্রাম চালু আছে (অ্যাডমিন প্যানেল বন্ধ থাকলেও যাবে)</span>
                  </>
                ) : notifyStatus.telegramConfigured && notifyStatus.telegramSource === 'runtime' ? (
                  <>
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>সাময়িক সিঙ্ক চালু — স্থায়ীভাবে চালু রাখতে হোস্টিং Secrets-এ টোকেন ও চ্যাট আইডি যোগ করুন</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>
                      {notifyStatus.telegramEnvPresent && notifyStatus.telegramEnvFormatValid === false
                        ? 'এই সাইটের সার্ভারের TELEGRAM_BOT_TOKEN বা TELEGRAM_CHAT_ID ফরম্যাট ভুল আছে'
                        : `এই লাইভ ডোমেইনের (${typeof window !== 'undefined' ? window.location.origin : ''}) সার্ভারে TELEGRAM_BOT_TOKEN ও TELEGRAM_CHAT_ID যুক্ত নেই।`}
                    </span>
                  </>
                )}
              </div>
              {!notifyStatus.telegramConfigured && (
                <div className="text-[11px] text-rose-200/90 leading-relaxed">
                  AI Studio-তে যোগ করা Secrets অন্য হোস্টিংয়ে (যেমন Cloudflare Pages) স্বয়ংক্রিয়ভাবে যায় না। আপনার লাইভ হোস্টিংয়ের <strong>Environment Variables / Secrets</strong>-এ <strong>TELEGRAM_BOT_TOKEN</strong> ও <strong>TELEGRAM_CHAT_ID</strong> যোগ করে আবার Deploy করুন—তাহলে অ্যাডমিন প্যানেল বন্ধ থাকলেও সব ডিপোজিট, উইথড্র ও রেজিস্ট্রেশন অ্যালার্ট সাথে সাথে টেলিগ্রামে যাবে।
                </div>
              )}
              {notifyStatus.lastTelegramOkAt && (
                <div className="text-[11px] text-emerald-200/85">
                  সর্বশেষ সফল টেলিগ্রাম বার্তা:{' '}
                  {new Date(notifyStatus.lastTelegramOkAt).toLocaleString('en-GB', {
                    timeZone: 'Asia/Dhaka',
                  })}
                </div>
              )}
              {notifyStatus.lastTelegramError && (
                <div className="text-[11px] text-rose-200/90">
                  সর্বশেষ ত্রুটি: {notifyStatus.lastTelegramError}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                getNotificationStatus().then((st) => setNotifyStatus(st));
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold shrink-0 cursor-pointer"
            >
              পুনরায় যাচাই
            </button>
          </div>

          {/* Token & Chat ID Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-cyan-300">
                টেলিগ্রাম বট টোকেন (Telegram Bot Token)
              </label>
              <input
                type="text"
                maxLength={128}
                autoComplete="off"
                value={draftSecrets.notifyTelegramBotToken}
                onChange={(e) => {
                  setTgFeedback(null);
                  setDraftSecrets((prev) => ({
                    ...prev,
                    notifyTelegramBotToken: e.target.value,
                  }));
                }}
                placeholder="1234567890:AA..."
                className="w-full h-11 rounded-xl bg-[#070B12] border border-cyan-500/35 focus:border-cyan-400 outline-none px-4 font-mono text-white text-xs sm:text-sm transition"
              />
              <div className="text-[11px] text-slate-400">
                Telegram এ <span className="text-cyan-400">@BotFather</span> থেকে প্রাপ্ত Bot Token
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-cyan-300">
                টেলিগ্রাম চ্যাট আইডি (Chat ID বা Group ID)
              </label>
              <input
                type="text"
                maxLength={64}
                autoComplete="off"
                value={draftSecrets.notifyTelegramChatId}
                onChange={(e) => {
                  setTgFeedback(null);
                  setDraftSecrets((prev) => ({
                    ...prev,
                    notifyTelegramChatId: e.target.value,
                  }));
                }}
                placeholder="-100... বা 123456789"
                className="w-full h-11 rounded-xl bg-[#070B12] border border-cyan-500/35 focus:border-cyan-400 outline-none px-4 font-mono text-white text-xs sm:text-sm transition"
              />
              <div className="text-[11px] text-slate-400">
                Telegram এ <span className="text-cyan-400">@userinfobot</span> থেকে প্রাপ্ত আপনার
                User ID
              </div>
            </div>
          </div>

          {/* Test Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={testingTg}
              onClick={handleTestTelegramBot}
              className="px-4 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-60 border border-cyan-400/45 text-cyan-200 font-bold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition"
            >
              <Send className="w-3.5 h-3.5" />
              <Save className="w-3.5 h-3.5" />
              <span>
                {testingTg ? 'পাঠানো ও সেভ হচ্ছে...' : 'টেস্ট মেসেজ পাঠিয়ে যাচাই করুন'}
              </span>
            </button>

            <span className="text-[11px] text-slate-300">
              * টেস্ট সফল হলে নিচে &quot;সকল সেটিংস সেভ করুন&quot; বাটনে চাপুন
            </span>
          </div>

          {tgFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-start gap-2 ${
                tgFeedback.ok
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
              }`}
            >
              {tgFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              )}
              <span>{tgFeedback.msg}</span>
            </div>
          )}

          {/* Setup Guide Box */}
          <div className="p-4 rounded-xl bg-[#0A0E17] border border-white/10 space-y-2 text-xs text-slate-300 leading-relaxed">
            <div className="flex items-center gap-1.5 font-black text-slate-100">
              <HelpCircle className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>সহজে টেলিগ্রাম বট সেটআপ করার নিয়ম (১ মিনিটে):</span>
            </div>
            <ol className="space-y-1.5 list-decimal list-inside text-[11px] sm:text-xs text-slate-300">
              <li>
                টেলিগ্রাম অ্যাপে সার্চ বারে{' '}
                <code className="px-1.5 py-0.5 rounded bg-white/10 text-cyan-300 font-mono">
                  @BotFather
                </code>{' '}
                সার্চ করুন এবং{' '}
                <code className="text-amber-300 font-mono">/newbot</code> লিখে পাঠিয়ে আপনার
                ইচ্ছামতো বটের নাম ও ইউজারনেম দিন।
              </li>
              <li>
                বট তৈরি হলে BotFather আপনাকে একটি HTTP API Token দেবে—সেটি কপি করে উপরের
                &quot;বট টোকেন&quot; ঘরে বসান।
              </li>
              <li>
                আপনার নতুন তৈরি করা বটের চ্যাটে গিয়ে একবার{' '}
                <code className="text-amber-300 font-mono">/start</code> বাটনে চাপ দিন (যাতে বট
                আপনাকে মেসেজ পাঠাতে পারে)।
              </li>
              <li>
                টেলিগ্রামে{' '}
                <code className="px-1.5 py-0.5 rounded bg-white/10 text-cyan-300 font-mono">
                  @userinfobot
                </code>{' '}
                এ যেকোনো মেসেজ পাঠান, এটি আপনার Id দেখিয়ে দেবে—সেটি কপি করে উপরের &quot;চ্যাট
                আইডি&quot; ঘরে বসান।
              </li>
              <li>
                এবার &quot;টেস্ট মেসেজ পাঠিয়ে যাচাই করুন&quot; বাটনে চাপলে সাথে সাথে আপনার
                টেলিগ্রামে মেসেজ চলে আসবে এবং টোকেন ও চ্যাট আইডি স্থায়ীভাবে সেভ হয়ে যাবে!
              </li>
            </ol>
          </div>
        </div>

        {/* Separate Section B: Secret Live Push Channel (ntfy) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[#0D131D] border border-emerald-500/30 space-y-4 text-xs shadow-lg">
          {/* Card Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm sm:text-base font-black text-white leading-tight">
                  গোপন লাইভ পুশ চ্যানেল (ntfy)
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  শুধুমাত্র আপনার গোপন অ্যাক্সেসের জন্য
                </div>
              </div>
            </div>
            <span
              className={`inline-block text-[10px] font-bold px-2.5 py-1 rounded-lg border ${
                notifyStatus.ntfyConfigured || isValidNtfyTopic(draftSettings.notifyNtfyTopic)
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
              }`}
            >
              {notifyStatus.ntfyConfigured || isValidNtfyTopic(draftSettings.notifyNtfyTopic)
                ? '২৪/৭ অটো চালু'
                : isValidNtfyTopic(draftSecrets.notifyNtfyTopic)
                  ? 'সেভ করুন চাপুন'
                  : 'সেট করা হয়নি'}
            </span>
          </div>

          {/* Enable / Disable Row */}
          <label className="w-full px-4 py-3 rounded-xl bg-[#090D15] border border-white/10 flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-xs sm:text-sm font-black text-white flex items-center gap-2">
              <span>ntfy লাইভ পুশ নোটিফিকেশন</span>
              <span
                className={`inline-block w-2.5 h-2.5 rounded-full ${
                  draftSettings.notifyNtfyEnabled !== false ? 'bg-emerald-400' : 'bg-slate-600'
                }`}
              />
              <span
                className={
                  draftSettings.notifyNtfyEnabled !== false ? 'text-white' : 'text-slate-400'
                }
              >
                {draftSettings.notifyNtfyEnabled !== false ? 'চালু' : 'বন্ধ'}
              </span>
            </span>
            <input
              type="checkbox"
              checked={draftSettings.notifyNtfyEnabled !== false}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, notifyNtfyEnabled: e.target.checked }))
              }
              className="accent-sky-500 w-5 h-5 rounded cursor-pointer"
            />
          </label>

          {/* Secret Topic Name */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-black text-emerald-400 text-xs">
                গোপন টপিক নাম (ntfy Topic)
              </label>
              <button
                type="button"
                onClick={handleGenerateNtfyTopic}
                className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-black text-xs cursor-pointer transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>নতুন গোপন টপিক বানান</span>
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={128}
                value={draftSecrets.notifyNtfyTopic || ''}
                onChange={(e) => {
                  setDraftSecrets((prev) => ({ ...prev, notifyNtfyTopic: e.target.value }));
                  if (ntfyFeedback) setNtfyFeedback(null);
                }}
                placeholder="11xbdts-live-xxxxxxxx"
                className="flex-1 h-12 rounded-xl bg-[#090D15] border border-emerald-500/40 focus:border-emerald-400 px-4 font-mono text-sm font-bold text-white placeholder-slate-500 outline-none"
              />
              <button
                type="button"
                onClick={handleCopyNtfyTopic}
                aria-label="টপিক নাম কপি করুন"
                title="টপিক নাম কপি করুন"
                className="w-12 h-12 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                {copiedNtfyTopic ? (
                  <Check className="w-5 h-5 text-emerald-400" />
                ) : (
                  <Copy className="w-5 h-5" />
                )}
              </button>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed">
              আপনি ও আপনার টিমের ২–৩ জন সবার ফোনে <strong className="text-slate-200">ntfy</strong> অ্যাপ ইনস্টল করে ঠিক এই একই টপিক নামটি Subscribe করলেই সবার ফোনে একসাথে কপি বাটনসহ নোটিফিকেশন যাবে।
            </p>
            {isValidNtfyTopic(draftSecrets.notifyNtfyTopic) && (
              <div className="p-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-[11px] text-emerald-100 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    ১. উপরের নামটি কপি করে ফোনের <strong>ntfy</strong> অ্যাপে (<strong>+</strong> চেপে) পেস্ট করুন → <strong>সেভ করুন</strong> → <strong>টেস্ট পাঠান</strong>।
                  </span>
                  <a
                    href={`${normalizeNtfyServerUrl(draftSecrets.notifyNtfyServer)}/${encodeURIComponent((draftSecrets.notifyNtfyTopic || '').trim())}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono font-bold text-amber-300 hover:underline whitespace-nowrap"
                  >
                    লিংক খুলে চেক করুন ↗
                  </a>
                </div>
                <div className="pt-1 border-t border-emerald-400/20 text-emerald-200/95 leading-relaxed">
                  ✓ <strong>কোনো বাড়তি সেটআপ লাগবে না!</strong> এখানে সেভ করলেই অ্যাডমিন প্যানেল বন্ধ থাকলেও ২৪ ঘণ্টা সব ডিপোজিট, উইথড্র ও রেজিস্ট্রেশন নোটিফিকেশন সরাসরি আপনার ফোনে চলে যাবে।
                </div>
              </div>
            )}
          </div>

          {/* Server URL */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-300 text-xs">
              সার্ভার URL (ডিফল্ট: https://ntfy.sh)
            </label>
            <input
              type="text"
              maxLength={200}
              value={draftSecrets.notifyNtfyServer ?? 'https://ntfy.sh'}
              onChange={(e) => {
                setDraftSecrets((prev) => ({ ...prev, notifyNtfyServer: e.target.value }));
                if (ntfyFeedback) setNtfyFeedback(null);
              }}
              placeholder="https://ntfy.sh"
              className="w-full h-11 rounded-xl bg-[#090D15] border border-white/15 focus:border-emerald-400 px-4 font-mono text-sm text-white placeholder-slate-500 outline-none"
            />
          </div>

          {/* Optional Access Token */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-300 text-xs">
              Access Token (ঐচ্ছিক - Cloudflare 429 লিমিট এড়াতে)
            </label>
            <div className="relative">
              <input
                type={showNtfyToken ? 'text' : 'password'}
                maxLength={200}
                value={draftSecrets.notifyNtfyAccessToken || ''}
                onChange={(e) => {
                  setDraftSecrets((prev) => ({ ...prev, notifyNtfyAccessToken: e.target.value }));
                  if (ntfyFeedback) setNtfyFeedback(null);
                }}
                placeholder="tk_..."
                autoComplete="off"
                className="w-full h-11 rounded-xl bg-[#090D15] border border-white/15 focus:border-emerald-400 pl-4 pr-11 font-mono text-sm text-white placeholder-slate-500 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNtfyToken((v) => !v)}
                aria-label="টোকেন দেখুন"
                className="p-1.5 text-slate-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showNtfyToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              ফ্রি ntfy.sh অ্যাকাউন্ট খুলে Account → Access tokens থেকে <code className="font-mono text-slate-200">tk_...</code> টোকেন এনে বসালে Cloudflare IP-এর ৪২৯ লিমিটে মেসেজ আর কখনো আটকাবে না। ২৪ ঘণ্টা অ্যাডমিন প্যানেল বন্ধ থাকলেও অটো পুশ পেতে Cloudflare Pages-এর <strong>Environment variables</strong>-এ <code className="font-mono text-emerald-300">NTFY_TOPIC</code> (এবং ঐচ্ছিক <code className="font-mono text-emerald-300">NTFY_TOKEN</code>) সেভ করে রাখুন।
            </p>
          </div>

          {/* Inline Feedback */}
          {ntfyFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-start gap-2 ${
                ntfyFeedback.ok
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
              }`}
            >
              {ntfyFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              )}
              <span>{ntfyFeedback.text}</span>
            </div>
          )}

          {/* Action Buttons matching reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={testingNtfy}
              onClick={handleTestNtfyOnly}
              className="h-12 rounded-xl bg-emerald-950/50 hover:bg-emerald-900/50 disabled:opacity-60 border border-emerald-500/40 text-emerald-300 font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>{testingNtfy ? 'পাঠানো হচ্ছে...' : 'টেস্ট পাঠান'}</span>
            </button>
            <button
              type="button"
              disabled={savingNtfy}
              onClick={handleSaveNtfyOnly}
              className="h-12 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#EAB308] hover:brightness-110 disabled:opacity-60 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg shadow-amber-500/20"
            >
              <Save className="w-4 h-4" />
              <span>{savingNtfy ? 'সেভ হচ্ছে...' : 'সেভ করুন'}</span>
            </button>
          </div>
        </div>

        {/* Dual Test Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={testingDual}
            onClick={handleTestDualNotifications}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500/25 to-emerald-500/25 hover:from-sky-500/35 hover:to-emerald-500/35 disabled:opacity-60 border border-sky-400/40 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-amber-300" />
            <span>
              {testingDual
                ? 'পাঠানো হচ্ছে...'
                : 'টেস্ট নোটিফিকেশন পাঠান (Telegram + ntfy)'}
            </span>
          </button>
          <span className="text-[11px] text-slate-400">
            Secrets সেভ করার পর এই বাটনে চাপলেই মোবাইলে টেস্ট মেসেজ যাবে।
          </span>
        </div>
      </div>

      {/* Section 3: Dedicated Deposit Section */}
      <div className="bg-[#111622] border border-emerald-500/25 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-emerald-300 flex items-center gap-2">
              <Wallet className="w-4 h-4" />
              <span>৩. ডিপোজিট সেকশন</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              পেমেন্ট নম্বর, সীমা, ব্যানার এবং ডিপোজিটের গুরুত্বপূর্ণ নোট এখান থেকে সেট করুন।
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0A0E17] border border-emerald-500/25 text-xs font-bold cursor-pointer">
            <span className={draftSettings.depositsEnabled ? 'text-emerald-400' : 'text-rose-400'}>
              {draftSettings.depositsEnabled ? 'ডিপোজিট চালু' : 'ডিপোজিট বন্ধ'}
            </span>
            <input
              type="checkbox"
              checked={draftSettings.depositsEnabled}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, depositsEnabled: e.target.checked }))
              }
              className="accent-emerald-500 w-4 h-4 cursor-pointer"
            />
          </label>
        </div>

        {/* 5 Selectable Gateway Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {gateways.map((gw) => {
            const isSelected = selectedGateway === gw.id;
            const isEnabled = Boolean(draftSettings[gw.enabledKey]);
            const currentVal = String(draftSettings[gw.numberKey] || '');
            return (
              <button
                key={gw.id}
                type="button"
                onClick={() => setSelectedGateway(gw.id)}
                className={`p-3 rounded-xl border text-center space-y-1.5 transition-all cursor-pointer relative ${
                  isSelected
                    ? `bg-gradient-to-b ${gw.accent} ring-2 ring-amber-400/50`
                    : 'bg-[#0A0E17] border-white/10 hover:border-white/25 text-slate-300'
                }`}
              >
                <span
                  className={`absolute top-2 right-2 w-2.5 h-2.5 rounded-full ${
                    isEnabled ? 'bg-emerald-400' : 'bg-slate-600'
                  }`}
                />
                <div className="h-9 flex items-center justify-center mx-auto">
                  {gw.brand ? (
                    <PaymentLogoBadge brand={gw.brand} size="sm" />
                  ) : (
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center shadow-sm border border-white/15">
                      <Building2 className="w-4 h-4 text-white" />
                    </div>
                  )}
                </div>
                <div className="text-xs font-black truncate">{gw.title}</div>
                <div className="text-[10px] font-mono bg-black/30 rounded px-1.5 py-0.5 truncate">
                  {currentVal || 'নম্বর নেই'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Gateway Editor */}
        <div className="p-4 rounded-xl bg-[#0A0E17] border border-white/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {activeGw.brand ? (
                <PaymentLogoBadge brand={activeGw.brand} size="sm" />
              ) : (
                <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0 shadow-sm border border-white/15">
                  <Building2 className="w-4 h-4 text-white" />
                </div>
              )}
              <div>
                <div className="text-sm font-black text-white">{activeGw.title} নম্বর</div>
                <div className="text-[11px] text-slate-400">
                  ইউজার {activeGw.title} সিলেক্ট করলে এই নম্বর ও টাইপ দেখতে পাবে
                </div>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draftSettings[activeGw.enabledKey])}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    [activeGw.enabledKey]: e.target.checked,
                  }))
                }
                className="accent-emerald-500 w-4 h-4 cursor-pointer"
              />
              <span
                className={
                  draftSettings[activeGw.enabledKey] ? 'text-emerald-400' : 'text-rose-400'
                }
              >
                {draftSettings[activeGw.enabledKey] ? 'সক্রিয়' : 'বন্ধ'}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1.5">
              <label className="font-bold text-slate-300">{activeGw.title} নম্বর / অ্যাকাউন্ট *</label>
              <input
                type="text"
                maxLength={activeGw.id === 'ব্যাংক' ? 64 : 32}
                value={String(draftSettings[activeGw.numberKey] || '')}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    [activeGw.numberKey]: e.target.value,
                  }))
                }
                placeholder={activeGw.id === 'ব্যাংক' ? 'Bank Name & A/C Number' : '01XXXXXXXXX'}
                className="w-full h-10 rounded-lg bg-[#111622] border border-white/15 px-3 font-mono font-bold text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="font-bold text-slate-300">অ্যাকাউন্ট টাইপ</label>
              <select
                value={String(draftSettings[activeGw.typeKey] || 'Personal')}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    [activeGw.typeKey]: e.target.value as AccountChannelType,
                  }))
                }
                className="w-full h-10 rounded-lg bg-[#111622] border border-white/15 px-3 font-bold text-white cursor-pointer"
              >
                <option value="Personal">Personal (পার্সোনাল)</option>
                <option value="Agent">Agent (এজেন্ট)</option>
                <option value="Merchant">Merchant (মার্চেন্ট)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Default Gateway & Deposit Limits */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="space-y-1.5">
            <label className="font-bold text-slate-300">ডিফল্ট গেটওয়ে</label>
            <select
              value={draftSettings.defaultPaymentMethod || 'বিকাশ'}
              onChange={(e) =>
                setDraftSettings((prev) => ({
                  ...prev,
                  defaultPaymentMethod: e.target.value as PaymentMethod,
                }))
              }
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 font-bold text-white cursor-pointer"
            >
              <option value="বিকাশ">বিকাশ (bKash)</option>
              <option value="নগদ">নগদ (Nagad)</option>
              <option value="রকেট">রকেট (Rocket)</option>
              <option value="উপায়">উপায় (Upay)</option>
              <option value="ব্যাংক">ব্যাংক ডিপোজিট</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="font-bold text-slate-300">সর্বনিম্ন ডিপোজিট (৳)</label>
            <input
              type="number"
              min={1}
              value={draftSettings.minDeposit}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, minDeposit: Number(e.target.value) }))
              }
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 font-bold text-white tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <label className="font-bold text-slate-300">সর্বোচ্চ ডিপোজিট (৳)</label>
            <input
              type="number"
              min={50}
              value={draftSettings.maxDeposit}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, maxDeposit: Number(e.target.value) }))
              }
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 font-bold text-white tabular-nums"
            />
          </div>
        </div>

        {/* Important Deposit Note */}
        <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-amber-500/30 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-black text-amber-300">
              ডিপোজিট গুরুত্বপূর্ণ নোট (Deposit Important Note)
            </label>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {(draftSettings.depositNotice || '').length}/600
            </span>
          </div>
          <textarea
            rows={3}
            maxLength={600}
            value={draftSettings.depositNotice || ''}
            onChange={(e) =>
              setDraftSettings((prev) => ({ ...prev, depositNotice: e.target.value }))
            }
            placeholder="যেমন: টাকা পাঠানোর আগে নম্বর ভালো করে যাচাই করুন। ক্যাশ আউট ছাড়া সেন্ড মানি করবেন না।"
            className="w-full rounded-lg bg-[#111622] border border-white/15 p-3 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
          <p className="text-[11px] text-slate-400">
            এই নোটটি সরাসরি ইউজারের ডিপোজিট পেজে স্পষ্টভাবে দেখানো হবে।
          </p>
        </div>

        {/* Deposit Title & Banner */}
        <div className="pt-3 border-t border-white/10 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-300">ডিপোজিট শিরোনাম ও ব্যানার (ঐচ্ছিক)</span>
            <button
              type="button"
              onClick={() =>
                setDraftSettings((prev) => ({
                  ...prev,
                  depositBannerUrl: '',
                  depositTitle: 'টাকা জমা দিন (ডিপোজিট)',
                  depositNotice:
                    'টাকা পাঠানোর আগে পেমেন্ট নাম্বারটি সতর্কতার সাথে যাচাই করুন। পেমেন্ট সম্পন্ন হবার পর, যাচাইকরণের জন্য নিচে আপনার লেনদেনের তথ্য জমা দিন।',
                }))
              }
              className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold text-[11px] cursor-pointer"
            >
              ডিফল্টে ফিরুন
            </button>
          </div>
          <input
            type="text"
            maxLength={120}
            value={draftSettings.depositTitle || ''}
            onChange={(e) =>
              setDraftSettings((prev) => ({ ...prev, depositTitle: e.target.value }))
            }
            placeholder="ডিপোজিট পেজের শিরোনাম"
            className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 font-bold text-white"
          />
          {draftSettings.depositBannerUrl?.trim() && (
            <div className="rounded-xl overflow-hidden border border-white/10 h-28 bg-[#0A0E17]">
              <img
                src={draftSettings.depositBannerUrl}
                alt="Deposit Banner Preview"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={depInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleUploadImage(e, 'depositBannerUrl', 900, 320, 85000)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => depInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>ব্যানার আপলোড</span>
            </button>
            <input
              type="text"
              maxLength={120000}
              value={draftSettings.depositBannerUrl || ''}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, depositBannerUrl: e.target.value }))
              }
              placeholder="অথবা ব্যানারের Image URL দিন"
              className="flex-1 min-w-[200px] h-9 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-white"
            />
          </div>
        </div>
      </div>

      {/* Section 4: Dedicated Withdraw Section */}
      <div className="bg-[#111622] border border-rose-500/25 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-rose-300 flex items-center gap-2">
              <ArrowDownToLine className="w-4 h-4" />
              <span>৪. উইথড্র সেকশন</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              সর্বনিম্ন উত্তোলন সীমা, ব্যানার এবং উইথড্রর গুরুত্বপূর্ণ নোট এখান থেকে সেট করুন।
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0A0E17] border border-rose-500/25 text-xs font-bold cursor-pointer">
            <span className={draftSettings.withdrawalsEnabled ? 'text-emerald-400' : 'text-rose-400'}>
              {draftSettings.withdrawalsEnabled ? 'উইথড্র চালু' : 'উইথড্র বন্ধ'}
            </span>
            <input
              type="checkbox"
              checked={draftSettings.withdrawalsEnabled}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, withdrawalsEnabled: e.target.checked }))
              }
              className="accent-rose-500 w-4 h-4 cursor-pointer"
            />
          </label>
        </div>

        <div className="max-w-xs space-y-1.5 text-xs">
          <label className="font-bold text-slate-300">সর্বনিম্ন উইথড্র (৳)</label>
          <input
            type="number"
            min={1}
            value={draftSettings.minWithdraw}
            onChange={(e) =>
              setDraftSettings((prev) => ({ ...prev, minWithdraw: Number(e.target.value) }))
            }
            className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 font-bold text-white tabular-nums"
          />
        </div>

        {/* Important Withdraw Note */}
        <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-amber-500/30 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-black text-amber-300">
              উইথড্র গুরুত্বপূর্ণ নোট (Withdraw Important Note)
            </label>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {(draftSettings.withdrawNotice || '').length}/600
            </span>
          </div>
          <textarea
            rows={3}
            maxLength={600}
            value={draftSettings.withdrawNotice || ''}
            onChange={(e) =>
              setDraftSettings((prev) => ({ ...prev, withdrawNotice: e.target.value }))
            }
            placeholder="যেমন: উইথড্র দেওয়ার আগে আপনার বিকাশ/নগদ পার্সোনাল নম্বর সঠিকভাবে যাচাই করুন। ১৫-৩০ মিনিটের মধ্যে টাকা পাঠানো হবে।"
            className="w-full rounded-lg bg-[#111622] border border-white/15 p-3 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
          <p className="text-[11px] text-slate-400">
            এই নোটটি সরাসরি ইউজারের উইথড্র পেজে স্পষ্টভাবে দেখানো হবে।
          </p>
        </div>

        {/* Withdraw Title & Banner */}
        <div className="pt-3 border-t border-white/10 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-300">উইথড্র শিরোনাম ও ব্যানার (ঐচ্ছিক)</span>
            <button
              type="button"
              onClick={() =>
                setDraftSettings((prev) => ({
                  ...prev,
                  withdrawBannerUrl: '',
                  withdrawTitle: 'টাকা উত্তোলন (উইথড্র)',
                  withdrawNotice:
                    'আপনার একাউন্ট থেকে উত্তোলনের জন্য নিচের ফর্মটি সঠিক তথ্য দিয়ে পূরণ করে সাবমিট করুন।',
                }))
              }
              className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold text-[11px] cursor-pointer"
            >
              ডিফল্টে ফিরুন
            </button>
          </div>
          <input
            type="text"
            maxLength={120}
            value={draftSettings.withdrawTitle || ''}
            onChange={(e) =>
              setDraftSettings((prev) => ({ ...prev, withdrawTitle: e.target.value }))
            }
            placeholder="উইথড্র পেজের শিরোনাম"
            className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 font-bold text-white"
          />
          {draftSettings.withdrawBannerUrl?.trim() && (
            <div className="rounded-xl overflow-hidden border border-white/10 h-28 bg-[#0A0E17]">
              <img
                src={draftSettings.withdrawBannerUrl}
                alt="Withdraw Banner Preview"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={wdInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleUploadImage(e, 'withdrawBannerUrl', 900, 320, 85000)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => wdInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>ব্যানার আপলোড</span>
            </button>
            <input
              type="text"
              maxLength={120000}
              value={draftSettings.withdrawBannerUrl || ''}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, withdrawBannerUrl: e.target.value }))
              }
              placeholder="অথবা ব্যানারের Image URL দিন"
              className="flex-1 min-w-[200px] h-9 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-white"
            />
          </div>
        </div>
      </div>

      {/* Section 5: Site Link & News Ticker */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
        <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
          <Globe className="w-4 h-4" />
          <span>৫. সাইট লিংক ও নিউজ টিকার</span>
        </h3>

        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-3 items-end">
            <div className="space-y-1.5">
              <label className="font-bold text-slate-300">
                আরো গেম / মেইন সাইট লিংক (More Games URL)
              </label>
              <input
                type="text"
                maxLength={500}
                value={draftSettings.mainSiteUrl || ''}
                onChange={(e) => {
                  setMoreUrlFeedback(null);
                  setDraftSettings((prev) => ({ ...prev, mainSiteUrl: e.target.value }));
                }}
                placeholder="https://11xbdt.win/"
                className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 font-mono text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            {onSaveMoreGamesUrl && (
              <button
                type="button"
                disabled={savingMoreUrl}
                onClick={async () => {
                  setSavingMoreUrl(true);
                  setMoreUrlFeedback(null);
                  try {
                    const res = await onSaveMoreGamesUrl(draftSettings.mainSiteUrl || '');
                    setMoreUrlFeedback(
                      res.ok
                        ? { ok: true, msg: 'নতুন লিংক সফলভাবে সেভ ও লাইভে আপডেট হয়েছে!' }
                        : { ok: false, msg: res.error || 'লিংক সেভ করতে সমস্যা হয়েছে।' }
                    );
                  } finally {
                    setSavingMoreUrl(false);
                  }
                }}
                className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-black inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingMoreUrl ? 'সেভ হচ্ছে...' : 'লিংক সেভ করুন'}</span>
              </button>
            )}
            <label className="h-10 px-3.5 rounded-xl bg-[#0A0E17] border border-white/15 flex items-center gap-2.5 cursor-pointer font-bold whitespace-nowrap">
              <span className="text-slate-200">"আরো গেম" বাটন</span>
              <input
                type="checkbox"
                checked={draftSettings.showMoreGamesButton}
                onChange={(e) =>
                  setDraftSettings((prev) => ({ ...prev, showMoreGamesButton: e.target.checked }))
                }
                className="accent-amber-500 w-4 h-4 cursor-pointer"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="truncate">
              কার্যকর লিংক:{' '}
              <a
                href={resolveMoreGamesUrl(draftSettings.mainSiteUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-300 hover:underline font-mono"
              >
                {resolveMoreGamesUrl(draftSettings.mainSiteUrl)}
              </a>
            </span>
            <span>https:// ছাড়া লিখলেও স্বয়ংক্রিয়ভাবে যুক্ত হবে</span>
          </div>

          {moreUrlFeedback && (
            <div
              className={`px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center gap-2 ${
                moreUrlFeedback.ok
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
              }`}
            >
              {moreUrlFeedback.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              )}
              <span>{moreUrlFeedback.msg}</span>
            </div>
          )}
        </div>

        {/* Editable Header Trust News Ticker */}
        <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-emerald-500/25 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-black text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>হেডার নিউজ টিকার (Scrolling Bar)</span>
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    announcementText: DEFAULT_TRUST_TICKER_BN,
                  }))
                }
                className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-amber-300 font-bold text-[11px] cursor-pointer"
              >
                ডিফল্ট লেখা বসান
              </button>
              <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.newsEnabled}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, newsEnabled: e.target.checked }))
                  }
                  className="accent-emerald-500 w-4 h-4 cursor-pointer"
                />
                <span className={draftSettings.newsEnabled ? 'text-emerald-400' : 'text-rose-400'}>
                  {draftSettings.newsEnabled ? 'চালু' : 'বন্ধ'}
                </span>
              </label>
            </div>
          </div>

          <textarea
            rows={2}
            maxLength={300}
            value={draftSettings.announcementText}
            onChange={(e) =>
              setDraftSettings((prev) => ({ ...prev, announcementText: e.target.value }))
            }
            placeholder={DEFAULT_TRUST_TICKER_BN}
            className="w-full rounded-lg bg-[#111622] border border-white/15 p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              একাধিক বার্তা আলাদা করতে মাঝখানে <code className="text-amber-300 font-mono">|</code> ব্যবহার করুন।
            </span>
            <span className="font-mono tabular-nums">
              {draftSettings.announcementText.length}/300
            </span>
          </div>
        </div>
      </div>

      {/* Header/Footer Logo & Home Hero Banner */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-5">
        <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
          <ImageIcon className="w-4 h-4" />
          <span>হেডার ও ফুটার লোগো ও হোম হিরো ব্যানার</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-bold text-slate-300">সাইটের নাম (Brand Name)</label>
              <input
                type="text"
                maxLength={40}
                value={draftSettings.siteName}
                onChange={(e) =>
                  setDraftSettings((prev) => ({ ...prev, siteName: e.target.value }))
                }
                className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 font-bold text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-slate-300">লোগো ইমেজ লিংক</label>
              <input
                type="text"
                maxLength={16000}
                value={draftSettings.siteLogoUrl}
                onChange={(e) =>
                  setDraftSettings((prev) => ({ ...prev, siteLogoUrl: e.target.value }))
                }
                placeholder="খালি রাখলে ডিফল্ট লোগো দেখাবে অথবা URL দিন"
                className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-white"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleUploadImage(e, 'siteLogoUrl', 260, 88, 15500)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>ডিভাইস থেকে লোগো আপলোড</span>
              </button>
              <button
                type="button"
                onClick={() => setDraftSettings((prev) => ({ ...prev, siteLogoUrl: '' }))}
                className="px-3 py-2 rounded-xl bg-white/8 text-slate-300 font-bold cursor-pointer"
              >
                ডিফল্ট লোগো
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0A0E17] border border-white/10 flex flex-col items-center justify-center gap-2">
            <span className="text-[11px] text-slate-400">বর্তমান লোগো প্রিভিউ</span>
            <img
              src={draftSettings.siteLogoUrl.trim() || DEFAULT_SITE_LOGO_URL}
              alt="Logo Preview"
              className="h-14 w-44 object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>

        {/* Home Hero Banner */}
        <div className="pt-4 border-t border-white/10 space-y-3 text-xs">
          <div className="font-black text-white">হোম পেজ হিরো ব্যানার ছবি</div>
          <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0A0E17] h-32 sm:h-40 relative">
            <img
              src={draftSettings.heroBannerUrl?.trim() || heroBannerImg}
              alt="Hero Banner Preview"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 text-[10px] text-amber-200 font-bold">
              {draftSettings.heroBannerUrl?.trim() ? 'কাস্টম ব্যানার' : 'ডিফল্ট ব্যানার'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={heroInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleUploadImage(e, 'heroBannerUrl', 1000, 420, 85000)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => heroInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>ডিভাইস থেকে আপলোড</span>
            </button>
            <input
              type="text"
              maxLength={120000}
              value={draftSettings.heroBannerUrl || ''}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, heroBannerUrl: e.target.value }))
              }
              placeholder="অথবা হিরো ব্যানারের URL দিন..."
              className="flex-1 min-w-[200px] h-9 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-white"
            />
            {draftSettings.heroBannerUrl && (
              <button
                type="button"
                onClick={() => setDraftSettings((prev) => ({ ...prev, heroBannerUrl: '' }))}
                className="px-3 py-2 rounded-xl bg-rose-500/15 text-rose-300 font-bold cursor-pointer"
              >
                ডিফল্টে ফিরুন
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Registration Banner */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <h3 className="text-sm font-black text-amber-300">রেজিস্ট্রেশন পেজের ব্যানার ছবি</h3>
        <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0A0E17] h-28 sm:h-36 flex items-center justify-center">
          {draftSettings.regBannerUrl?.trim() ? (
            <img
              src={draftSettings.regBannerUrl}
              alt="Register Banner Preview"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="text-slate-400">ডিফল্ট রেজিস্ট্রেশন হেডার ব্যানার সক্রিয় রয়েছে</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={regInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => handleUploadImage(e, 'regBannerUrl', 900, 320, 85000)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => regInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>ডিভাইস থেকে ব্যানার আপলোড করুন</span>
          </button>
          <input
            type="text"
            maxLength={120000}
            value={draftSettings.regBannerUrl || ''}
            onChange={(e) =>
              setDraftSettings((prev) => ({ ...prev, regBannerUrl: e.target.value }))
            }
            placeholder="https://example.com/your-banner.jpg"
            className="flex-1 min-w-[200px] h-9 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-white"
          />
          {draftSettings.regBannerUrl && (
            <button
              type="button"
              onClick={() => setDraftSettings((prev) => ({ ...prev, regBannerUrl: '' }))}
              className="px-3 py-2 rounded-xl bg-rose-500/15 text-rose-300 font-bold cursor-pointer"
            >
              মুছুন
            </button>
          )}
        </div>
      </div>

      {/* Global Win Rate Control Card */}
      <div className="bg-[#111622] border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                গেমের জেতার হার নিয়ন্ত্রণ (সকল ইউজার)
              </h3>
              <p className="text-[11px] text-slate-400">
                বন্ধ থাকলে প্রতিটি গেমের বর্তমান ডিফল্ট হার কার্যকর থাকবে। চালু করলে সকল ইউজারের জন্য নিচের হার কাজ করবে (কোনো ইউজারের কাস্টম হার থাকলে সেটি অগ্রাধিকার পাবে)।
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setDraftSettings((prev) => ({
                ...prev,
                globalWinRateEnabled: !prev.globalWinRateEnabled,
              }))
            }
            className={`px-3.5 py-2 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
              draftSettings.globalWinRateEnabled
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                : 'bg-white/8 border-white/15 text-slate-300'
            }`}
          >
            {draftSettings.globalWinRateEnabled ? 'চালু আছে' : 'বন্ধ (ডিফল্ট)'}
          </button>
        </div>

        <div className="bg-[#0A0E17] border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="text-xs font-bold text-slate-200">
              সবার জন্য নির্ধারিত জেতার হার (%)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={100}
                value={draftSettings.globalWinRatePercent ?? 25}
                onChange={(e) => {
                  const val = Math.min(100, Math.max(0, Math.round(Number(e.target.value) || 0)));
                  setDraftSettings((prev) => ({ ...prev, globalWinRatePercent: val }));
                }}
                className="w-20 h-9 rounded-lg bg-[#111622] border border-amber-400/40 px-2.5 text-sm font-black text-amber-300 text-center tabular-nums"
              />
              <span className="text-sm font-black text-amber-300">%</span>
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={draftSettings.globalWinRatePercent ?? 25}
            onChange={(e) =>
              setDraftSettings((prev) => ({
                ...prev,
                globalWinRatePercent: Number(e.target.value),
              }))
            }
            className="w-full accent-amber-400 cursor-pointer"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {[10, 20, 25, 40, 50, 70, 90].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    globalWinRatePercent: preset,
                  }))
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  (draftSettings.globalWinRatePercent ?? 25) === preset
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'bg-white/6 hover:bg-white/12 border border-white/10 text-slate-300'
                }`}
              >
                {preset}%
              </button>
            ))}
          </div>

          <p className="text-[11px] text-slate-400">
            টিপস: নির্দিষ্ট কোনো একজনের জেতার হার আলাদা করতে চাইলে অ্যাডমিন প্যানেলের <strong className="text-amber-300">“রেজিস্ট্রেশন তালিকা”</strong> সেকশন থেকে সেই ইউজারের পাশে আলাদা % সেট করুন। পরিবর্তন কার্যকর করতে নিচের <strong className="text-white">“সকল সেটিংস সেভ করুন”</strong> বাটনে চাপুন।
          </p>
        </div>
      </div>

      {/* Admin Panel Username & Password Security */}
      <div className="bg-[#111622] border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-black text-white">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড পরিবর্তন</span>
          </div>
          {panelCreds && (
            <span className="px-2.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
              বর্তমান ইউজার: {panelCreds.adminUsername}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-400">
          নিরাপত্তার জন্য ইউজারনেম বা পাসওয়ার্ড পরিবর্তন করতে প্রথমে <strong className="text-amber-300">পুরাতন ইউজারনেম ও পাসওয়ার্ড</strong> দিতে হবে, তারপর নতুন ইউজারনেম ও পাসওয়ার্ড দিন।
        </p>

        {credError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{credError}</span>
          </div>
        )}
        {credSuccess && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>{credSuccess}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-[#0A0E17] border border-white/10 rounded-xl p-3.5 space-y-2.5">
            <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>ধাপ ১: পুরাতন তথ্য যাচাই</span>
            </div>
            <input
              type="text"
              value={oldAdminUser}
              onChange={(e) => setOldAdminUser(e.target.value)}
              placeholder="পুরাতন ইউজারনেম"
              autoComplete="off"
              className="w-full px-3 py-2 rounded-lg bg-[#111622] border border-white/15 focus:border-amber-400/60 outline-none text-xs text-white"
            />
            <div className="relative">
              <input
                type={showCredPass ? 'text' : 'password'}
                value={oldAdminPass}
                onChange={(e) => setOldAdminPass(e.target.value)}
                placeholder="পুরাতন পাসওয়ার্ড"
                autoComplete="off"
                className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#111622] border border-white/15 focus:border-amber-400/60 outline-none text-xs text-white"
              />
              <button
                type="button"
                onClick={() => setShowCredPass((v) => !v)}
                className="p-1 text-slate-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="পাসওয়ার্ড দেখুন"
              >
                {showCredPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="bg-[#0A0E17] border border-emerald-500/20 rounded-xl p-3.5 space-y-2.5">
            <div className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>ধাপ ২: নতুন ইউজারনেম ও পাসওয়ার্ড</span>
            </div>
            <input
              type="text"
              value={newAdminUser}
              onChange={(e) => setNewAdminUser(e.target.value)}
              placeholder="নতুন ইউজারনেম"
              autoComplete="off"
              className="w-full px-3 py-2 rounded-lg bg-[#111622] border border-white/15 focus:border-amber-400/60 outline-none text-xs text-white"
            />
            <input
              type={showCredPass ? 'text' : 'password'}
              value={newAdminPass}
              onChange={(e) => setNewAdminPass(e.target.value)}
              placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
              autoComplete="new-password"
              className="w-full px-3 py-2 rounded-lg bg-[#111622] border border-white/15 focus:border-amber-400/60 outline-none text-xs text-white"
            />
            <input
              type={showCredPass ? 'text' : 'password'}
              value={confirmAdminPass}
              onChange={(e) => setConfirmAdminPass(e.target.value)}
              placeholder="নতুন পাসওয়ার্ড নিশ্চিত করুন"
              autoComplete="new-password"
              className="w-full px-3 py-2 rounded-lg bg-[#111622] border border-white/15 focus:border-amber-400/60 outline-none text-xs text-white"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={savingCreds}
            onClick={handleChangeAdminCredentials}
            className="px-5 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-60 border border-amber-400/45 text-amber-200 font-black text-xs inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{savingCreds ? 'পরিবর্তন হচ্ছে...' : 'ইউজারনেম ও পাসওয়ার্ড পরিবর্তন করুন'}</span>
          </button>
        </div>
      </div>

      {/* Bottom Sticky Save Bar */}
      <div className="bg-[#111622] border border-amber-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <button
          type="button"
          onClick={onResetDefaults}
          className="px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-slate-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>ডিফল্ট রিসেট</span>
        </button>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-60 text-slate-950 font-black text-sm inline-flex items-center gap-2 cursor-pointer shadow-lg shadow-amber-500/20"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'সেভ হচ্ছে...' : 'সকল সেটিংস সেভ করুন'}</span>
        </button>
      </div>
    </form>
  );
};
