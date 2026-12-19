import { MiniGame } from '../types';
import ludoKingImg from '../assets/images/ludo_king_art_1794635196424.jpg';
import carromPoolImg from '../assets/images/carrom_pool_art_1794635196659.jpg';
import eightBallPoolImg from '../assets/images/eight_ball_art_1794635196364.jpg';
import candyCrushImg from '../assets/images/candy_crush_art_1794635196710.jpg';
import subwaySurfersImg from '../assets/images/subway_surfers_art_1794635196403.jpg';
import templeRunImg from '../assets/images/temple_run_art_1794635197549.jpg';
import penaltyShootoutImg from '../assets/images/virtual_sports_card_1795589235815.jpg';
import fruitNinjaImg from '../assets/images/fruit_ninja_art_1794635199050.jpg';
import bubbleShooterImg from '../assets/images/bubble_shooter_art_1794635198179.jpg';
import chessMasterImg from '../assets/images/chess_master_art_1794635197925.jpg';
import gkScienceQuizImg from '../assets/images/gk_science_quiz_card_1795107967143.jpg';
import bdWorldQuizImg from '../assets/images/bd_world_quiz_card_1795107980968.jpg';
import wordConnectQuizImg from '../assets/images/word_connect_card_1795107967723.jpg';
import megaGkQuizImg from '../assets/images/mega_gk_quiz_card_1795107967202.jpg';
import aviatorCrashImg from '../assets/images/aviator_crash_card_1795588205365.jpg';
import chickenRoadImg from '../assets/images/chicken_road_card_1795588762843.jpg';
import minesDiamondImg from '../assets/images/mines_diamond_card_1795588204789.jpg';
import crazyTimeImg from '../assets/images/crazy_time_card_1795588764081.jpg';
import superAceImg from '../assets/images/super_ace_card_1795589231926.jpg';

export const MINI_GAMES: MiniGame[] = [
  // ==========================================
  // 10 TOP POPULAR PUBLIC CASUAL & SKILL GAMES
  // ==========================================
  {
    id: 'ludo_king',
    title: 'লুডু কিং (Ludo King)',
    category: 'board',
    categoryLabel: 'বোর্ড গেম',
    image: ludoKingImg,
    badge: 'জনপ্রিয়',
    multiplier: 2,
    minEntryFee: 20,
    description: 'অরিজিনাল ১৫×১৫ লুডু বোর্ডে ৬ তুলে ঘর থেকে গুটি বের করে সবার আগে ৪টি গুটি হোমে নিন!',
    rules: [
      'ডাইসে ৬ উঠলে ঘর থেকে গুটি বের হবে ও বোনাস রোল পাবেন।',
      'সবার আগে নিজের ৪টি গুটিই হোমে পৌঁছালে ২x পুরস্কার জিতবেন!',
    ],
  },
  {
    id: 'carrom_pool',
    title: 'ক্যারাম পুল (Carrom Pool)',
    category: 'board',
    categoryLabel: 'বোর্ড গেম',
    image: carromPoolImg,
    badge: '২৯ পয়েন্ট ম্যাচ',
    multiplier: 2,
    minEntryFee: 20,
    description: 'সাদা, কালো ও লাল রেড কুইন নিয়ে আসল ২৯ পয়েন্টের ক্যারাম ম্যাচ — নিখুঁত পকেট শট মারুন!',
    rules: [
      'স্ট্রাইকার সরিয়ে বোর্ডে টেনে ধরে শট মারুন।',
      'সবার আগে ২৯ পয়েন্ট অর্জন করলেই দ্বিগুণ পুরস্কার!',
    ],
  },
  {
    id: 'eight_ball_pool',
    title: '৮ বল পুল (8 Ball Pool)',
    category: 'sports',
    categoryLabel: 'বিলিয়ার্ড',
    image: eightBallPoolImg,
    badge: 'প্রো পুল',
    multiplier: 2,
    minEntryFee: 20,
    description: 'লেজার গাইডলাইন ও কিউ স্টিক পাওয়ার বার টেনে নিখুঁত পকেট শটে ৮-বল ম্যাচ জিতুন!',
    rules: [
      'টেবিলে আঙুল বা মাউস ঘুরিয়ে বল ও পকেটের নিশানা ঠিক করুন।',
      'পাওয়ার মিটার টেনে ছেড়ে শট মারুন এবং ৮-বল পকেট করুন!',
    ],
  },
  {
    id: 'candy_crush_saga',
    title: 'ক্যান্ডি ক্রাশ সাগা (Candy Crush)',
    category: 'arcade',
    categoryLabel: 'ম্যাচ-৩ পাজল',
    image: candyCrushImg,
    badge: 'পাজল হিট',
    multiplier: 2,
    minEntryFee: 20,
    description: 'রঙিন ক্যান্ডি মিলিয়ে সোনালি জেলি ও বরফ ব্লকার ভেঙে ২টি লেভেলই সম্পূর্ণ করুন!',
    rules: [
      'একই রঙের ৩ বা তার বেশি ক্যান্ডি পাশাপাশি বা উপর-নিচে মেলান।',
      '২টি লেভেল সম্পূর্ণ করলেই ২x পুরস্কার!',
    ],
  },
  {
    id: 'subway_surfers',
    title: 'সাবওয়ে সার্ফার্স (Subway Surfers)',
    category: 'arcade',
    categoryLabel: '৩ডি রানার',
    image: subwaySurfersImg,
    badge: '৩ডি রানার',
    multiplier: 2,
    minEntryFee: 20,
    description: 'রেললাইনের ট্রেন ও ব্যারিকেড পেরিয়ে ৩টি রোমাঞ্চকর স্টেজ অতিক্রম করুন ও কয়েন সংগ্রহ করুন!',
    rules: [
      'বাম/ডান সোয়াইপ বা অ্যারো কী দিয়ে লেন বদলান, উপরে লাফ ও নিচে স্লাইড করুন।',
      '৩টি স্টেজ অতিক্রম করলেই জয়!',
    ],
  },
  {
    id: 'temple_run',
    title: 'টেম্পল রান (Temple Run)',
    category: 'arcade',
    categoryLabel: 'রানার গেম',
    image: templeRunImg,
    multiplier: 2,
    minEntryFee: 20,
    description: 'প্রাচীন মন্দিরের পথে আগুনের তোরণ ও গাছের শিকড় সোয়াইপ করে এড়িয়ে স্বর্ণমুদ্রা সংগ্রহ করুন!',
    rules: [
      'সোয়াইপ করে লেন বদলান, শিকড়ের উপর লাফ দিন এবং তোরণের নিচে স্লাইড করুন।',
      'নির্ধারিত দূরত্ব অতিক্রম করলেই জয়!',
    ],
  },
  {
    id: 'penalty_shootout',
    title: 'পেনাল্টি শুটআউট (Penalty Kick)',
    category: 'sports',
    categoryLabel: 'ফুটবল',
    image: penaltyShootoutImg,
    badge: 'ফুটবল',
    multiplier: 2,
    minEntryFee: 15,
    description: 'ফুটবলে কার্ভ সোয়াইপ করে গোলকিপারকে ফাঁকি দিয়ে টপ-কর্নারে দুর্দান্ত গোল করুন!',
    rules: [
      'বল থেকে গোলপোস্টের কোণায় সোয়াইপ করে কিক মারুন বা কুইক বাটন ব্যবহার করুন।',
      '৫ শটের শুটআউটে টার্গেট গোল করলেই জয়!',
    ],
  },
  {
    id: 'fruit_ninja',
    title: 'ফ্রুট নিনজা (Fruit Ninja)',
    category: 'arcade',
    categoryLabel: 'আর্কেড স্কিল',
    image: fruitNinjaImg,
    multiplier: 2,
    minEntryFee: 15,
    description: 'আঙুল বা মাউস টেনে ধারালো ব্লেডে উড়ন্ত ফল কাটুন! এক সোয়াইপে ৩+ ফল কাটলে কম্বো!',
    rules: [
      'উড়ে আসা ফলের উপর দিয়ে সোয়াইপ করে স্লাইস করুন।',
      'বোমা এড়িয়ে টার্গেট স্কোর করলেই দ্বিগুণ পুরস্কার!',
    ],
  },
  {
    id: 'bubble_shooter',
    title: 'বাবল শুটার (Bubble Shooter)',
    category: 'arcade',
    categoryLabel: 'পাজল শুটার',
    image: bubbleShooterImg,
    multiplier: 2,
    minEntryFee: 15,
    description: 'লেজার নিশানায় একই রঙের ৩+ বাবল মিলিয়ে পপ করুন এবং টার্গেট স্কোর অর্জন করুন!',
    rules: [
      'টার্গেট রঙের দিকে নিশানা করে বাবল ছুঁড়ুন; ক্যাননে ট্যাপ করে রঙ বদলানো যায়।',
      'টার্গেট পয়েন্ট পূর্ণ করলেই জয়!',
    ],
  },
  {
    id: 'chess',
    title: 'দাবা মাস্টার (Chess Master)',
    category: 'board',
    categoryLabel: 'কৌশলগত বোর্ড',
    image: chessMasterImg,
    badge: 'ব্রেইন গেম',
    multiplier: 2.5,
    minEntryFee: 25,
    description: 'সম্পূর্ণ ৮×৮ আন্তর্জাতিক দাবা বোর্ডে প্রতিপক্ষকে কিস্তিমাত (Checkmate) করে জিতুন!',
    rules: [
      'সাদা গুটিতে ট্যাপ করে সবুজ ডট দেখে বৈধ চালে এগিয়ে যান।',
      'প্রতিপক্ষের রাজাকে কিস্তিমাত দিলেই ২.৫x পুরস্কার!',
    ],
  },

  // ==========================================
  // 4 QUIZ CATEGORIES (/quiz)
  // ==========================================
  {
    id: 'gk_world_quiz',
    title: 'বিশ্ব সাধারণ জ্ঞান কুইজ',
    category: 'quiz',
    categoryLabel: 'সাধারণ জ্ঞান',
    image: wordConnectQuizImg,
    badge: 'ফ্রি কুইজ',
    multiplier: 2,
    minEntryFee: 10,
    description: 'বিশ্ব ভূগোল, বিজ্ঞান, ইতিহাস ও সাম্প্রতিক সাধারণ জ্ঞানের সঠিক উত্তর দিয়ে পুরস্কার জিতুন!',
    rules: [
      'নির্দিষ্ট সময়ের মধ্যে ৪টি অপশন থেকে সঠিক উত্তর বেছে নিন।',
      'প্রতিটি সঠিক উত্তরে +৳১০ ওয়ালেটে যোগ হবে!',
    ],
  },
  {
    id: 'science_tech_quiz',
    title: 'বিজ্ঞান ও প্রযুক্তি কুইজ',
    category: 'quiz',
    categoryLabel: 'বিজ্ঞান কুইজ',
    image: gkScienceQuizImg,
    badge: 'জনপ্রিয়',
    multiplier: 2,
    minEntryFee: 10,
    description: 'মহাকাশ, পদার্থবিজ্ঞান, মানবদেহ ও তথ্যপ্রযুক্তি বিষয়ক কুইজ খেলে আয় করুন!',
    rules: [
      'বিজ্ঞান ও প্রযুক্তি বিষয়ক প্রশ্নে সঠিক উত্তর দিন।',
      'প্রতি সঠিক উত্তরে পাবেন তাৎক্ষণিক বোনাস!',
    ],
  },
  {
    id: 'bd_general_quiz',
    title: 'বাংলাদেশ ও ঐতিহ্য কুইজ',
    category: 'quiz',
    categoryLabel: 'বাংলাদেশ কুইজ',
    image: bdWorldQuizImg,
    multiplier: 2,
    minEntryFee: 10,
    description: 'বাংলাদেশের ইতিহাস, মুক্তিযুদ্ধ, নদী ও ঐতিহ্য নিয়ে মজাদার সাধারণ জ্ঞান কুইজ!',
    rules: [
      'দ্রুত সঠিক উত্তর বাছাই করে ওয়ালেটে ব্যালেন্স বাড়ান।',
      'প্রতিটি সঠিক উত্তরে ব্যাখ্যা শেখার সুযোগ রয়েছে!',
    ],
  },
  {
    id: 'mega_gk_quiz',
    title: 'মেগা সাধারণ জ্ঞান কুইজ শো',
    category: 'quiz',
    categoryLabel: 'মেগা কুইজ',
    image: megaGkQuizImg,
    badge: 'মেগা বোনাস',
    multiplier: 3,
    minEntryFee: 10,
    description: 'চ্যালেঞ্জিং ট্রিভিয়া রাউন্ডে টানা সঠিক উত্তর দিয়ে মেগা বোনাস জিতুন!',
    rules: [
      'সব ক্যাটাগরির মিশ্র প্রশ্নে আপনার মেধা যাচাই করুন।',
      'সঠিক উত্তরে স্ট্রিক বাড়িয়ে আয় করুন!',
    ],
  },

  // ==========================================
  // 5 HIDDEN POPULAR SPECIAL GAMES (VIP ONLY)
  // ==========================================
  {
    id: 'aviator_crash',
    title: 'এভিয়েটর (Aviator)',
    category: 'crash',
    categoryLabel: 'ক্র্যাশ গেম',
    image: aviatorCrashImg,
    badge: 'VIP হট',
    isLiveBetting: true,
    isHidden: true,
    multiplier: 100,
    minEntryFee: 10,
    description: 'লাল বিমান আকাশে উড়ে যাওয়ার আগেই ক্যাশআউট করে জিতে নিন ১০০x পর্যন্ত নগদ পুরস্কার!',
    rules: [
      'রাউন্ড শুরু হওয়ার আগে আপনার বেট অ্যামাউন্ট সেট করুন।',
      'বিমান ক্র্যাশ করার আগেই ক্যাশআউট বাটনে চাপ দিলে চলমান মাল্টিপ্লায়ার অনুযায়ী টাকা পাবেন!',
    ],
  },
  {
    id: 'chicken_road',
    title: 'চিকেন রোড (Chicken Road)',
    category: 'crash',
    categoryLabel: 'রোড ক্র্যাশ',
    image: chickenRoadImg,
    badge: 'VIP জনপ্রিয়',
    isLiveBetting: true,
    isHidden: true,
    multiplier: 25,
    minEntryFee: 10,
    description: 'আগুনের ফাঁদ এড়িয়ে প্রতিটি ধাপে এগিয়ে যান এবং বড় মাল্টিপ্লায়ারে ক্যাশআউট করুন!',
    rules: [
      'প্রতিবার নিরাপদ ধাপে পা রাখলে আপনার মাল্টিপ্লায়ার বাড়তে থাকবে।',
      'যেকোনো ধাপ শেষে ক্যাশআউট করতে পারবেন অথবা ঝুঁকি নিয়ে পরের ধাপে যেতে পারবেন।',
    ],
  },
  {
    id: 'mines_bet',
    title: 'মাইনস ডায়মন্ড (Mines)',
    category: 'crash',
    categoryLabel: 'মাইনস গেম',
    image: minesDiamondImg,
    badge: 'ইনস্ট্যান্ট উইন',
    isLiveBetting: true,
    isHidden: true,
    multiplier: 24,
    minEntryFee: 10,
    description: '৫×৫ গ্রিডে বোমা এড়িয়ে হীরা (Diamond) খুঁজে বের করুন — প্রতিটি হীরায় বাড়বে মাল্টিপ্লায়ার!',
    rules: [
      'মাইনের সংখ্যা (১ থেকে ১০টি) বেছে নিয়ে বেট শুরু করুন।',
      'প্রতিটি ডায়মন্ড খুললেই পেআউট বাড়বে; যেকোনো সময় ক্যাশআউট করতে পারবেন।',
    ],
  },
  {
    id: 'crazy_time',
    title: 'ক্রেজি টাইম (Crazy Time)',
    category: 'casino',
    categoryLabel: 'লাইভ গেম শো',
    image: crazyTimeImg,
    badge: 'VIP শো',
    isLiveBetting: true,
    isHidden: true,
    multiplier: 50,
    minEntryFee: 10,
    description: 'লাইভ মাল্টিপ্লায়ার হুইল ঘুরিয়ে ১, ২, ৫, ১০ ও বোনাস সেগমেন্টে ৫০x পর্যন্ত জিতুন!',
    rules: [
      'আপনার পছন্দের নম্বর বা বোনাস সেগমেন্টে চিপ বসান।',
      'স্পিন থামার পর টপ-স্লট মাল্টিপ্লায়ার সহ সাথে সাথে পেআউট পাবেন।',
    ],
  },
  {
    id: 'super_ace',
    title: 'সুপার এইস (Super Ace)',
    category: 'slots',
    categoryLabel: 'কার্ড স্লটস',
    image: superAceImg,
    badge: 'কম্বো x৫',
    isLiveBetting: true,
    isHidden: true,
    multiplier: 50,
    minEntryFee: 10,
    description: 'গোল্ডেন কার্ড ও ক্যাসকেডিং কম্বো মাল্টিপ্লায়ারের সাথে দারুণ স্লট অভিজ্ঞতা!',
    rules: [
      'স্পিন করে একই কার্ড মেলান — প্রতি কম্বোতে মাল্টিপ্লায়ার x1 থেকে x5 পর্যন্ত বাড়ে।',
      'গোল্ডেন কার্ড ম্যাচ হলে জোকর ওয়াইল্ডে রূপান্তরিত হয়।',
    ],
  },
];
