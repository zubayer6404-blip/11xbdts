import React, { createContext, useContext, useState, useEffect } from 'react';
import { MiniGame } from '../types';

export type AppLanguage = 'bn' | 'en';

const LANG_STORAGE_KEY = '11xbdts_lang_v2';
const LEGACY_LANG_STORAGE_KEY = '11xbdts_lang';

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  isEn: boolean;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  isEn: true,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  const setLang = (next: AppLanguage) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
      localStorage.removeItem(LEGACY_LANG_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'bn';
  }, [lang]);

  const toggleLang = () => setLang(lang === 'bn' ? 'en' : 'bn');

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, isEn: lang === 'en' }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);

const GAME_EN_MAP: Record<
  string,
  { title: string; categoryLabel: string; badge?: string; description: string }
> = {
  ludo_king: {
    title: 'Ludo King',
    categoryLabel: 'Board Game',
    badge: 'Popular',
    description:
      'Roll a 6 on the classic 15x15 Ludo board and race all 4 tokens home first to win double!',
  },
  carrom_pool: {
    title: 'Carrom Pool',
    categoryLabel: 'Board Game',
    badge: '29-Point Match',
    description:
      'Sink black, white, and the red queen in an authentic 29-point Carrom match with precision shots!',
  },
  eight_ball_pool: {
    title: '8 Ball Pool',
    categoryLabel: 'Billiards',
    badge: 'Pro Pool',
    description:
      'Aim with laser guidelines, pull the cue power bar, and pocket the 8-ball to win the match!',
  },
  candy_crush_saga: {
    title: 'Candy Crush Saga',
    categoryLabel: 'Match-3 Puzzle',
    badge: 'Puzzle Hit',
    description:
      'Match colorful candies, clear golden jellies and ice blockers across 2 full levels!',
  },
  subway_surfers: {
    title: 'Subway Surfers',
    categoryLabel: '3D Runner',
    badge: '3D Runner',
    description:
      'Dodge oncoming trains and barriers across 3 thrilling stages while collecting gold coins!',
  },
  temple_run: {
    title: 'Temple Run',
    categoryLabel: 'Runner Game',
    description:
      'Swipe across ancient temple trails to dodge fire traps and roots while grabbing gold coins!',
  },
  penalty_shootout: {
    title: 'Penalty Shootout',
    categoryLabel: 'Football',
    badge: 'Football',
    description:
      'Curve your free-kick past the goalkeeper into the top corner and win the 5-shot shootout!',
  },
  fruit_ninja: {
    title: 'Fruit Ninja',
    categoryLabel: 'Arcade Skill',
    description:
      'Swipe to slice flying fruits with razor precision! Slice 3+ in one stroke for combo bonuses.',
  },
  bubble_shooter: {
    title: 'Bubble Shooter',
    categoryLabel: 'Puzzle Shooter',
    description:
      'Aim with laser precision to match 3+ colorful bubbles, pop clusters, and hit the target score!',
  },
  chess: {
    title: 'Chess Master',
    categoryLabel: 'Strategy Board',
    badge: 'Brain Game',
    description:
      'Outsmart your opponent on a full 8x8 international chessboard and deliver checkmate!',
  },
  gk_world_quiz: {
    title: 'World General Knowledge Quiz',
    categoryLabel: 'General Knowledge',
    badge: 'Free Quiz',
    description:
      'Answer world geography, science, and history questions correctly to win instant rewards!',
  },
  science_tech_quiz: {
    title: 'Science & Tech Quiz',
    categoryLabel: 'Science Quiz',
    badge: 'Popular',
    description:
      'Test your knowledge in space, physics, human biology, and technology to earn rewards!',
  },
  bd_general_quiz: {
    title: 'Bangladesh & Heritage Quiz',
    categoryLabel: 'Bangladesh Quiz',
    description:
      'Fun general knowledge rounds covering Bangladesh history, rivers, culture, and heritage!',
  },
  mega_gk_quiz: {
    title: 'Mega General Knowledge Show',
    categoryLabel: 'Mega Quiz',
    badge: 'Mega Bonus',
    description:
      'Chain correct answers in challenging mixed trivia rounds to unlock mega bonus streaks!',
  },
  aviator_crash: {
    title: 'Aviator',
    categoryLabel: 'Crash Game',
    badge: 'VIP Hot',
    description:
      'Cash out before the red plane flies away to win up to 100x instant cash multipliers!',
  },
  chicken_road: {
    title: 'Chicken Road',
    categoryLabel: 'Road Crash',
    badge: 'VIP Popular',
    description:
      'Step safely past fire traps and cash out at high multipliers before getting caught!',
  },
  mines_bet: {
    title: 'Mines Diamond',
    categoryLabel: 'Mines Game',
    badge: 'Instant Win',
    description:
      'Uncover sparkling diamonds on a 5x5 grid while avoiding mines to multiply your payout!',
  },
  crazy_time: {
    title: 'Crazy Time',
    categoryLabel: 'Live Game Show',
    badge: 'VIP Show',
    description:
      'Spin the live multiplier wheel on 1, 2, 5, 10 and bonus segments for up to 50x wins!',
  },
  super_ace: {
    title: 'Super Ace',
    categoryLabel: 'Card Slots',
    badge: 'Combo x5',
    description:
      'Classic golden card reels with cascading combo multipliers up to x5 and wild jokers!',
  },
};

export function getLocalizedGame(game: MiniGame, lang: AppLanguage): MiniGame {
  if (lang !== 'en') return game;
  const en = GAME_EN_MAP[game.id];
  if (!en) return game;
  return {
    ...game,
    title: en.title,
    categoryLabel: en.categoryLabel,
    badge: en.badge ?? game.badge,
    description: en.description,
  };
}
