import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import {
  StoredAdminPanelCredentials,
  createAdminPanelCredentials,
  validateAdminCredentialInputs,
  verifyAdminPanelCredentials,
} from '../../utils/adminCredentials';
import { adminSavePanelCredentials } from '../../services/firestoreSync';
import { playErrorSound, playSuccessSound } from '../../utils/audio';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

interface AdminAuthGateProps {
  logoUrl: string;
  siteName: string;
  isCloudAdminVerified: boolean;
  loadingCloudCreds?: boolean;
  loadingGoogleAuth?: boolean;
  wrongEmailSignedIn?: string | null;
  statusMsg?: string;
  unauthorizedHost?: string;
  popupIssue?: boolean;
  storageIssue?: boolean;
  preferRedirect?: boolean;
  storedCreds: StoredAdminPanelCredentials | null;
  adminEmail?: string | null;
  pendingLogin?: { username: string; password: string } | null;
  onClearPendingLogin?: () => void;
  onRequestGoogleAuth: (pending?: { username: string; password: string }) => Promise<void>;
  onRequestGooglePopup?: (pending?: { username: string; password: string }) => Promise<void>;
  onRequestGoogleRedirect?: (pending?: { username: string; password: string }) => Promise<void>;
  onCredentialsSaved: (creds: StoredAdminPanelCredentials) => void;
  onUnlocked: (creds?: { username: string; password: string }) => void;
  onBackHome: () => void;
  onGoogleSignOut: () => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  logoUrl,
  siteName,
  isCloudAdminVerified,
  loadingCloudCreds = false,
  loadingGoogleAuth = false,
  wrongEmailSignedIn = null,
  statusMsg = '',
  unauthorizedHost = '',
  popupIssue = false,
  storageIssue = false,
  preferRedirect = false,
  storedCreds,
  adminEmail,
  pendingLogin = null,
  onClearPendingLogin,
  onRequestGoogleAuth,
  onRequestGooglePopup,
  onRequestGoogleRedirect,
  onCredentialsSaved,
  onUnlocked,
  onBackHome,
  onGoogleSignOut,
}) => {
  const isFirstRun = isCloudAdminVerified && !loadingCloudCreds && !storedCreds;
  const [mode, setMode] = useState<'login' | 'forgot'>('login');

  // Login fields
  const [loginUser, setLoginUser] = useState(() => {
    try {
      return window.localStorage.getItem('11xbdts_admin_last_user_v1') || '';
    } catch {
      return '';
    }
  });
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Setup / Reset fields
  const [setupUser, setSetupUser] = useState('admin');
  const [setupPass, setSetupPass] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [showSetupPass, setShowSetupPass] = useState(false);

  // Change / Forgot fields
  const [oldUser, setOldUser] = useState('');
  const [oldPass, setOldPass] = useState('');
  const [newUser, setNewUser] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newConfirm, setNewConfirm] = useState('');
  const [showChangePass, setShowChangePass] = useState(false);
  const [ownerResetMode, setOwnerResetMode] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedHost, setCopiedHost] = useState(false);
  const [copiedAdminUrl, setCopiedAdminUrl] = useState(false);
  const [failedCount, setFailedCount] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number>(0);
  const [nowTick, setNowTick] = useState<number>(Date.now());

  const remainingLockSec = Math.max(0, Math.ceil((lockedUntil - nowTick) / 1000));
  const isTemporarilyLocked = remainingLockSec > 0;
  const isAndroid =
    typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');
  const adminUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/admin` : '';
  const chromeIntentUrl =
    typeof window !== 'undefined' && isAndroid
      ? `intent://${window.location.host}/admin#Intent;scheme=${window.location.protocol.replace(':', '')};package=com.android.chrome;end`
      : '';

  useEffect(() => {
    if (!isTemporarilyLocked) return;
    const id = window.setInterval(() => {
      setNowTick(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [isTemporarilyLocked]);

  // If the user already typed username/password before completing owner cloud verification,
  // auto-verify once Firestore loads panelCreds so they never have to type twice.
  useEffect(() => {
    if (!isCloudAdminVerified || loadingCloudCreds || !pendingLogin) return;
    if (!storedCreds) {
      setSetupUser(pendingLogin.username.trim() || 'admin');
      if (pendingLogin.password.length >= 6) {
        setSetupPass(pendingLogin.password);
        setSetupConfirm(pendingLogin.password);
      }
      onClearPendingLogin?.();
      return;
    }

    let cancelled = false;
    setSubmitting(true);
    setErrorMsg('');
    verifyAdminPanelCredentials(pendingLogin.username, pendingLogin.password, storedCreds)
      .then((valid) => {
        if (cancelled) return;
        onClearPendingLogin?.();
        if (valid) {
          setFailedCount(0);
          setLoginPass('');
          playSuccessSound();
          onUnlocked({ username: pendingLogin.username.trim(), password: pendingLogin.password });
        } else {
          setLoginUser(pendingLogin.username);
          playErrorSound();
          setErrorMsg('ইউজারনেম অথবা পাসওয়ার্ড সঠিক নয়।');
        }
      })
      .catch(() => {
        if (cancelled) return;
        onClearPendingLogin?.();
        playErrorSound();
        setErrorMsg('যাচাই করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
      })
      .finally(() => {
        if (!cancelled) setSubmitting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isCloudAdminVerified,
    loadingCloudCreds,
    pendingLogin,
    storedCreds,
    onClearPendingLogin,
    onUnlocked,
  ]);

  const registerFailure = (msg: string) => {
    playErrorSound();
    const nextCount = failedCount + 1;
    if (nextCount >= MAX_FAILED_ATTEMPTS) {
      setFailedCount(0);
      const until = Date.now() + LOCKOUT_MS;
      setLockedUntil(until);
      setNowTick(Date.now());
      setErrorMsg('একাধিকবার ভুল তথ্য দেওয়া হয়েছে। অনুগ্রহ করে ৩০ সেকেন্ড পর আবার চেষ্টা করুন।');
    } else {
      setFailedCount(nextCount);
      setErrorMsg(msg);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const validation = validateAdminCredentialInputs(setupUser, setupPass, setupConfirm);
    if (!validation.ok) {
      playErrorSound();
      setErrorMsg(validation.error);
      return;
    }
    setSubmitting(true);
    try {
      const creds = await createAdminPanelCredentials(validation.username, setupPass);
      await adminSavePanelCredentials(creds);
      onCredentialsSaved(creds);
      playSuccessSound();
      setSetupPass('');
      setSetupConfirm('');
      onUnlocked({ username: validation.username, password: setupPass });
    } catch (err) {
      playErrorSound();
      setErrorMsg(err instanceof Error ? err.message : 'সেভ করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isTemporarilyLocked || submitting || loadingGoogleAuth || loadingCloudCreds) return;
    setErrorMsg('');
    setSuccessMsg('');
    const cleanUser = loginUser.trim();
    if (!cleanUser || !loginPass) {
      playErrorSound();
      setErrorMsg('Please enter both username and password.');
      return;
    }

    // If cloud admin auth is not active yet, verify owner identity first and auto-continue.
    if (!isCloudAdminVerified) {
      await onRequestGoogleAuth({ username: cleanUser, password: loginPass });
      return;
    }

    if (!storedCreds) return;

    setSubmitting(true);
    try {
      const valid = await verifyAdminPanelCredentials(cleanUser, loginPass, storedCreds);
      if (!valid) {
        registerFailure('Invalid username or password. (ইউজারনেম অথবা পাসওয়ার্ড সঠিক নয়)');
        return;
      }
      setFailedCount(0);
      const enteredPass = loginPass;
      setLoginPass('');
      playSuccessSound();
      onUnlocked({ username: cleanUser, password: enteredPass });
    } catch {
      playErrorSound();
      setErrorMsg('Verification failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isTemporarilyLocked || submitting) return;
    setErrorMsg('');
    setSuccessMsg('');

    if (!isCloudAdminVerified) {
      await onRequestGoogleAuth();
      return;
    }

    const validation = validateAdminCredentialInputs(newUser, newPass, newConfirm);
    if (!validation.ok) {
      playErrorSound();
      setErrorMsg(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      if (storedCreds && !ownerResetMode) {
        if (!oldUser.trim() || !oldPass) {
          playErrorSound();
          setErrorMsg('প্রথমে পুরাতন ইউজারনেম এবং পাসওয়ার্ড দিন অথবা নিচে রিসেট অপশন ব্যবহার করুন।');
          return;
        }
        const oldOk = await verifyAdminPanelCredentials(oldUser, oldPass, storedCreds);
        if (!oldOk) {
          registerFailure('পুরাতন ইউজারনেম অথবা পাসওয়ার্ড সঠিক নয়।');
          return;
        }
      }
      const nextCreds = await createAdminPanelCredentials(validation.username, newPass);
      await adminSavePanelCredentials(nextCreds);
      onCredentialsSaved(nextCreds);
      setFailedCount(0);
      setOldUser('');
      setOldPass('');
      setNewUser('');
      setNewPass('');
      setNewConfirm('');
      setOwnerResetMode(false);
      playSuccessSound();
      setSuccessMsg('Password updated successfully! Sign in with your new credentials.');
      setMode('login');
      setLoginUser(nextCreds.adminUsername);
    } catch (err) {
      playErrorSound();
      setErrorMsg(err instanceof Error ? err.message : 'পরিবর্তন করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const activeError = errorMsg || statusMsg;

  return (
    <div className="fixed inset-0 z-50 bg-[#ffffff] text-slate-900 overflow-y-auto flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-[420px] flex flex-col items-center">
        {/* Top Brand Badge */}
        <div className="bg-black rounded-2xl px-6 py-3 shadow-sm flex items-center justify-center mb-5">
          <img
            src={logoUrl}
            alt={siteName}
            className="h-9 sm:h-10 w-auto max-w-[180px] object-contain"
            referrerPolicy="no-referrer"
          />
        </div>

        {/* Heading */}
        <h1 className="text-2xl sm:text-[26px] font-bold text-slate-900 tracking-tight text-center">
          {isFirstRun
            ? 'Setup Admin Login'
            : mode === 'forgot'
              ? 'Reset Password'
              : 'Admin Login'}
        </h1>
        <p className="text-sm text-slate-500 mt-1.5 text-center">
          {isFirstRun
            ? 'Create your admin username and password to secure the dashboard.'
            : mode === 'forgot'
              ? 'Update or reset your admin login credentials.'
              : 'Sign in to manage requests and settings.'}
        </p>

        {/* White Card */}
        <div className="w-full mt-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
          {wrongEmailSignedIn && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold space-y-2">
              <div>Signed-in account ({wrongEmailSignedIn}) is not authorized as admin.</div>
              <button
                type="button"
                onClick={onGoogleSignOut}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}

          {activeError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <span>{activeError}</span>
              </div>
              {unauthorizedHost && (
                <div className="space-y-2 pt-2 border-t border-rose-200/70">
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <code className="text-[11px] font-mono text-slate-800 truncate flex-1">
                      {unauthorizedHost}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(unauthorizedHost);
                        setCopiedHost(true);
                        setTimeout(() => setCopiedHost(false), 1800);
                      }}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-900 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedHost ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedHost ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <a
                    href="https://console.firebase.google.com/project/gen-lang-client-0318251266/authentication/settings"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-[11px] flex items-center justify-center gap-1.5"
                  >
                    <span>Open Firebase Authorized Domains</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
              {(popupIssue || storageIssue) && !isCloudAdminVerified && (
                <div className="pt-2 border-t border-rose-200/70 space-y-2">
                  {onRequestGooglePopup && (
                    <button
                      type="button"
                      disabled={loadingGoogleAuth}
                      onClick={() =>
                        void onRequestGooglePopup(
                          loginUser.trim() && loginPass
                            ? { username: loginUser.trim(), password: loginPass }
                            : undefined
                        )
                      }
                      className="w-full py-2.5 px-3 rounded-lg bg-[#1e293b] hover:bg-[#0f172a] disabled:opacity-60 text-white font-bold text-xs cursor-pointer transition"
                    >
                      পপআপ দিয়ে Google সাইন-ইন চেষ্টা করুন
                    </button>
                  )}
                  {onRequestGoogleRedirect && (
                    <button
                      type="button"
                      disabled={loadingGoogleAuth}
                      onClick={() =>
                        void onRequestGoogleRedirect(
                          loginUser.trim() && loginPass
                            ? { username: loginUser.trim(), password: loginPass }
                            : undefined
                        )
                      }
                      className="w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-60 text-slate-800 font-bold text-xs cursor-pointer transition"
                    >
                      {loadingGoogleAuth
                        ? 'সাইন-ইন শুরু হচ্ছে...'
                        : 'একই ট্যাবে গুগল দিয়ে সাইন-ইন করুন'}
                    </button>
                  )}
                  {chromeIntentUrl && (
                    <a
                      href={chromeIntentUrl}
                      className="w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>সরাসরি Chrome ব্রাউজারে খুলুন</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (adminUrl) {
                        navigator.clipboard?.writeText(adminUrl).catch(() => {});
                        setCopiedAdminUrl(true);
                        setTimeout(() => setCopiedAdminUrl(false), 2000);
                      }
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedAdminUrl ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedAdminUrl
                        ? 'লিংক কপি হয়েছে — Chrome-এ পেস্ট করুন'
                        : 'লিংক কপি করে Chrome ব্রাউজারে খুলুন'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {loadingCloudCreds ? (
            <div className="py-8 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-slate-700 mx-auto animate-pulse" />
              <div className="text-sm font-semibold text-slate-700">Verifying credentials...</div>
            </div>
          ) : isFirstRun ? (
            <form onSubmit={handleSetupSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">Username</label>
                <input
                  type="text"
                  value={setupUser}
                  onChange={(e) => setSetupUser(e.target.value)}
                  placeholder="admin"
                  autoComplete="username"
                  className="w-full px-4 py-3 rounded-xl bg-[#eaf1f8] border border-slate-300 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 outline-none text-sm text-slate-900"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">New Password</label>
                <div className="relative">
                  <input
                    type={showSetupPass ? 'text' : 'password'}
                    value={setupPass}
                    onChange={(e) => setSetupPass(e.target.value)}
                    placeholder="Minimum 6 characters"
                    autoComplete="new-password"
                    className="w-full pl-4 pr-11 py-3 rounded-xl bg-[#eaf1f8] border border-slate-300 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 outline-none text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSetupPass((v) => !v)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showSetupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">Confirm Password</label>
                <input
                  type={showSetupPass ? 'text' : 'password'}
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="w-full px-4 py-3 rounded-xl bg-[#eaf1f8] border border-slate-300 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 outline-none text-sm text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-xl bg-[#1e293b] hover:bg-[#0f172a] disabled:opacity-60 text-white font-bold text-sm tracking-wide uppercase transition cursor-pointer shadow-sm"
              >
                {submitting ? 'SAVING...' : 'SAVE & LOGIN TO DASHBOARD'}
              </button>
            </form>
          ) : mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-5">
              {!isCloudAdminVerified ? (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <p className="text-[11px] text-slate-600 leading-relaxed text-center">
                    যেকোনো নতুন ব্রাউজারে প্রথমে একবার আপনার অনুমোদিত <strong>Gmail</strong> দিয়ে অ্যাডমিন যাচাই করুন।
                  </p>
                  {preferRedirect && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed space-y-1">
                      <div className="font-bold">UC/মোবাইল ব্রাউজার শনাক্ত হয়েছে</div>
                      <p>
                        UC Browser অনেক সময় Google লগইন কুকি/পপআপ ব্লক করে। নিচের পপআপ বা রিডাইরেক্ট বাটন কাজ না করলে এক ট্যাপেই <strong>Chrome</strong>-এ খুলুন, অথবা ডিপোজিট/উইথড্রের জন্য <strong>মডারেটর প্যানেল</strong> (Gmail ছাড়াই) ব্যবহার করুন।
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={loadingGoogleAuth || submitting}
                    onClick={() =>
                      void onRequestGoogleAuth(
                        loginUser.trim() && loginPass
                          ? { username: loginUser.trim(), password: loginPass }
                          : undefined
                      )
                    }
                    className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-60 text-slate-900 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {loadingGoogleAuth
                        ? 'Google যাচাই চলছে...'
                        : 'Google (Gmail) দিয়ে অ্যাডমিন যাচাই করুন'}
                    </span>
                  </button>
                  {onRequestGoogleRedirect && (
                    <button
                      type="button"
                      disabled={loadingGoogleAuth}
                      onClick={() =>
                        void onRequestGoogleRedirect(
                          loginUser.trim() && loginPass
                            ? { username: loginUser.trim(), password: loginPass }
                            : undefined
                        )
                      }
                      className={`w-full py-2 px-3 rounded-xl text-[11px] font-bold transition cursor-pointer disabled:opacity-60 ${
                        preferRedirect
                          ? 'bg-slate-800 hover:bg-slate-900 text-white'
                          : 'text-slate-500 hover:text-slate-800 underline bg-transparent'
                      }`}
                    >
                      {preferRedirect
                        ? 'বিকল্প: একই ট্যাবে Google সাইন-ইন (Redirect)'
                        : 'UC/মোবাইল ব্রাউজার? একই ট্যাবে সাইন-ইন করুন'}
                    </button>
                  )}
                  {preferRedirect && (
                    <div className="space-y-2 pt-1">
                      {chromeIntentUrl && (
                        <a
                          href={chromeIntentUrl}
                          className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Chrome ব্রাউজারে অ্যাডমিন প্যানেল খুলুন</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (adminUrl) {
                            navigator.clipboard?.writeText(adminUrl).catch(() => {});
                            setCopiedAdminUrl(true);
                            setTimeout(() => setCopiedAdminUrl(false), 2000);
                          }
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {copiedAdminUrl ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {copiedAdminUrl
                            ? 'লিংক কপি হয়েছে — Chrome-এ পেস্ট করুন'
                            : 'লিংক কপি করুন'}
                        </span>
                      </button>
                      <a
                        href="/moderator"
                        className="block text-center text-[11px] font-bold text-amber-700 hover:text-amber-900 underline pt-0.5"
                      >
                        Gmail ছাড়াই ডিপোজিট/উইথড্র? মডারেটর প্যানেলে যান →
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>Gmail যাচাই সম্পন্ন — এখন ইউজারনেম ও পাসওয়ার্ড দিন</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">Username</label>
                <input
                  type="text"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  placeholder="Enter username"
                  autoComplete="username"
                  className="w-full px-4 py-3 rounded-xl bg-[#eaf1f8] border border-slate-300 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 outline-none text-sm text-slate-900"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">Password</label>
                <div className="relative">
                  <input
                    type={showLoginPass ? 'text' : 'password'}
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    className="w-full pl-4 pr-11 py-3 rounded-xl bg-[#eaf1f8] border border-slate-300 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 outline-none text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass((v) => !v)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || loadingGoogleAuth || isTemporarilyLocked}
                className="w-full py-3.5 rounded-xl bg-[#1e293b] hover:bg-[#0f172a] disabled:opacity-60 text-white font-bold text-sm tracking-wide uppercase transition cursor-pointer shadow-sm"
              >
                {isTemporarilyLocked
                  ? `WAIT (${remainingLockSec}s)`
                  : submitting || loadingGoogleAuth
                    ? 'SIGNING IN...'
                    : 'LOGIN TO DASHBOARD'}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setErrorMsg('');
                    setSuccessMsg('');
                    setOwnerResetMode(false);
                  }}
                  className="text-xs sm:text-[13px] font-medium text-slate-700 hover:text-slate-950 transition cursor-pointer"
                >
                  Forgot Password? (পাসওয়ার্ড ফরগেট)
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              {!isCloudAdminVerified ? (
                <div className="space-y-3 text-center">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    পাসওয়ার্ড রিসেট করতে প্রথমে মালিকের ভেরিফায়েড অ্যাডমিন একাউন্ট দিয়ে নিশ্চিত করুন।
                  </p>
                  <button
                    type="submit"
                    disabled={loadingGoogleAuth}
                    className="w-full py-3 rounded-xl bg-[#1e293b] hover:bg-[#0f172a] disabled:opacity-60 text-white font-bold text-sm tracking-wide transition cursor-pointer"
                  >
                    {loadingGoogleAuth ? 'VERIFYING...' : 'VERIFY OWNER TO RESET'}
                  </button>
                </div>
              ) : (
                <>
                  {storedCreds && !ownerResetMode && (
                    <div className="space-y-3 pb-3 border-b border-slate-200">
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-slate-600">
                          Current Username
                        </label>
                        <input
                          type="text"
                          value={oldUser}
                          onChange={(e) => setOldUser(e.target.value)}
                          placeholder="Current username"
                          autoComplete="username"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#eaf1f8] border border-slate-300 focus:border-slate-500 outline-none text-sm text-slate-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-slate-600">
                          Current Password
                        </label>
                        <div className="relative">
                          <input
                            type={showChangePass ? 'text' : 'password'}
                            value={oldPass}
                            onChange={(e) => setOldPass(e.target.value)}
                            placeholder="Current password"
                            autoComplete="current-password"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#eaf1f8] border border-slate-300 focus:border-slate-500 outline-none text-sm text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => setShowChangePass((v) => !v)}
                            className="p-1.5 text-slate-500 hover:text-slate-800 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                            aria-label="Toggle password visibility"
                          >
                            {showChangePass ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setOwnerResetMode(true);
                          setNewUser(storedCreds.adminUsername);
                          setErrorMsg('');
                        }}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                      >
                        পুরাতন পাসওয়ার্ড মনে নেই? মালিক হিসেবে সরাসরি রিসেট করুন
                      </button>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600">New Username</label>
                      <input
                        type="text"
                        value={newUser}
                        onChange={(e) => setNewUser(e.target.value)}
                        placeholder="admin"
                        autoComplete="username"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#eaf1f8] border border-slate-300 focus:border-slate-500 outline-none text-sm text-slate-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600">New Password</label>
                      <input
                        type={showChangePass ? 'text' : 'password'}
                        value={newPass}
                        onChange={(e) => setNewPass(e.target.value)}
                        placeholder="Minimum 6 characters"
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#eaf1f8] border border-slate-300 focus:border-slate-500 outline-none text-sm text-slate-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600">
                        Confirm Password
                      </label>
                      <input
                        type={showChangePass ? 'text' : 'password'}
                        value={newConfirm}
                        onChange={(e) => setNewConfirm(e.target.value)}
                        placeholder="Re-enter new password"
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#eaf1f8] border border-slate-300 focus:border-slate-500 outline-none text-sm text-slate-900"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || isTemporarilyLocked}
                    className="w-full py-3.5 rounded-xl bg-[#1e293b] hover:bg-[#0f172a] disabled:opacity-60 text-white font-bold text-sm tracking-wide uppercase transition cursor-pointer shadow-sm"
                  >
                    {submitting ? 'UPDATING...' : 'UPDATE PASSWORD'}
                  </button>
                </>
              )}

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setOwnerResetMode(false);
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Back to Login
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer links */}
        <div className="w-full mt-5 flex items-center justify-between px-1 text-xs text-slate-500">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 hover:text-slate-900 font-medium cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>

          {isCloudAdminVerified && (
            <div className="flex items-center gap-2 min-w-0">
              {adminEmail && <span className="truncate max-w-[160px] text-[11px]">{adminEmail}</span>}
              <button
                type="button"
                onClick={onGoogleSignOut}
                className="text-rose-600 hover:text-rose-800 font-semibold cursor-pointer shrink-0"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
