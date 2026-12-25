export interface UserProfile {
  id: string;
  name: string;
  phone: string;
  country: string;
  balance: number;
  totalEarnings: number;
  totalBetsCount: number;
  winsCount: number;
  lossCount: number;
  vipLevel: number;
  avatarSeed: string;
  joinedAt: string;
  freeSpinAvailable?: boolean;
  referralCode?: string;
  customWinRate?: number | null;
  suspended?: boolean;
}

export type TransactionType =
  | 'DEPOSIT'
  | 'WITHDRAW'
  | 'GAME_ENTRY'
  | 'GAME_WIN'
  | 'GAME_LOSS'
  | 'BET_WON'
  | 'BET_CASHOUT'
  | 'QUIZ_WIN'
  | 'BONUS';

export type TransactionStatus = 'COMPLETED' | 'PENDING' | 'REJECTED';

export type PaymentMethod = 'বিকাশ' | 'রকেট' | 'নগদ' | 'উপায়' | 'ব্যাংক';

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  title: string;
  amount: number;
  method?: PaymentMethod;
  senderPhone?: string;
  receiverPhone?: string;
  trxId?: string;
  status: TransactionStatus;
  date: string;
  note?: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  username: string;
  phone?: string;
  message: string;
  status: 'OPEN' | 'RESOLVED';
  date: string;
}

export type AccountChannelType = 'Personal' | 'Agent' | 'Merchant';

export interface ReferralCodeItem {
  code: string;
  agentName: string;
  bonusAmount: number;
  active: boolean;
  createdAtLabel: string;
}

export type AffiliateRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AffiliateRequestItem {
  id: string;
  applicantName: string;
  phone: string;
  desiredCode: string;
  contactChannel?: string;
  promotionInfo: string;
  status: AffiliateRequestStatus;
  assignedCode?: string;
  bonusAmount?: number;
  date: string;
}

export interface TutorialGuide {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
}

export interface GameOverrideItem {
  id: string;
  title?: string;
  category?: Exclude<GameCategory, 'all'>;
  categoryLabel?: string;
  image?: string;
  badge?: string;
  multiplier?: number;
  minEntryFee?: number;
  description?: string;
  isHidden?: boolean;
  isLiveBetting?: boolean;
  order?: number;
  deleted?: boolean;
  isCustom?: boolean;
}

export interface AdminSecretSettings {
  notifyTelegramBotToken: string;
  notifyTelegramChatId: string;
  notifyNtfyTopic?: string;
  notifyNtfyServer?: string;
  notifyNtfyAccessToken?: string;
  adminUsername?: string;
  adminPasswordSalt?: string;
  adminPasswordHash?: string;
}

export interface SiteSettings {
  siteName: string;
  siteLogoUrl: string;
  bkashNumber: string;
  nagadNumber: string;
  rocketNumber: string;
  upayNumber: string;
  bkashEnabled: boolean;
  nagadEnabled: boolean;
  rocketEnabled: boolean;
  upayEnabled: boolean;
  bkashAccountType?: AccountChannelType;
  nagadAccountType?: AccountChannelType;
  rocketAccountType?: AccountChannelType;
  upayAccountType?: AccountChannelType;
  bankAccountInfo?: string;
  bankAccountType?: AccountChannelType;
  bankEnabled?: boolean;
  defaultPaymentMethod?: PaymentMethod;
  minDeposit: number;
  maxDeposit: number;
  minWithdraw: number;
  depositsEnabled: boolean;
  withdrawalsEnabled: boolean;
  whatsappNumber: string;
  telegramSupport: string;
  supportPhone: string;
  supportHours: string;
  mainSiteUrl?: string;
  showMoreGamesButton: boolean;
  newsEnabled: boolean;
  announcementText: string;
  notifyWhatsappEnabled: boolean;
  notifyWhatsappNumber: string;
  notifyTelegramEnabled: boolean;
  notifyTelegramTarget: string;
  notifyNtfyEnabled?: boolean;
  notifyNtfyTopic?: string;
  notifyNtfyServer?: string;
  notifyOnDeposit: boolean;
  notifyOnWithdraw: boolean;
  notifyOnRegister?: boolean;
  notifyOnSupport: boolean;
  heroBannerUrl?: string;
  regBannerUrl?: string;
  depositBannerUrl?: string;
  depositTitle?: string;
  depositNotice?: string;
  withdrawBannerUrl?: string;
  withdrawTitle?: string;
  withdrawNotice?: string;
  tutorials?: TutorialGuide[];
  gameOverrides?: GameOverrideItem[];
  globalWinRateEnabled?: boolean;
  globalWinRatePercent?: number;
}

export type GameCategory =
  | 'all'
  | 'crash'
  | 'casino'
  | 'slots'
  | 'sports'
  | 'board'
  | 'arcade'
  | 'quiz';

export interface MiniGame {
  id: string;
  title: string;
  category: Exclude<GameCategory, 'all'>;
  categoryLabel: string;
  image: string;
  badge?: string;
  isLiveBetting?: boolean;
  isHidden?: boolean;
  multiplier: number;
  minEntryFee: number;
  description: string;
  rules: string[];
  coverStyle?: {
    gradient: string;
    emblem: string;
    subtitle: string;
  };
}

export interface QuizQuestion {
  id: number;
  category: 'সাধারণ জ্ঞান' | 'বিজ্ঞান ও প্রযুক্তি' | 'বাংলাদেশ' | 'খেলাধুলা';
  question: string;
  questionEn?: string;
  options: string[];
  optionsEn?: string[];
  correctAnswerIndex: number;
  explanation: string;
  explanationEn?: string;
  reward: number;
  penalty: number;
}

export type ActiveTab =
  | 'home'
  | 'quiz'
  | 'more-games'
  | 'login'
  | 'deposit'
  | 'withdraw'
  | 'promotions'
  | 'support'
  | 'profile'
  | 'register'
  | 'admin'
  | 'moderator'
  | 'vip-club'
  | 'wallet'
  | 'ludo'
  | 'crash'
  | 'games'
  | 'game';

export type ModeratorActionType =
  | 'APPROVE_DEPOSIT'
  | 'REJECT_DEPOSIT'
  | 'APPROVE_WITHDRAW'
  | 'REJECT_WITHDRAW'
  | 'ADMIN_CREDIT'
  | 'ADMIN_DEBIT'
  | 'ADMIN_TOGGLE'
  | 'ADMIN_CREDS_UPDATE';

export interface ModeratorConfig {
  id: 'main';
  username: string;
  enabled: boolean;
  balance: number;
  totalApprovedDeposits: number;
  totalApprovedWithdrawals: number;
  totalRejected: number;
  lookupKey: string;
  sessionSecret: string;
  walletKey: string;
  lastLogId?: string;
}

export interface ModeratorWalletState {
  key: string;
  username: string;
  enabled: boolean;
  balance: number;
  totalApprovedDeposits: number;
  totalApprovedWithdrawals: number;
  totalRejected: number;
  lastLogId?: string;
}

export interface ModeratorSession {
  username: string;
  sessionSecret: string;
  walletKey: string;
  loggedInAt: number;
}

export interface ModeratorQueueItem {
  id: string;
  userId: string;
  username: string;
  type: 'DEPOSIT' | 'WITHDRAW';
  amount: number;
  method?: PaymentMethod;
  senderPhone?: string;
  receiverPhone?: string;
  trxId?: string;
  status: TransactionStatus;
  date: string;
}

export interface ModeratorLogEntry {
  id: string;
  action: ModeratorActionType;
  actor: 'MODERATOR' | 'ADMIN';
  modUsername: string;
  txId?: string;
  userId?: string;
  username?: string;
  amount: number;
  method?: string;
  phoneOrTrx?: string;
  modBalanceBefore: number;
  modBalanceAfter: number;
  note?: string;
  date: string;
  createdAtMs: number;
}
