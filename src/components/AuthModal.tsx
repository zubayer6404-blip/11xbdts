import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff } from 'lucide-react';
import { UserProfile } from '../types';
import { playSuccessSound, playErrorSound } from '../utils/audio';
import {
  getSavedLoginCredentials,
  saveLoginCredentials,
  findAccountRecord,
  registerAccountRecord,
  isUsernameTaken,
  promptBrowserSaveAccount,
} from '../utils/storage';
import {
  loginPlayerFromFirestore,
  fetchPlayerProfileFromFirestore,
  registerPlayerInFirestore,
  checkUsernameAvailabilityInFirestore,
  normalizeRegistrationUsername,
} from '../services/firestoreSync';
import { useLanguage } from '../i18n/LanguageContext';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onLoginSuccess: (
    user: UserProfile,
    isNewUser?: boolean,
    submittedCreds?: { identifier: string; password: string; alreadySaved: boolean }
  ) => void;
}

const COUNTRIES = [
  { name: 'সৌদি আরব', nameEn: 'Saudi Arabia', flag: '🇸🇦', code: '+966' },
  { name: 'সংযুক্ত আরব আমিরাত (দুবাই)', nameEn: 'UAE (Dubai)', flag: '🇦🇪', code: '+971' },
  { name: 'কাতার', nameEn: 'Qatar', flag: '🇶🇦', code: '+974' },
  { name: 'কুয়েত', nameEn: 'Kuwait', flag: '🇰🇼', code: '+965' },
  { name: 'ওমান', nameEn: 'Oman', flag: '🇴🇲', code: '+968' },
  { name: 'মালয়েশিয়া', nameEn: 'Malaysia', flag: '🇲🇾', code: '+60' },
  { name: 'সিঙ্গাপুর', nameEn: 'Singapore', flag: '🇸🇬', code: '+65' },
  { name: 'বাংলাদেশ', nameEn: 'Bangladesh', flag: '🇧🇩', code: '+880' },
];

const supportsTextSecurity =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('-webkit-text-security', 'disc');

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode = 'login',
  onClose,
  onLoginSuccess,
}) => {
  const { isEn } = useLanguage();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [country, setCountry] = useState(COUNTRIES[0].name);
  const [phone, setPhone] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [formSessionId, setFormSessionId] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMsg('');
      setLoading(false);
      setShowPassword(false);
      setFormSessionId((prev) => prev + 1);

      const saved = getSavedLoginCredentials();
      if (saved) {
        setLoginIdentifier(saved.identifier);
        setPassword(saved.password);
        setRememberMe(true);
      } else {
        setLoginIdentifier('');
        setPassword('');
        setRememberMe(false);
      }
      setName('');
      setPhone('');
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const selectedCountryObj = COUNTRIES.find((c) => c.name === country) || COUNTRIES[0];

  const handleToggleRemember = (checked: boolean) => {
    setRememberMe(checked);
    if (!checked) {
      saveLoginCredentials(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg('');

    if (mode === 'register') {
      const cleanName = normalizeRegistrationUsername(name);
      if (!cleanName || cleanName.length < 3) {
        playErrorSound();
        setErrorMsg(
          isEn
            ? 'Please enter a name of at least 3 characters.'
            : 'দয়া করে কমপক্ষে ৩ অক্ষরের আপনার নাম লিখুন।'
        );
        return;
      }
      if (isUsernameTaken(cleanName)) {
        playErrorSound();
        setErrorMsg(
          isEn
            ? 'This name is already registered! Please choose another.'
            : 'এই নামটি ইতিমধ্যে রেজিস্ট্রেশন করা আছে! অন্য একটি নাম দিন।'
        );
        return;
      }
      if (!phone.trim() || phone.length < 6) {
        playErrorSound();
        setErrorMsg(
          isEn
            ? 'Please enter a valid mobile or WhatsApp number.'
            : 'দয়া করে সঠিক মোবাইল বা হোয়াটসঅ্যাপ নম্বর দিন।'
        );
        return;
      }
      if (!password || password.length < 4) {
        playErrorSound();
        setErrorMsg(
          isEn
            ? 'Password must be at least 4 characters.'
            : 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।'
        );
        return;
      }

      setLoading(true);
      try {
        const availability = await checkUsernameAvailabilityInFirestore(cleanName);
        if (availability === 'TAKEN') {
          playErrorSound();
          setErrorMsg(
            isEn
              ? 'This name is already registered! Please choose another.'
              : 'এই নামটি ইতিমধ্যে রেজিস্ট্রেশন করা আছে! অন্য একটি নাম দিন।'
          );
          setLoading(false);
          return;
        }
        if (availability === 'ERROR') {
          playErrorSound();
          setErrorMsg(
            isEn
              ? 'Could not verify username availability. Please check your connection and try again.'
              : 'ইউজারনেমটি যাচাই করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
          );
          setLoading(false);
          return;
        }

        const newUser: UserProfile = {
          id: 'usr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          name: cleanName,
          country: `${selectedCountryObj.flag} ${isEn ? selectedCountryObj.nameEn : selectedCountryObj.name}`,
          phone: `${selectedCountryObj.code} ${phone.trim()}`,
          balance: 0,
          totalEarnings: 0,
          totalBetsCount: 0,
          winsCount: 0,
          lossCount: 0,
          vipLevel: 1,
          freeSpinAvailable: true,
          avatarSeed: cleanName.slice(0, 3).toLowerCase(),
          joinedAt: isEn ? 'Today' : 'আজ',
        };
        await registerPlayerInFirestore(newUser, password);
        registerAccountRecord(newUser, password);
        playSuccessSound();
        onLoginSuccess(newUser, true);
        onClose();
      } catch (err) {
        playErrorSound();
        if (err instanceof Error && err.message === 'USERNAME_TAKEN') {
          setErrorMsg(
            isEn
              ? 'This name is already registered! Please choose another.'
              : 'এই নামটি ইতিমধ্যে রেজিস্ট্রেশন করা আছে! অন্য একটি নাম দিন।'
          );
        } else {
          setErrorMsg(
            isEn
              ? 'Could not create account. Please try again.'
              : 'অ্যাকাউন্ট তৈরি করতে সমস্যা হয়েছে! আবার চেষ্টা করুন।'
          );
        }
      } finally {
        setLoading(false);
      }
    } else {
      const idVal = loginIdentifier.trim();
      if (!idVal || idVal.length < 3) {
        playErrorSound();
        setErrorMsg(
          isEn
            ? 'Please enter your mobile number or username.'
            : 'দয়া করে আপনার মোবাইল নম্বর অথবা ইউজার নেম লিখুন।'
        );
        return;
      }
      if (!password || password.length < 4) {
        playErrorSound();
        setErrorMsg(
          isEn
            ? 'Enter a valid password (at least 4 characters).'
            : 'সঠিক পাসওয়ার্ড লিখুন (কমপক্ষে ৪ অক্ষর)।'
        );
        return;
      }

      setLoading(true);
      try {
        let loggedUser: UserProfile | null = null;
        let cloudFailed = false;

        try {
          const cloudLogin = await loginPlayerFromFirestore(idVal, password);
          if (cloudLogin.status === 'WRONG_PASSWORD') {
            playErrorSound();
            setErrorMsg(
              isEn
                ? 'Incorrect password! Please try again.'
                : 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিয়ে চেষ্টা করুন।'
            );
            setLoading(false);
            return;
          }
          if (cloudLogin.status === 'SUSPENDED') {
            playErrorSound();
            setErrorMsg(
              isEn
                ? 'Your account has been temporarily suspended by admin. Please contact support.'
                : 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।'
            );
            setLoading(false);
            return;
          }
          if (cloudLogin.status === 'OK') {
            loggedUser = cloudLogin.profile;
            registerAccountRecord(loggedUser, password);
          }
        } catch {
          cloudFailed = true;
        }

        if (!loggedUser) {
          const existingAccount = findAccountRecord(idVal);
          if (!existingAccount) {
            playErrorSound();
            setErrorMsg(
              cloudFailed
                ? isEn
                  ? 'Could not connect to database! Check your internet and try again.'
                  : 'ডাটাবেজে সংযোগ করা যাচ্ছে না! ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
                : isEn
                  ? 'No account found with that username or mobile number! Please register first.'
                  : 'এই ইউজার নেম বা মোবাইল নম্বরে কোনো অ্যাকাউন্ট পাওয়া যায়নি! অনুগ্রহ করে আগে রেজিস্টার করুন।'
            );
            setLoading(false);
            return;
          }
          if (existingAccount.password !== password) {
            playErrorSound();
            setErrorMsg(
              isEn
                ? 'Incorrect password! Please try again.'
                : 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিয়ে চেষ্টা করুন।'
            );
            setLoading(false);
            return;
          }
          if (existingAccount.profile.suspended) {
            playErrorSound();
            setErrorMsg(
              isEn
                ? 'Your account has been temporarily suspended by admin. Please contact support.'
                : 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।'
            );
            setLoading(false);
            return;
          }
          loggedUser = existingAccount.profile;

          if (!cloudFailed) {
            try {
              const cloudLatest = await fetchPlayerProfileFromFirestore(loggedUser.id);
              if (!cloudLatest || !cloudLatest.exists) {
                await registerPlayerInFirestore(loggedUser, password);
              } else if (cloudLatest.suspended) {
                playErrorSound();
                setErrorMsg(
                  isEn
                    ? 'Your account has been temporarily suspended by admin. Please contact support.'
                    : 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।'
                );
                setLoading(false);
                return;
              } else {
                loggedUser = {
                  ...loggedUser,
                  balance: cloudLatest.balance,
                  totalEarnings: Math.max(loggedUser.totalEarnings, cloudLatest.totalEarnings),
                };
              }
            } catch {
              // ignore transient migration error
            }
          }
        }

        if (rememberMe) {
          saveLoginCredentials({ identifier: idVal, password });
        } else {
          saveLoginCredentials(null);
        }

        if (!rememberMe) {
          setLoginIdentifier('');
          setPassword('');
        }

        playSuccessSound();
        promptBrowserSaveAccount(idVal, password, loggedUser.name);
        onLoginSuccess(loggedUser, false, {
          identifier: idVal,
          password,
          alreadySaved: rememberMe,
        });
        onClose();
      } catch {
        playErrorSound();
        setErrorMsg(
          isEn
            ? 'Login failed! Check your internet connection and try again.'
            : 'লগইন করতে সমস্যা হয়েছে! ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
        );
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#121826] border border-amber-500/30 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl shadow-black/60 relative text-slate-100">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-[#0B0F17] via-[#22101A] to-[#451A03] border-b border-amber-500/25 p-5 text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-amber-200/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <h2 className="text-xl font-black text-amber-300">
            {mode === 'register'
              ? isEn
                ? 'Create New Account'
                : 'নতুন অ্যাকাউন্ট খুলুন'
              : isEn
                ? 'Login to Account'
                : 'অ্যাকাউন্টে লগইন করুন'}
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            {mode === 'register'
              ? isEn
                ? 'Register in simple steps and start playing games & quizzes.'
                : 'সহজ ধাপে নিবন্ধন করে খেলা ও কুইজ শুরু করুন।'
              : isEn
                ? 'Sign in using your mobile number or username and password.'
                : 'আপনার মোবাইল নম্বর অথবা ইউজার নেম ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।'}
          </p>
        </div>

        {/* Form Body */}
        <form
          key={formSessionId}
          onSubmit={handleSubmit}
          autoComplete="off"
          className="p-5 sm:p-6 space-y-4"
        >
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          {mode === 'login' ? (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  {isEn ? 'Mobile Number or Username' : 'মোবাইল নম্বর অথবা ইউজার নেম'}
                </label>
                <input
                  type="text"
                  name={`hp_login_id_${formSessionId}`}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  placeholder={isEn ? 'Enter mobile number or username' : 'মোবাইল নম্বর বা ইউজার নেম লিখুন'}
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  className="w-full bg-[#0A0E17] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  {isEn ? 'Password' : 'পাসওয়ার্ড'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : supportsTextSecurity ? 'text' : 'password'}
                    name={`hp_login_pw_${formSessionId}`}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                    placeholder={isEn ? 'Enter your password' : 'আপনার পাসওয়ার্ড লিখুন'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`w-full bg-[#0A0E17] border border-white/15 rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-colors ${
                      !showPassword && supportsTextSecurity ? 'password-mask' : ''
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-300 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => handleToggleRemember(e.target.checked)}
                  className="w-4 h-4 rounded border-white/20 text-amber-500 focus:ring-amber-400 cursor-pointer accent-amber-500"
                />
                <span className="font-medium">
                  {isEn ? 'Remember login info' : 'লগইন তথ্য সেভ রাখুন'}
                </span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 disabled:opacity-60 text-slate-950 font-black rounded-xl text-sm shadow-lg shadow-amber-500/20 transition-all active:scale-[0.99] cursor-pointer"
              >
                {loading
                  ? isEn
                    ? 'Verifying...'
                    : 'যাচাই করা হচ্ছে...'
                  : isEn
                    ? 'LOGIN'
                    : 'লগইন'}
              </button>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  {isEn ? 'Full Name' : 'আপনার পুরো নাম'}
                </label>
                <input
                  type="text"
                  placeholder={isEn ? 'e.g. Kamrul Hasan' : 'যেমন: মো. কামরুল হাসান'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#0A0E17] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  {isEn ? 'Country of Residence' : 'আপনি কোন দেশে থাকেন?'}
                </label>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full bg-[#0A0E17] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400 transition-colors cursor-pointer"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.flag} {isEn ? c.nameEn : c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  {isEn ? 'Mobile or WhatsApp Number' : 'মোবাইল বা হোয়াটসঅ্যাপ নম্বর'}
                </label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-white/15 bg-white/5 text-amber-300 text-xs font-mono font-bold">
                    {selectedCountryObj.code}
                  </span>
                  <input
                    type="tel"
                    placeholder={isEn ? '501234567' : '৫০১২৩৪৫৬৭'}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="flex-1 bg-[#0A0E17] border border-white/15 rounded-r-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  {isEn ? 'Password' : 'পাসওয়ার্ড (Password)'}
                </label>
                <input
                  type="password"
                  placeholder={isEn ? 'At least 4 characters' : 'কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#0A0E17] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
                />
              </div>

              <button
                type="submit"
                className="w-full mt-2 py-3.5 bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-slate-950 font-black rounded-xl text-sm shadow-lg shadow-amber-500/20 transition-all active:scale-[0.99] cursor-pointer"
              >
                {isEn ? 'Create Account & Start Playing' : 'অ্যাকাউন্ট খুলুন ও খেলা শুরু করুন'}
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
