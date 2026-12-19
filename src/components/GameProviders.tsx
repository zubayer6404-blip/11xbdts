import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';

export interface ProviderItem {
  id: string;
  name: string;
  accentHex: string;
  renderLogo: (className?: string) => React.ReactNode;
}

export const PROVIDERS: ProviderItem[] = [
  {
    id: 'gametion',
    name: 'GAMETION',
    accentHex: '#F59E0B',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#F59E0B" />
        <path d="M7 9h14l-2 9H9L7 9z" fill="#FEF3C7" />
        <rect x="8" y="20" width="12" height="2.2" rx="1.1" fill="#78350F" />
      </svg>
    ),
  },
  {
    id: 'miniclip',
    name: 'MINICLIP',
    accentHex: '#38BDF8',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#0F172A" />
        <circle cx="14" cy="14" r="8" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.6" />
        <circle cx="14" cy="14" r="3.6" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'king',
    name: 'KING',
    accentHex: '#EA580C',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#EA580C" />
        <path d="M6 19l2.5-9 5.5 4 5.5-4L22 19H6z" fill="#FDE047" />
      </svg>
    ),
  },
  {
    id: 'sybo',
    name: 'SYBO',
    accentHex: '#059669',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#059669" />
        <path d="M9 20l3-12h5.5l-2 6h4L12 22l1.5-4H9z" fill="#ECFDF5" />
      </svg>
    ),
  },
  {
    id: 'imangi',
    name: 'IMANGI',
    accentHex: '#FBBF24',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#78350F" />
        <polygon points="14,5 22,21 6,21" fill="#FBBF24" />
        <polygon points="14,11 18,19 10,19" fill="#451A03" />
      </svg>
    ),
  },
  {
    id: 'halfbrick',
    name: 'HALFBRICK',
    accentHex: '#DC2626',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#DC2626" />
        <path d="M6 19L21 8l-2.5 11.5L6 19z" fill="#FEE2E2" />
        <path d="M7 17.5L22 7.5" stroke="#FACC15" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'unity',
    name: 'UNITY',
    accentHex: '#36AB33',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#1E293B" />
        <path
          d="M14 5.5l7 4v8.2l-7 4-7-4V9.5l7-4z"
          fill="none"
          stroke="#F8FAFC"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M14 5.5v8.2l7-4M14 13.7l-7-4" stroke="#36AB33" strokeWidth="1.6" />
      </svg>
    ),
  },
  {
    id: 'spribe',
    name: 'SPRIBE',
    accentHex: '#E11D48',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#E11D48" />
        <path d="M6 17.5l8-8 8 4.5-6.5 2 3 5-5-3-7.5-.5z" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'evolution',
    name: 'EVOLUTION',
    accentHex: '#3B82F6',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#1D4ED8" />
        <circle cx="14" cy="14" r="7.5" fill="none" stroke="#93C5FD" strokeWidth="1.8" />
        <path d="M11 10h6v2h-4v1.5h3.5v1.8H13v1.7h4v2h-6v-9z" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'jili',
    name: 'JILI',
    accentHex: '#F59E0B',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#D97706" />
        <circle cx="14" cy="14" r="8" fill="#FEF3C7" />
        <text x="14" y="17" textAnchor="middle" fontSize="8" fontWeight="900" fill="#B45309">
          JL
        </text>
      </svg>
    ),
  },
  {
    id: 'pragmatic',
    name: 'PRAGMATIC PLAY',
    accentHex: '#F97316',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#18181B" />
        <path d="M9 19l4-10h3.5c2.2 0 3.5 1.3 3.5 3.3 0 2.2-1.5 3.5-3.8 3.5H13l-1.2 3.2H9z" fill="#F97316" />
        <circle cx="19.5" cy="8.5" r="2.2" fill="#FACC15" />
      </svg>
    ),
  },
  {
    id: 'pgsoft',
    name: 'PG SOFT',
    accentHex: '#0284C7',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#0284C7" />
        <rect x="7" y="7" width="14" height="14" rx="3.5" fill="none" stroke="#E0F2FE" strokeWidth="1.8" />
        <text x="14" y="17" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#FFFFFF">
          PG
        </text>
      </svg>
    ),
  },
  {
    id: 'jdb',
    name: 'JDB GAMING',
    accentHex: '#7C3AED',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#7C3AED" />
        <text x="14" y="17" textAnchor="middle" fontSize="7.5" fontWeight="900" fill="#FDE047">
          JDB
        </text>
      </svg>
    ),
  },
  {
    id: 'inout',
    name: 'INOUT',
    accentHex: '#16A34A',
    renderLogo: (className = 'w-5 h-5 shrink-0') => (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#16A34A" />
        <path d="M8 10h4v8H8zM16 10h4l-2 4 2 4h-4l2-4-2-4z" fill="#FFFFFF" />
      </svg>
    ),
  },
];

const QUIZ_STUDIO_PROVIDER: ProviderItem = {
  id: 'quizstudio',
  name: '11XBDTS QUIZ STUDIO',
  accentHex: '#F59E0B',
  renderLogo: (className = 'w-5 h-5 shrink-0') => (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <rect x="1" y="1" width="26" height="26" rx="6" fill="#0F172A" stroke="#F59E0B" strokeWidth="1.5" />
      <circle cx="14" cy="12" r="5" fill="none" stroke="#FCD34D" strokeWidth="2" />
      <path d="M14 14.5v2.5M14 19.5v1" stroke="#FCD34D" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  ),
};

const GAME_PROVIDER_MAP: Record<string, string> = {
  ludo_king: 'gametion',
  ludo_star: 'gametion',
  ludo_quick: 'gametion',
  carrom_pool: 'miniclip',
  eight_ball_pool: 'miniclip',
  candy_crush_saga: 'king',
  candy_crush_soda: 'king',
  subway_surfers: 'sybo',
  temple_run: 'imangi',
  fruit_ninja: 'halfbrick',
  penalty_shootout: 'unity',
  bubble_shooter: 'unity',
  chess: 'unity',
  pro_archery: 'unity',
  desert_horse_race: 'unity',
  flappy_bird: 'unity',
  tic_tac_toe: 'unity',
  sudoku: 'unity',
  mobile_legends: 'unity',
  mini_militia: 'unity',
  free_fire_arena: 'unity',
  pubg_mobile_arena: 'unity',
  gk_word_puzzle: 'unity',
  aviator_crash: 'spribe',
  aviatrix_crash: 'spribe',
  mines_bet: 'spribe',
  plinko_bet: 'spribe',
  chicken_road: 'inout',
  cricket_road: 'inout',
  crazy_time: 'evolution',
  funky_time: 'evolution',
  dragon_tiger: 'evolution',
  andar_bahar: 'evolution',
  european_roulette: 'evolution',
  blackjack_live: 'evolution',
  super_ace: 'jili',
  crazy_777: 'jili',
  money_coming: 'jili',
  super_bingo: 'jili',
  color_game: 'pragmatic',
  card_matka: 'pragmatic',
  seven_up_down: 'pragmatic',
  lucky_dice: 'pragmatic',
  live_sports: 'pragmatic',
  virtual_sports: 'pragmatic',
  teen_patti: 'jdb',
  rummy_casino: 'jdb',
  call_break: 'jdb',
  card_29: 'jdb',
};

export function getProviderForGame(gameId: string, category?: string): ProviderItem {
  if (category === 'quiz') {
    return QUIZ_STUDIO_PROVIDER;
  }
  const providerId = GAME_PROVIDER_MAP[gameId] || 'unity';
  return PROVIDERS.find((p) => p.id === providerId) || PROVIDERS[6];
}

export const GameProviders: React.FC = () => {
  const { isEn } = useLanguage();

  return (
    <section className="pt-4 border-t border-white/10 space-y-4">
      <div className="space-y-2.5">
        <h2 className="text-center text-xs sm:text-sm font-black tracking-wide text-amber-300/90">
          {isEn ? 'Official Gaming Partners' : 'অফিসিয়াল গেমিং পার্টনার'}
        </h2>

        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
          {PROVIDERS.map((p) => (
            <div
              key={p.id}
              className="bg-[#121826] border border-white/10 hover:border-amber-400/50 rounded-lg px-2.5 py-1.5 flex items-center gap-2 shadow-xs transition-all hover:bg-[#172033]"
            >
              {p.renderLogo('w-5 h-5 shrink-0')}
              <span className="text-[11px] font-black tracking-wide text-slate-200 whitespace-nowrap">
                {p.name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
