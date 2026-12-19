import React from 'react';
import { Home, BookOpen, CircleDollarSign, ArrowDownToLine, User, Headphones } from 'lucide-react';
import { ActiveTab } from '../types';
import { playClickSound } from '../utils/audio';
import { useLanguage } from '../i18n/LanguageContext';

interface BottomNavProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
  onOpenSupport: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  setActiveTab,
  onOpenDeposit,
  onOpenWithdraw,
  onOpenSupport,
}) => {
  const { isEn } = useLanguage();

  const items = [
    {
      id: 'quiz' as ActiveTab,
      label: isEn ? 'Quiz' : 'কুইজ',
      icon: BookOpen,
      action: () => setActiveTab('quiz'),
    },
    {
      id: 'deposit' as ActiveTab,
      label: isEn ? 'Deposit' : 'ডিপোজিট',
      icon: CircleDollarSign,
      action: onOpenDeposit,
    },
    {
      id: 'home' as ActiveTab,
      label: isEn ? 'Home' : 'হোম',
      icon: Home,
      isCenterHome: true,
      action: () => setActiveTab('home'),
    },
    {
      id: 'withdraw' as ActiveTab,
      label: isEn ? 'Withdraw' : 'উত্তোলন',
      icon: ArrowDownToLine,
      action: onOpenWithdraw,
    },
    {
      id: 'profile' as ActiveTab,
      label: isEn ? 'Profile' : 'প্রোফাইল',
      icon: User,
      action: () => setActiveTab('profile'),
    },
    {
      id: 'support' as ActiveTab,
      label: isEn ? 'Support' : 'সাপোর্ট',
      icon: Headphones,
      action: onOpenSupport,
    },
  ];

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D131F]/95 backdrop-blur-md border-t border-amber-500/20 px-1.5 py-1.5 shadow-2xl shadow-black/60">
      <div className="grid grid-cols-6 gap-0.5 items-center">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                playClickSound();
                item.action();
              }}
              className={`flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                item.isCenterHome
                  ? active
                    ? 'bg-gradient-to-b from-[#FCD34D] to-[#D97706] text-slate-950 font-black shadow-md shadow-amber-500/25'
                    : 'bg-amber-500/15 border border-amber-400/30 text-amber-300 hover:bg-amber-500/25'
                  : active
                    ? 'text-amber-300 bg-amber-500/15 border border-amber-400/25'
                    : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
