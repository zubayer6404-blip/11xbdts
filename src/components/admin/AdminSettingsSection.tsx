import React, { useEffect, useRef, useState } from 'react';
import {
  Database,
  Copy,
  Check,
  Video,
  MessageCircle,
  Send,
  Bell,
  Wallet,
  Building2,
  Image as ImageIcon,
  Upload,
  RotateCcw,
  Save,
  ChevronDown,
  ShieldCheck,
  Sliders,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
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
  NotifyStatusResponse,
} from '../../utils/notify';
import { DEFAULT_TRUST_TICKER_BN } from '../LiveTicker';
import firebaseConfig from '../../../firebase-applet-config.json';
import {
  SiteSettings,
  AdminSecretSettings,
  PaymentMethod,
  AccountChannelType,
} from '../../types';
import { DEFAULT_SITE_LOGO_URL } from '../../utils/storage';
import heroBannerImg from '../../assets/images/halal_play_hero_banner_1794072345567.jpg';
import { buildWhatsAppHref, compressImageFile } from './adminTypes';

interface AdminSettingsSectionProps {
  draftSettings: SiteSettings;
  setDraftSettings: React.Dispatch<React.SetStateAction<SiteSettings>>;
  draftSecrets: AdminSecretSettings;
  setDraftSecrets: React.Dispatch<React.SetStateAction<AdminSecretSettings>>;
  saving: boolean;
  onSaveAll: (e: React.FormEvent) => Promise<void>;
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
  const [copiedDb, setCopiedDb] = useState(false);
  const [showBotGuide, setShowBotGuide] = useState(false);
  const [testingTg, setTestingTg] = useState(false);
  const [testingDual, setTestingDual] = useState(false);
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

  const handleTestDualNotifications = async () => {
    setTestingDual(true);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        onStatusMsg('টেস্ট নোটিফিকেশন পাঠাতে আগে Google দিয়ে অ্যাডমিন যাচাই করুন।');
        return;
      }
      const idToken = await currentUser.getIdToken();
      const res = await sendAdminTestAlert(idToken);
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
    if (!token || !chatId) {
      onStatusMsg('আগে টেলিগ্রাম Bot Token এবং Chat ID লিখুন।');
      return;
    }
    setTestingTg(true);
    try {
      const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `[${draftSettings.siteName}] টেস্ট টেলিগ্রাম নোটিফিকেশন সফল হয়েছে!`,
        }),
      });
      if (resp.ok) {
        onStatusMsg('টেলিগ্রাম টেস্ট মেসেজ সফলভাবে পাঠানো হয়েছে!');
      } else {
        onStatusMsg('টেলিগ্রাম বট বা চ্যাট আইডি সঠিক নয়। অনুগ্রহ করে যাচাই করুন।');
      }
    } catch {
      onStatusMsg('টেলিগ্রাম API সংযোগে সমস্যা হয়েছে।');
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
    shortTag: string;
  }[] = [
    {
      id: 'বিকাশ',
      title: 'বিকাশ (bKash)',
      numberKey: 'bkashNumber',
      typeKey: 'bkashAccountType',
      enabledKey: 'bkashEnabled',
      accent: 'from-pink-600/30 to-rose-900/20 border-pink-500/45 text-pink-200',
      shortTag: 'bK',
    },
    {
      id: 'নগদ',
      title: 'নগদ (Nagad)',
      numberKey: 'nagadNumber',
      typeKey: 'nagadAccountType',
      enabledKey: 'nagadEnabled',
      accent: 'from-orange-600/30 to-amber-900/20 border-orange-500/45 text-orange-200',
      shortTag: 'Ng',
    },
    {
      id: 'রকেট',
      title: 'রকেট (Rocket)',
      numberKey: 'rocketNumber',
      typeKey: 'rocketAccountType',
      enabledKey: 'rocketEnabled',
      accent: 'from-fuchsia-600/30 to-purple-900/20 border-fuchsia-500/45 text-fuchsia-200',
      shortTag: 'Rk',
    },
    {
      id: 'ব্যাংক',
      title: 'ব্যাংক ডিপোজিট',
      numberKey: 'bankAccountInfo',
      typeKey: 'bankAccountType',
      enabledKey: 'bankEnabled',
      accent: 'from-emerald-600/30 to-teal-900/20 border-emerald-500/45 text-emerald-200',
      shortTag: 'BK',
    },
    {
      id: 'উপায়',
      title: 'উপায় (Upay)',
      numberKey: 'upayNumber',
      typeKey: 'upayAccountType',
      enabledKey: 'upayEnabled',
      accent: 'from-sky-600/30 to-blue-900/20 border-sky-500/45 text-sky-200',
      shortTag: 'Up',
    },
  ];

  const activeGw = gateways.find((g) => g.id === selectedGateway) || gateways[0];
  const domainHost =
    typeof window !== 'undefined' ? window.location.hostname : '11xbdts.win';

  return (
    <form onSubmit={onSaveAll} className="space-y-4">
      {/* Top Header */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black text-white">সিস্টেম ও পেমেন্ট সেটিংস</h2>
          <p className="text-xs text-slate-400">
            অ্যাডমিন WhatsApp নম্বর, ডিপোজিট পেমেন্ট নম্বর, ব্যানার ইমেজ ও নির্দেশিকা রিয়েল-টাইমে পরিচালনা করুন।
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

      {/* Central Database Status */}
      <div className="bg-[#111622] border border-emerald-500/25 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-black text-white">
            <Database className="w-4 h-4 text-emerald-400" />
            <span>সেন্ট্রাল ডাটাবেস স্ট্যাটাস (সকল হোস্টিংয়ে স্থায়ী)</span>
          </div>
          <span className="px-2.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
            স্থায়ীভাবে সংযুক্ত
          </span>
        </div>
        <p className="text-xs text-slate-400">
          আপনি যেকোনো ডোমেইন বা হোস্টিং থেকেই সাইট চালান না কেন—আপনার মূল ডাটাবেস ও সকল তথ্য সুরক্ষিত থাকবে।
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#0A0E17] border border-white/10 rounded-xl p-3 text-xs">
          <div>
            <div className="text-[10px] text-slate-400">বর্তমান ডোমেইন</div>
            <div className="font-mono font-bold text-white truncate mt-0.5">{domainHost}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">FIREBASE প্রজেক্ট</div>
            <div className="font-mono font-bold text-emerald-300 truncate mt-0.5">
              {firebaseConfig.projectId}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400">ডাটাবেস আইডি</div>
              <div className="font-mono font-bold text-amber-300 truncate mt-0.5">
                {firebaseConfig.firestoreDatabaseId}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(firebaseConfig.firestoreDatabaseId);
                setCopiedDb(true);
                setTimeout(() => setCopiedDb(false), 1500);
              }}
              className="p-1.5 rounded bg-white/8 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0"
              title="ডাটাবেস আইডি কপি"
            >
              {copiedDb ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Section 1: Notifications & External Links */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
        <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
          <MessageCircle className="w-4 h-4" />
          <span>১. নোটিফিকেশন ও এক্সটার্নাল লিংক</span>
        </h3>

        <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-white/10 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-200">
              গ্রাহক সহায়তা WhatsApp নম্বর (Customer Support Helpline)
            </label>
            {draftSettings.whatsappNumber.trim() && (
              <a
                href={buildWhatsAppHref(draftSettings.whatsappNumber)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/25 text-sky-300 text-[11px] font-bold"
              >
                টেস্ট সাপোর্ট চ্যাট খুলুন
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
            className="w-full h-10 rounded-lg bg-[#111622] border border-white/15 px-3 text-sm font-mono font-bold text-white focus:outline-none focus:border-amber-400"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-white/10 space-y-1.5">
            <label className="font-bold text-slate-300">অ্যাডমিন WhatsApp নম্বর (নোটিফিকেশন প্রাপ্তির জন্য)</label>
            <input
              type="text"
              maxLength={32}
              value={draftSettings.notifyWhatsappNumber}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, notifyWhatsappNumber: e.target.value }))
              }
              placeholder="+8801700000000"
              className="w-full h-10 rounded-lg bg-[#111622] border border-white/15 px-3 font-mono font-bold text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-white/10 space-y-1.5">
            <label className="font-bold text-slate-300">
              আরো গেম / মেইন বেটিং সাইট লিংক (More Games Portal URL)
            </label>
            <input
              type="text"
              maxLength={160}
              value={draftSettings.mainSiteUrl || ''}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, mainSiteUrl: e.target.value }))
              }
              placeholder="https://11xbdt.live/"
              className="w-full h-10 rounded-lg bg-[#111622] border border-white/15 px-3 font-mono text-white focus:outline-none focus:border-amber-400"
            />
            <p className="text-[11px] text-slate-400">
              হোমপেজের &quot;আরো গেম&quot; বাটনে চাপ দিলে আপনার হেডার ও নিচের মেনু বার ঠিক রেখে ভেতরে এই সাইটটি ওপেন হবে।
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-white/10 space-y-1.5">
            <label className="font-bold text-slate-300">টেলিগ্রাম সাপোর্ট (ইউজারনেম / লিংক)</label>
            <input
              type="text"
              maxLength={128}
              value={draftSettings.telegramSupport}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, telegramSupport: e.target.value }))
              }
              placeholder="@11xbdts_support"
              className="w-full h-10 rounded-lg bg-[#111622] border border-white/15 px-3 font-mono text-white"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-white/10 grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <label className="font-bold text-slate-300">হটলাইন নম্বর</label>
              <input
                type="text"
                maxLength={32}
                value={draftSettings.supportPhone}
                onChange={(e) =>
                  setDraftSettings((prev) => ({ ...prev, supportPhone: e.target.value }))
                }
                className="w-full h-10 rounded-lg bg-[#111622] border border-white/15 px-2.5 font-mono text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="font-bold text-slate-300">সাপোর্ট সময়</label>
              <input
                type="text"
                maxLength={64}
                value={draftSettings.supportHours}
                onChange={(e) =>
                  setDraftSettings((prev) => ({ ...prev, supportHours: e.target.value }))
                }
                className="w-full h-10 rounded-lg bg-[#111622] border border-white/15 px-2.5 text-white"
              />
            </div>
          </div>
        </div>

        {/* Editable Header Trust News Ticker */}
        <div className="p-3.5 rounded-xl bg-[#0A0E17] border border-emerald-500/25 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-black text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>হেডার বিশ্বাসযোগ্য নিউজ টিকার (Scrolling Trust Bar)</span>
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
              টিপস: একাধিক বিশ্বাসযোগ্য বার্তা আলাদাভাবে চালাতে মাঝখানে <code className="text-amber-300 font-mono">|</code> ব্যবহার করুন। খালি রাখলে ডিফল্ট বার্তা চলবে।
            </span>
            <span className="font-mono tabular-nums">
              {draftSettings.announcementText.length}/300
            </span>
          </div>
        </div>
      </div>

      {/* Section 2: Telegram & ntfy Automatic Mobile Notifications */}
      <div className="bg-[#111622] border border-sky-500/25 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-sky-300 flex items-center gap-2">
            <Bell className="w-4 h-4" />
            <span>২. অটো মোবাইল নোটিফিকেশন (Telegram + ntfy)</span>
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span
              className={`px-2 py-0.5 rounded-md border ${
                notifyStatus.telegramConfigured
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
              }`}
            >
              Telegram: {notifyStatus.telegramConfigured ? 'সংযুক্ত' : 'সেট করা হয়নি'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md border ${
                notifyStatus.ntfyConfigured
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
              }`}
            >
              ntfy: {notifyStatus.ntfyConfigured ? 'সংযুক্ত' : 'সেট করা হয়নি'}
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          ডিপোজিট, উইথড্র, নতুন রেজিস্ট্রেশন বা সাপোর্ট মেসেজ আসলেই সার্ভার থেকে অটোমেটিক আপনার মোবাইলে <strong className="text-sky-300">Telegram</strong> ও <strong className="text-emerald-300">ntfy</strong>—দুই মাধ্যমেই সাথে সাথে নোটিফিকেশন যাবে। নিরাপত্তা বজায় রাখতে টোকেন ও ntfy টপিক <strong className="text-amber-300">Settings → Secrets</strong> এ সেট করতে হয় (সাধারণ ইউজার দেখতে পারে না)।
        </p>

        {/* Channel ON/OFF Switches */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <label className="p-3 rounded-xl bg-[#0A0E17] border border-sky-500/20 flex items-center justify-between cursor-pointer font-bold">
            <span className="text-sky-200">Telegram অটো অ্যালার্ট</span>
            <input
              type="checkbox"
              checked={draftSettings.notifyTelegramEnabled}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, notifyTelegramEnabled: e.target.checked }))
              }
              className="accent-sky-500 w-4 h-4 cursor-pointer"
            />
          </label>
          <label className="p-3 rounded-xl bg-[#0A0E17] border border-emerald-500/20 flex items-center justify-between cursor-pointer font-bold">
            <span className="text-emerald-200">ntfy মোবাইল পুশ অ্যালার্ট</span>
            <input
              type="checkbox"
              checked={draftSettings.notifyNtfyEnabled !== false}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, notifyNtfyEnabled: e.target.checked }))
              }
              className="accent-emerald-500 w-4 h-4 cursor-pointer"
            />
          </label>
        </div>

        {/* Event Toggles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <label className="p-3 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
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
          <label className="p-3 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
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
          <label className="p-3 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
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
          <label className="p-3 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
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

        {/* Actions */}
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

          <button
            type="button"
            onClick={() => setShowBotGuide((v) => !v)}
            className="text-xs font-bold text-amber-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Telegram ও ntfy যুক্ত করার নিয়ম</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showBotGuide ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {showBotGuide && (
          <div className="p-4 rounded-xl bg-[#0A0E17] border border-amber-500/25 text-xs text-slate-300 space-y-3 leading-relaxed">
            <div className="space-y-1">
              <div className="font-black text-sky-300">ধাপ ১: টেলিগ্রাম বট তৈরি ও যুক্ত করা</div>
              <div>১. Telegram অ্যাপে <code className="text-amber-300">@BotFather</code> সার্চ করে <code className="text-amber-300">/newbot</code> লিখুন এবং বটের নাম দিন। শেষে যে <strong>Bot Token</strong> পাবেন সেটি কপি করুন।</div>
              <div>২. আপনার তৈরি করা নতুন বটের চ্যাটে গিয়ে একবার <strong>Start</strong> চাপুন।</div>
              <div>৩. Telegram-এ <code className="text-amber-300">@userinfobot</code> সার্চ করে <strong>Start</strong> চাপলে আপনার <strong>Chat ID</strong> (সংখ্যা) পাবেন।</div>
            </div>

            <div className="space-y-1 pt-2 border-t border-white/10">
              <div className="font-black text-emerald-300">ধাপ ২: মোবাইলে ntfy যুক্ত করা (সবচেয়ে দ্রুত অ্যালার্ট)</div>
              <div>১. Play Store / App Store থেকে <strong>ntfy</strong> অ্যাপ ইনস্টল করুন।</div>
              <div>২. অ্যাপ খুলে <strong>+</strong> বাটনে চাপুন এবং নিজের একটি গোপন ইউনিক নাম লিখুন (যেমন: <code className="text-amber-300">myplay_alert_83921</code>) — ইংরেজি অক্ষর, সংখ্যা ও <code className="text-amber-300">_</code>/<code className="text-amber-300">-</code> ব্যবহার করুন।</div>
              <div>৩. <strong>Subscribe</strong> চাপুন এবং মোবাইলের Notification Permission অন রাখুন।</div>
            </div>

            <div className="space-y-1 pt-2 border-t border-white/10">
              <div className="font-black text-amber-300">ধাপ ৩: AI Studio Settings → Secrets-এ ৩টি তথ্য বসান</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
                <div className="p-2 rounded-lg bg-[#111622] border border-white/10 text-sky-200">TELEGRAM_BOT_TOKEN</div>
                <div className="p-2 rounded-lg bg-[#111622] border border-white/10 text-sky-200">TELEGRAM_CHAT_ID</div>
                <div className="p-2 rounded-lg bg-[#111622] border border-white/10 text-emerald-200">NTFY_TOPIC</div>
              </div>
              <div className="text-[11px] text-slate-400 pt-1">
                তিনটি নাম সঠিকভাবে বসিয়ে সেভ করার পর উপরের <strong>“টেস্ট নোটিফিকেশন পাঠান (Telegram + ntfy)”</strong> বাটনে চাপলেই আপনার মোবাইলে দুই মাধ্যমেই টেস্ট মেসেজ যাবে!
              </div>
            </div>
          </div>
        )}

        {/* Optional direct-browser Telegram quick test (saved in adminSecrets) */}
        <details className="pt-1 text-xs">
          <summary className="cursor-pointer text-slate-400 hover:text-slate-200 font-bold select-none">
            অ্যাডমিন প্যানেল থেকে সরাসরি Telegram টেস্ট (ঐচ্ছিক)
          </summary>
          <div className="mt-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                maxLength={128}
                value={draftSecrets.notifyTelegramBotToken}
                onChange={(e) =>
                  setDraftSecrets((prev) => ({ ...prev, notifyTelegramBotToken: e.target.value }))
                }
                placeholder="Telegram Bot Token"
                className="w-full h-9 rounded-xl bg-[#0A0E17] border border-white/15 px-3 font-mono text-white text-xs"
              />
              <input
                type="text"
                maxLength={64}
                value={draftSecrets.notifyTelegramChatId}
                onChange={(e) =>
                  setDraftSecrets((prev) => ({ ...prev, notifyTelegramChatId: e.target.value }))
                }
                placeholder="Telegram Chat ID"
                className="w-full h-9 rounded-xl bg-[#0A0E17] border border-white/15 px-3 font-mono text-white text-xs"
              />
            </div>
            <button
              type="button"
              disabled={testingTg}
              onClick={handleTestTelegramBot}
              className="px-3.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3 h-3" />
              <span>{testingTg ? 'পাঠানো হচ্ছে...' : 'শুধু Telegram চেক করুন'}</span>
            </button>
          </div>
        </details>
      </div>

      {/* Section 3: 5-Gateway Deposit Payment Methods & Numbers */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
            <Wallet className="w-4 h-4" />
            <span>৩. ডিপোজিট পেমেন্ট মেথড ও আলাদা আলাদা নম্বর সেটিংস</span>
          </h3>
          <p className="text-xs text-slate-400">
            বিকাশ, নগদ, রকেট, ব্যাংক ও উপায়-এর জন্য আলাদা নম্বর ও অ্যাকাউন্ট টাইপ কনফিগার করুন।
          </p>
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
                <div className="w-8 h-8 rounded-lg bg-white/10 mx-auto flex items-center justify-center font-black text-xs">
                  {gw.id === 'ব্যাংক' ? <Building2 className="w-4 h-4" /> : gw.shortTag}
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
            <div>
              <div className="text-sm font-black text-white">{activeGw.title} ডিপোজিট নম্বর</div>
              <div className="text-[11px] text-slate-400">
                ইউজার {activeGw.title} সিলেক্ট করলে এই নম্বর ও টাইপ দেখতে পাবে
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
              <label className="font-bold text-slate-300">অ্যাকাউন্ট টাইপ (Account Type)</label>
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

        {/* All Gateways Quick Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {gateways.map((gw) => (
            <button
              key={gw.id}
              type="button"
              onClick={() => setSelectedGateway(gw.id)}
              className="p-2.5 rounded-xl bg-[#0A0E17] border border-white/10 hover:border-amber-400/40 text-left cursor-pointer"
            >
              <div className="text-[11px] font-bold text-slate-300 truncate">
                {gw.id} ({String(draftSettings[gw.typeKey] || 'Personal')})
              </div>
              <div className="text-xs font-mono font-black text-amber-300 truncate mt-0.5">
                {String(draftSettings[gw.numberKey] || 'নম্বর নেই')}
              </div>
            </button>
          ))}
        </div>

        {/* Default Gateway & Limits */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-1">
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
          <div className="space-y-1.5">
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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="p-3 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
            <span className="text-slate-200">ডিপোজিট সিস্টেম</span>
            <input
              type="checkbox"
              checked={draftSettings.depositsEnabled}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, depositsEnabled: e.target.checked }))
              }
              className="accent-amber-500 w-4 h-4 cursor-pointer"
            />
          </label>
          <label className="p-3 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
            <span className="text-slate-200">উইথড্র সিস্টেম</span>
            <input
              type="checkbox"
              checked={draftSettings.withdrawalsEnabled}
              onChange={(e) =>
                setDraftSettings((prev) => ({ ...prev, withdrawalsEnabled: e.target.checked }))
              }
              className="accent-amber-500 w-4 h-4 cursor-pointer"
            />
          </label>
          <label className="p-3 rounded-xl bg-[#0A0E17] border border-white/10 flex items-center justify-between cursor-pointer font-bold">
            <span className="text-slate-200">হোমে "আরো গেম" বাটন</span>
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
      </div>

      {/* Section 4: Header/Footer Logo & Home Hero Banner */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-5">
        <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
          <ImageIcon className="w-4 h-4" />
          <span>৪. হেডার ও ফুটার লোগো ও হোম হিরো ব্যানার</span>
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

      {/* Section 5: Registration Banner */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <h3 className="text-sm font-black text-amber-300">৫. রেজিস্ট্রেশন পেজের ব্যানার ছবি</h3>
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

      {/* Section 6: Deposit Banner & Text */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-amber-300">
            ৬. ডিপোজিট পেজের ব্যানার ও বার্তা সেটিংস (DEPOSIT CONTENT)
          </h3>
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
            className="px-3 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold cursor-pointer"
          >
            ডিফল্ট ডিপোজিট ব্যানারে ফিরুন
          </button>
        </div>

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
            <span>ডিপোজিট ব্যানার আপলোড</span>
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

        <div className="space-y-2">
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
          <textarea
            rows={2}
            maxLength={600}
            value={draftSettings.depositNotice || ''}
            onChange={(e) =>
              setDraftSettings((prev) => ({ ...prev, depositNotice: e.target.value }))
            }
            placeholder="ডিপোজিট পেজের নির্দেশনা / সতর্কতা বার্তা"
            className="w-full rounded-xl bg-[#0A0E17] border border-white/15 p-3 text-white"
          />
        </div>
      </div>

      {/* Section 7: Withdraw Banner & Text */}
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-amber-300">
            ৭. উইথড্র পেজের ব্যানার ও বার্তা সেটিংস (WITHDRAW CONTENT)
          </h3>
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
            className="px-3 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold cursor-pointer"
          >
            ডিফল্ট উইথড্র ব্যানারে ফিরুন
          </button>
        </div>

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
            <span>উইথড্র ব্যানার আপলোড</span>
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

        <div className="space-y-2">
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
          <textarea
            rows={2}
            maxLength={600}
            value={draftSettings.withdrawNotice || ''}
            onChange={(e) =>
              setDraftSettings((prev) => ({ ...prev, withdrawNotice: e.target.value }))
            }
            placeholder="উইথড্র পেজের নির্দেশনা / নোটিশ বার্তা"
            className="w-full rounded-xl bg-[#0A0E17] border border-white/15 p-3 text-white"
          />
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
