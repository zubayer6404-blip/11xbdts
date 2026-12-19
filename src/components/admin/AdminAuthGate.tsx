import React, { useEffect, useState } from 'react';
import {
  Lock,
  LogIn,
  KeyRound,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  ShieldCheck,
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

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

interface AdminAuthGateProps {
  storedCreds: StoredAdminPanelCredentials | null;
  adminEmail?: string | null;
  onCredentialsSaved: (creds: StoredAdminPanelCredentials) => void;
  onUnlocked: () => void;
  onBackHome: () => void;
  onGoogleSignOut: () => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  storedCreds,
  adminEmail,
  onCredentialsSaved,
  onUnlocked,
  onBackHome,
  onGoogleSignOut,
}) => {
  const isFirstRun = !storedCreds;
  const [mode, setMode] = useState<'login' | 'change'>('login');

  // Login fields
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // First-run setup fields
  const [setupUser, setSetupUser] = useState('');
  const [setupPass, setSetupPass] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [showSetupPass, setShowSetupPass] = useState(false);

  // Change credentials fields
  const [oldUser, setOldUser] = useState('');
  const [oldPass, setOldPass] = useState('');
  const [newUser, setNewUser] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newConfirm, setNewConfirm] = useState('');
  const [showChangePass, setShowChangePass] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [failedCount, setFailedCount] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number>(0);
  const [nowTick, setNowTick] = useState<number>(Date.now());

  const remainingLockSec = Math.max(0, Math.ceil((lockedUntil - nowTick) / 1000));
  const isTemporarilyLocked = remainingLockSec > 0;

  useEffect(() => {
    if (!isTemporarilyLocked) return;
    const id = window.setInterval(() => {
      setNowTick(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [isTemporarilyLocked]);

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
      onUnlocked();
    } catch (err) {
      playErrorSound();
      setErrorMsg(err instanceof Error ? err.message : 'সেভ করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storedCreds || isTemporarilyLocked) return;
    setErrorMsg('');
    setSuccessMsg('');
    if (!loginUser.trim() || !loginPass) {
      playErrorSound();
      setErrorMsg('ইউজারনেম এবং পাসওয়ার্ড দুটিই লিখুন।');
      return;
    }
    setSubmitting(true);
    try {
      const valid = await verifyAdminPanelCredentials(loginUser, loginPass, storedCreds);
      if (!valid) {
        registerFailure('ইউজারনেম অথবা পাসওয়ার্ড সঠিক নয়।');
        return;
      }
      setFailedCount(0);
      setLoginPass('');
      playSuccessSound();
      onUnlocked();
    } catch {
      playErrorSound();
      setErrorMsg('যাচাই করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storedCreds || isTemporarilyLocked) return;
    setErrorMsg('');
    setSuccessMsg('');
    if (!oldUser.trim() || !oldPass) {
      playErrorSound();
      setErrorMsg('প্রথমে পুরাতন ইউজারনেম এবং পুরাতন পাসওয়ার্ড লিখুন।');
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
      const oldOk = await verifyAdminPanelCredentials(oldUser, oldPass, storedCreds);
      if (!oldOk) {
        registerFailure('পুরাতন ইউজারনেম অথবা পুরাতন পাসওয়ার্ড সঠিক নয়।');
        return;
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
      playSuccessSound();
      setSuccessMsg('ইউজারনেম ও পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে! এখন নতুন তথ্য দিয়ে সাইন ইন করুন।');
      setMode('login');
      setLoginUser(nextCreds.adminUsername);
    } catch (err) {
      playErrorSound();
      setErrorMsg(err instanceof Error ? err.message : 'পরিবর্তন করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  if (isFirstRun) {
    return (
      <div className="max-w-md mx-auto bg-[#111622] border border-amber-500/30 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xl">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-400 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-black text-white">অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড সেট করুন</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            প্রথমবার নিরাপত্তার জন্য আপনার নিজের অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড নির্ধারণ করুন। এর পর থেকে প্রতিবার এই তথ্য দিয়েই অ্যাডমিন প্যানেলে প্রবেশ করতে হবে।
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSetupSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-200">নতুন ইউজারনেম</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={setupUser}
                onChange={(e) => setSetupUser(e.target.value)}
                placeholder="যেমন: admin_boss"
                autoComplete="username"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#0A0E17] border border-white/15 focus:border-amber-400/60 outline-none text-sm text-white"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-200">নতুন পাসওয়ার্ড</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showSetupPass ? 'text' : 'password'}
                value={setupPass}
                onChange={(e) => setSetupPass(e.target.value)}
                placeholder="কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড"
                autoComplete="new-password"
                className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#0A0E17] border border-white/15 focus:border-amber-400/60 outline-none text-sm text-white"
              />
              <button
                type="button"
                onClick={() => setShowSetupPass((v) => !v)}
                className="p-1.5 text-slate-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="পাসওয়ার্ড দেখুন"
              >
                {showSetupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-200">পাসওয়ার্ড নিশ্চিত করুন</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showSetupPass ? 'text' : 'password'}
                value={setupConfirm}
                onChange={(e) => setSetupConfirm(e.target.value)}
                placeholder="একই পাসওয়ার্ড আবার লিখুন"
                autoComplete="new-password"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#0A0E17] border border-white/15 focus:border-amber-400/60 outline-none text-sm text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-60 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-500/20"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{submitting ? 'সংরক্ষণ হচ্ছে...' : 'সেটআপ সম্পন্ন করে প্রবেশ করুন'}</span>
          </button>
        </form>

        <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[11px] text-slate-400">
          <span className="truncate max-w-[65%]">{adminEmail}</span>
          <button
            type="button"
            onClick={onGoogleSignOut}
            className="text-rose-300 hover:text-rose-200 font-bold cursor-pointer"
          >
            সাইন আউট
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto bg-[#111622] border border-amber-500/30 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xl">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-400 flex items-center justify-center mx-auto">
          {mode === 'login' ? <Lock className="w-7 h-7" /> : <KeyRound className="w-7 h-7" />}
        </div>
        <h1 className="text-lg font-black text-white">
          {mode === 'login' ? 'অ্যাডমিন প্যানেল সাইন ইন' : 'ইউজারনেম ও পাসওয়ার্ড পরিবর্তন'}
        </h1>
        <p className="text-xs text-slate-400 leading-relaxed">
          {mode === 'login'
            ? 'অ্যাডমিন প্যানেলে প্রবেশ করতে আপনার ইউজারনেম এবং পাসওয়ার্ড দিন।'
            : 'পরিবর্তন করতে প্রথমে পুরাতন ইউজারনেম ও পাসওয়ার্ড দিন, তারপর নতুন ইউজারনেম ও পাসওয়ার্ড দিন।'}
        </p>
      </div>

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-2 gap-1.5 bg-[#0A0E17] p-1 rounded-xl border border-white/10">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setErrorMsg('');
            setSuccessMsg('');
          }}
          className={`py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
            mode === 'login'
              ? 'bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950'
              : 'text-slate-300 hover:bg-white/6'
          }`}
        >
          সাইন ইন
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('change');
            setErrorMsg('');
            setSuccessMsg('');
          }}
          className={`py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
            mode === 'change'
              ? 'bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950'
              : 'text-slate-300 hover:bg-white/6'
          }`}
        >
          পাসওয়ার্ড পরিবর্তন
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {mode === 'login' ? (
        <form onSubmit={handleLoginSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-200">ইউজারনেম</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                placeholder="আপনার অ্যাডমিন ইউজারনেম"
                autoComplete="username"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#0A0E17] border border-white/15 focus:border-amber-400/60 outline-none text-sm text-white"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-200">পাসওয়ার্ড</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showLoginPass ? 'text' : 'password'}
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="আপনার পাসওয়ার্ড"
                autoComplete="current-password"
                className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#0A0E17] border border-white/15 focus:border-amber-400/60 outline-none text-sm text-white"
              />
              <button
                type="button"
                onClick={() => setShowLoginPass((v) => !v)}
                className="p-1.5 text-slate-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="পাসওয়ার্ড দেখুন"
              >
                {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || isTemporarilyLocked}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-60 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-500/20"
          >
            <LogIn className="w-4 h-4" />
            <span>
              {isTemporarilyLocked
                ? `অপেক্ষা করুন (${remainingLockSec} সে.)`
                : submitting
                  ? 'যাচাই হচ্ছে...'
                  : 'সাইন ইন করুন'}
            </span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleChangeSubmit} className="space-y-3">
          <div className="p-3 rounded-xl bg-[#0A0E17] border border-white/10 space-y-2.5">
            <div className="text-[11px] font-black text-amber-300">ধাপ ১: পুরাতন তথ্য দিন</div>
            <input
              type="text"
              value={oldUser}
              onChange={(e) => setOldUser(e.target.value)}
              placeholder="পুরাতন ইউজারনেম"
              autoComplete="username"
              className="w-full px-3 py-2 rounded-lg bg-[#111622] border border-white/15 focus:border-amber-400/60 outline-none text-xs text-white"
            />
            <div className="relative">
              <input
                type={showChangePass ? 'text' : 'password'}
                value={oldPass}
                onChange={(e) => setOldPass(e.target.value)}
                placeholder="পুরাতন পাসওয়ার্ড"
                autoComplete="current-password"
                className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#111622] border border-white/15 focus:border-amber-400/60 outline-none text-xs text-white"
              />
              <button
                type="button"
                onClick={() => setShowChangePass((v) => !v)}
                className="p-1 text-slate-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="পাসওয়ার্ড দেখুন"
              >
                {showChangePass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#0A0E17] border border-amber-500/25 space-y-2.5">
            <div className="text-[11px] font-black text-emerald-300">ধাপ ২: নতুন তথ্য দিন</div>
            <input
              type="text"
              value={newUser}
              onChange={(e) => setNewUser(e.target.value)}
              placeholder="নতুন ইউজারনেম"
              autoComplete="username"
              className="w-full px-3 py-2 rounded-lg bg-[#111622] border border-white/15 focus:border-amber-400/60 outline-none text-xs text-white"
            />
            <input
              type={showChangePass ? 'text' : 'password'}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
              autoComplete="new-password"
              className="w-full px-3 py-2 rounded-lg bg-[#111622] border border-white/15 focus:border-amber-400/60 outline-none text-xs text-white"
            />
            <input
              type={showChangePass ? 'text' : 'password'}
              value={newConfirm}
              onChange={(e) => setNewConfirm(e.target.value)}
              placeholder="নতুন পাসওয়ার্ড আবার লিখুন"
              autoComplete="new-password"
              className="w-full px-3 py-2 rounded-lg bg-[#111622] border border-white/15 focus:border-amber-400/60 outline-none text-xs text-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || isTemporarilyLocked}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-60 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-500/20"
          >
            <KeyRound className="w-4 h-4" />
            <span>
              {isTemporarilyLocked
                ? `অপেক্ষা করুন (${remainingLockSec} সে.)`
                : submitting
                  ? 'পরিবর্তন হচ্ছে...'
                  : 'ইউজারনেম ও পাসওয়ার্ড পরিবর্তন করুন'}
            </span>
          </button>
        </form>
      )}

      <div className="space-y-2 pt-2 border-t border-white/10">
        <button
          type="button"
          onClick={onBackHome}
          className="w-full py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
          <span>হোম পেজে ফিরে যান</span>
        </button>

        <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
          <span className="truncate max-w-[65%]">{adminEmail}</span>
          <button
            type="button"
            onClick={onGoogleSignOut}
            className="text-rose-300 hover:text-rose-200 font-bold cursor-pointer"
          >
            সাইন আউট
          </button>
        </div>
      </div>
    </div>
  );
};
