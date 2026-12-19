import React from 'react';
import {
  Wallet,
  LogOut,
  User,
  Home,
  BookOpen,
  CircleDollarSign,
  Gift,
  Headphones,
  ArrowDownToLine,
  Globe,
  Check,
} from 'lucide-react';
import { ActiveTab, UserProfile } from '../types';
import { playClickSound } from '../utils/audio';
import { DEFAULT_SITE_LOGO_URL } from '../utils/storage';
import { useLanguage, AppLanguage } from '../i18n/LanguageContext';

interface HeaderProps {
  user: UserProfile | null;
  activeTab: ActiveTab;
  siteName?: string;
  siteLogoUrl?: string;
  onNavigate: (tab: ActiveTab) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenProfile: () => void;
  onGoHome: () => void;
  onLogout: () => void;
  onSecretToggleVip?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  activeTab,
  siteName = '11xbdts',
  siteLogoUrl,
  onNavigate,
  onOpenAuth,
  onOpenProfile,
  onGoHome,
  onLogout,
  onSecretToggleVip,
}) => {
  const tapCountRef = React.useRef(0);
  const tapTimerRef = React.useRef<number | null>(null);
  const langMenuRef = React.useRef<HTMLDivElement | null>(null);
  const [langMenuOpen, setLangMenuOpen] = React.useState(false);
  const { lang, setLang, isEn } = useLanguage();

  React.useEffect(() => {
    if (!langMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [langMenuOpen]);

  const handleLogoClick = () => {
    playClickSound();
    tapCountRef.current += 1;
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
    }
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      if (onSecretToggleVip) onSecretToggleVip();
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 2200);
    onGoHome();
  };

  const navItems: { id: ActiveTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'home', label: isEn ? 'Home' : 'হোম', icon: Home },
    { id: 'quiz', label: isEn ? 'Quiz' : 'কুইজ', icon: BookOpen },
    { id: 'deposit', label: isEn ? 'Deposit' : 'ডিপোজিট', icon: CircleDollarSign },
    { id: 'withdraw', label: isEn ? 'Withdraw' : 'উত্তোলন', icon: ArrowDownToLine },
    { id: 'promotions', label: isEn ? 'Offers' : 'অফার', icon: Gift },
    { id: 'support', label: isEn ? 'Support' : 'সাপোর্ট', icon: Headphones },
  ];

  const handleSelectLanguage = (nextLang: AppLanguage) => {
    playClickSound();
    setLang(nextLang);
    setLangMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#0D131F]/95 backdrop-blur-md border-b border-amber-500/20 shadow-lg shadow-black/30">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-16 sm:h-[68px] flex items-center justify-between gap-1.5 sm:gap-4">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={handleLogoClick}
          className="flex items-center shrink-0 cursor-pointer group"
          aria-label={siteName}
        >
          <img
            src={siteLogoUrl?.trim() || DEFAULT_SITE_LOGO_URL}
            alt={siteName}
            referrerPolicy="no-referrer"
            className={`h-9 w-[90px] sm:h-12 sm:w-36 object-center group-hover:scale-105 transition-transform drop-shadow-[0_2px_8px_rgba(245,158,11,0.28)] ${
              siteLogoUrl?.trim() ? 'object-contain' : 'object-cover'
            }`}
          />
        </button>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  onNavigate(item.id);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] text-slate-950 font-black shadow-md shadow-amber-500/20'
                    : 'text-slate-300 hover:text-amber-200 hover:bg-white/6'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Auth / Wallet + Language Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {user ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onNavigate('deposit');
                }}
                className="px-2.5 sm:px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 font-black text-xs sm:text-[13px] flex items-center gap-1 cursor-pointer tabular-nums hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
              >
                <Wallet className="w-3.5 h-3.5 text-amber-400" />
                <span>৳{user.balance.toFixed(0)}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onOpenProfile();
                }}
                className="px-2 sm:px-3 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 font-bold text-xs flex items-center gap-1.5 cursor-pointer max-w-[85px] sm:max-w-[140px] transition-colors"
              >
                <User className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">{user.name}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onLogout();
                }}
                title={isEn ? 'Logout' : 'লগআউট'}
                aria-label="Logout"
                className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 cursor-pointer transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onOpenAuth('login');
                }}
                className="min-h-[42px] sm:min-h-[40px] px-3.5 sm:px-5 py-2 rounded-xl border border-amber-400/50 bg-[#182235] hover:bg-[#1F2C43] text-amber-100 font-black text-[12px] sm:text-xs tracking-wide transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
              >
                LOGIN
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onOpenAuth('register');
                }}
                className="min-h-[42px] sm:min-h-[40px] px-3.5 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-slate-950 font-black text-[12px] sm:text-xs tracking-wide shadow-md shadow-amber-500/25 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                REGISTER
              </button>
            </div>
          )}

          {/* Language Selector Button (Right of Register) */}
          <div ref={langMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setLangMenuOpen((prev) => !prev);
              }}
              aria-label={isEn ? 'Select Language' : 'ভাষা নির্বাচন করুন'}
              title={isEn ? 'Language: English' : 'ভাষা: বাংলা'}
              aria-expanded={langMenuOpen}
              className="min-h-[42px] sm:min-h-[40px] w-9 sm:w-10 rounded-xl border border-amber-400/40 bg-[#121826] hover:bg-[#1A2438] hover:border-amber-400/70 text-slate-100 flex items-center justify-center cursor-pointer transition-all shrink-0 shadow-sm"
            >
              <Globe className="w-4 h-4 text-amber-400 shrink-0" />
            </button>

            {langMenuOpen && (
              <div className="absolute right-0 mt-2 w-40 rounded-xl bg-[#121826] border border-amber-500/35 shadow-2xl shadow-black/70 py-1.5 z-50 overflow-hidden">
                <button
                  type="button"
                  onClick={() => handleSelectLanguage('bn')}
                  className={`w-full px-3.5 py-2.5 text-left text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                    lang === 'bn'
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'text-slate-200 hover:bg-white/6'
                  }`}
                >
                  <span>বাংলা (BN)</span>
                  {lang === 'bn' && <Check className="w-3.5 h-3.5 text-amber-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLanguage('en')}
                  className={`w-full px-3.5 py-2.5 text-left text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                    lang === 'en'
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'text-slate-200 hover:bg-white/6'
                  }`}
                >
                  <span>English (EN)</span>
                  {lang === 'en' && <Check className="w-3.5 h-3.5 text-amber-400" />}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
