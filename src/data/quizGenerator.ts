import { QuizQuestion } from '../types';

export type QuizCategory = 'সব' | 'সাধারণ জ্ঞান' | 'বাংলাদেশ' | 'বিজ্ঞান ও প্রযুক্তি' | 'খেলাধুলা';

const SPECIFIC_CATEGORIES: Array<Exclude<QuizCategory, 'সব'>> = [
  'সাধারণ জ্ঞান',
  'বাংলাদেশ',
  'বিজ্ঞান ও প্রযুক্তি',
  'খেলাধুলা',
];

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

function toBn(num: number | string): string {
  return String(num).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

function cryptoRandInt(min: number, maxInclusive: number): number {
  const span = maxInclusive - min + 1;
  if (span <= 1) return min;
  try {
    const g = typeof globalThis !== 'undefined' ? (globalThis as { crypto?: Crypto }).crypto : undefined;
    if (g && typeof g.getRandomValues === 'function') {
      const limit = Math.floor(0x100000000 / span) * span;
      const buf = new Uint32Array(1);
      let val = 0;
      do {
        g.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return min + (val % span);
    }
  } catch {
    // fallback below
  }
  return min + Math.floor(Math.random() * span);
}

function pickOne<T>(items: readonly T[]): T {
  return items[cryptoRandInt(0, items.length - 1)];
}

function shuffle<T>(items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = cryptoRandInt(0, i);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function normalizeKey(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function buildNumericOptions(
  correct: number,
  offsets: number[],
  formatBn: (n: number) => string,
  formatEn: (n: number) => string,
  allowNegative = false
): { options: string[]; optionsEn: string[]; correctAnswerIndex: number } {
  const wrongSet = new Set<number>();
  const shuffledOffsets = shuffle(offsets);
  for (const off of shuffledOffsets) {
    if (wrongSet.size >= 3) break;
    const candidate = correct + off;
    if (candidate === correct) continue;
    if (!allowNegative && candidate < 0) continue;
    wrongSet.add(candidate);
  }
  let step = 1;
  while (wrongSet.size < 3) {
    const c1 = correct + step;
    if (c1 !== correct && (allowNegative || c1 >= 0)) wrongSet.add(c1);
    if (wrongSet.size < 3) {
      const c2 = correct - step;
      if (c2 !== correct && (allowNegative || c2 >= 0)) wrongSet.add(c2);
    }
    step++;
  }
  const values = shuffle([correct, ...Array.from(wrongSet).slice(0, 3)]);
  return {
    options: values.map(formatBn),
    optionsEn: values.map(formatEn),
    correctAnswerIndex: values.indexOf(correct),
  };
}

function buildPairOptions(
  correct: { bn: string; en: string },
  distractors: Array<{ bn: string; en: string }>
): { options: string[]; optionsEn: string[]; correctAnswerIndex: number } | null {
  const uniqueWrong: Array<{ bn: string; en: string }> = [];
  const seenBn = new Set<string>([normalizeKey(correct.bn)]);
  const seenEn = new Set<string>([normalizeKey(correct.en)]);
  for (const d of shuffle(distractors)) {
    const bnK = normalizeKey(d.bn);
    const enK = normalizeKey(d.en);
    if (seenBn.has(bnK) || seenEn.has(enK)) continue;
    seenBn.add(bnK);
    seenEn.add(enK);
    uniqueWrong.push(d);
    if (uniqueWrong.length === 3) break;
  }
  if (uniqueWrong.length < 3) return null;
  const all = shuffle([correct, ...uniqueWrong]);
  return {
    options: all.map((x) => x.bn),
    optionsEn: all.map((x) => x.en),
    correctAnswerIndex: all.findIndex((x) => x.bn === correct.bn),
  };
}

function makeQuestion(
  category: Exclude<QuizCategory, 'সব'>,
  question: string,
  questionEn: string,
  options: string[],
  optionsEn: string[],
  correctAnswerIndex: number,
  explanation: string,
  explanationEn: string
): QuizQuestion {
  return {
    id: Date.now() + cryptoRandInt(10000, 9999999),
    category,
    question,
    questionEn,
    options,
    optionsEn,
    correctAnswerIndex,
    explanation,
    explanationEn,
    reward: 10,
    penalty: 5,
  };
}

function formatHour12Bn(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  const period = h < 12 ? (h < 5 ? 'ভোর' : 'সকাল') : h < 15 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${period} ${toBn(h12)}:০০`;
}

function formatHour12En(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${suffix}`;
}

// ---------- Verified Reference Tables ----------

const PROBASHI_COUNTRIES = [
  { bn: 'সৌদি আরব', en: 'Saudi Arabia', offsetFromBd: -3, currBn: 'রিয়াল', currEn: 'SAR' },
  { bn: 'সংযুক্ত আরব আমিরাত (দুবাই)', en: 'UAE (Dubai)', offsetFromBd: -2, currBn: 'দিরহাম', currEn: 'AED' },
  { bn: 'কাতার', en: 'Qatar', offsetFromBd: -3, currBn: 'রিয়াল', currEn: 'QAR' },
  { bn: 'ওমান', en: 'Oman', offsetFromBd: -2, currBn: 'রিয়াল', currEn: 'OMR' },
  { bn: 'কুয়েত', en: 'Kuwait', offsetFromBd: -3, currBn: 'দিনার', currEn: 'KWD' },
  { bn: 'বাহরাইন', en: 'Bahrain', offsetFromBd: -3, currBn: 'দিনার', currEn: 'BHD' },
  { bn: 'মালয়েশিয়া', en: 'Malaysia', offsetFromBd: +2, currBn: 'রিংগিত', currEn: 'MYR' },
  { bn: 'সিঙ্গাপুর', en: 'Singapore', offsetFromBd: +2, currBn: 'ডলার', currEn: 'SGD' },
  { bn: 'দক্ষিণ কোরিয়া', en: 'South Korea', offsetFromBd: +3, currBn: 'ওন', currEn: 'KRW' },
  { bn: 'জাপান', en: 'Japan', offsetFromBd: +3, currBn: 'ইয়েন', currEn: 'JPY' },
  { bn: 'যুক্তরাজ্য (লন্ডন)', en: 'United Kingdom (London)', offsetFromBd: -6, currBn: 'পাউন্ড', currEn: 'GBP' },
  { bn: 'ইতালি (রোম)', en: 'Italy (Rome)', offsetFromBd: -5, currBn: 'ইউরো', currEn: 'EUR' },
  { bn: 'মালদ্বীপ', en: 'Maldives', offsetFromBd: -1, currBn: 'রুফিয়া', currEn: 'MVR' },
  { bn: 'যুক্তরাষ্ট্র (নিউইয়র্ক)', en: 'USA (New York)', offsetFromBd: -11, currBn: 'ডলার', currEn: 'USD' },
] as const;

const WORLD_COUNTRIES = [
  { bn: 'জাপান', en: 'Japan', capBn: 'টোকিও', capEn: 'Tokyo', currBn: 'ইয়েন', currEn: 'Yen' },
  { bn: 'দক্ষিণ কোরিয়া', en: 'South Korea', capBn: 'সিউল', capEn: 'Seoul', currBn: 'ওন', currEn: 'Won' },
  { bn: 'মালয়েশিয়া', en: 'Malaysia', capBn: 'কুয়ালালামপুর', capEn: 'Kuala Lumpur', currBn: 'রিংগিত', currEn: 'Ringgit' },
  { bn: 'সৌদি আরব', en: 'Saudi Arabia', capBn: 'রিয়াদ', capEn: 'Riyadh', currBn: 'রিয়াল', currEn: 'Riyal' },
  { bn: 'কাতার', en: 'Qatar', capBn: 'দোহা', capEn: 'Doha', currBn: 'রিয়াল', currEn: 'Riyal' },
  { bn: 'ওমান', en: 'Oman', capBn: 'মাস্কাট', capEn: 'Muscat', currBn: 'রিয়াল', currEn: 'Rial' },
  { bn: 'কুয়েত', en: 'Kuwait', capBn: 'কুয়েত সিটি', capEn: 'Kuwait City', currBn: 'দিনার', currEn: 'Dinar' },
  { bn: 'সংযুক্ত আরব আমিরাত', en: 'UAE', capBn: 'আবুধাবি', capEn: 'Abu Dhabi', currBn: 'দিরহাম', currEn: 'Dirham' },
  { bn: 'তুরস্ক', en: 'Turkey', capBn: 'আঙ্কারা', capEn: 'Ankara', currBn: 'লিরা', currEn: 'Lira' },
  { bn: 'মিশর', en: 'Egypt', capBn: 'কায়রো', capEn: 'Cairo', currBn: 'মিশরীয় পাউন্ড', currEn: 'Egyptian Pound' },
  { bn: 'ইতালি', en: 'Italy', capBn: 'রোম', capEn: 'Rome', currBn: 'ইউরো', currEn: 'Euro' },
  { bn: 'ফ্রান্স', en: 'France', capBn: 'প্যারিস', capEn: 'Paris', currBn: 'ইউরো', currEn: 'Euro' },
  { bn: 'জার্মানি', en: 'Germany', capBn: 'বার্লিন', capEn: 'Berlin', currBn: 'ইউরো', currEn: 'Euro' },
  { bn: 'স্পেন', en: 'Spain', capBn: 'মাদ্রিদ', capEn: 'Madrid', currBn: 'ইউরো', currEn: 'Euro' },
  { bn: 'পর্তুগাল', en: 'Portugal', capBn: 'লিসবন', capEn: 'Lisbon', currBn: 'ইউরো', currEn: 'Euro' },
  { bn: 'যুক্তরাজ্য', en: 'United Kingdom', capBn: 'লন্ডন', capEn: 'London', currBn: 'পাউন্ড স্টার্লিং', currEn: 'Pound Sterling' },
  { bn: 'কানাডা', en: 'Canada', capBn: 'অটোয়া', capEn: 'Ottawa', currBn: 'কানাডিয়ান ডলার', currEn: 'Canadian Dollar' },
  { bn: 'অস্ট্রেলিয়া', en: 'Australia', capBn: 'ক্যানবেরা', capEn: 'Canberra', currBn: 'অস্ট্রেলিয়ান ডলার', currEn: 'Australian Dollar' },
  { bn: 'ব্রাজিল', en: 'Brazil', capBn: 'ব্রাসিলিয়া', capEn: 'Brasília', currBn: 'রিয়াল (ব্রাজিলিয়ান)', currEn: 'Real' },
  { bn: 'আর্জেন্টিনা', en: 'Argentina', capBn: 'বুয়েনস আইরেস', capEn: 'Buenos Aires', currBn: 'পেসো', currEn: 'Peso' },
  { bn: 'থাইল্যান্ড', en: 'Thailand', capBn: 'ব্যাংকক', capEn: 'Bangkok', currBn: 'বাত', currEn: 'Baht' },
  { bn: 'ভিয়েতনাম', en: 'Vietnam', capBn: 'হ্যানয়', capEn: 'Hanoi', currBn: 'ডং', currEn: 'Dong' },
  { bn: 'ইন্দোনেশিয়া', en: 'Indonesia', capBn: 'জাকার্তা', capEn: 'Jakarta', currBn: 'রুপিয়াহ', currEn: 'Rupiah' },
  { bn: 'চীন', en: 'China', capBn: 'বেইজিং', capEn: 'Beijing', currBn: 'ইউয়ান', currEn: 'Yuan' },
  { bn: 'রাশিয়া', en: 'Russia', capBn: 'মস্কো', capEn: 'Moscow', currBn: 'রুবল', currEn: 'Ruble' },
  { bn: 'পাকিস্তান', en: 'Pakistan', capBn: 'ইসলামাবাদ', capEn: 'Islamabad', currBn: 'রুপি', currEn: 'Rupee' },
  { bn: 'নেপাল', en: 'Nepal', capBn: 'কাঠমান্ডু', capEn: 'Kathmandu', currBn: 'নেপালি রুপি', currEn: 'Nepalese Rupee' },
  { bn: 'শ্রীলঙ্কা', en: 'Sri Lanka', capBn: 'শ্রী জয়াবর্ধনেপুরা কোটে', capEn: 'Sri Jayawardenepura Kotte', currBn: 'শ্রীলঙ্কান রুপি', currEn: 'Sri Lankan Rupee' },
  { bn: 'মালদ্বীপ', en: 'Maldives', capBn: 'মালে', capEn: 'Malé', currBn: 'রুফিয়া', currEn: 'Rufiyaa' },
  { bn: 'ভুটান', en: 'Bhutan', capBn: 'থিম্পু', capEn: 'Thimphu', currBn: 'গুলট্রাম', currEn: 'Ngultrum' },
  { bn: 'ইরান', en: 'Iran', capBn: 'তেহরান', capEn: 'Tehran', currBn: 'ইরানি রিয়াল', currEn: 'Iranian Rial' },
  { bn: 'সুইজারল্যান্ড', en: 'Switzerland', capBn: 'বার্ন', capEn: 'Bern', currBn: 'সুইস ফ্রাঙ্ক', currEn: 'Swiss Franc' },
  { bn: 'নরওয়ে', en: 'Norway', capBn: 'অসলো', capEn: 'Oslo', currBn: 'ক্রোন', currEn: 'Krone' },
  { bn: 'সুইডেন', en: 'Sweden', capBn: 'স্টকহোম', capEn: 'Stockholm', currBn: 'ক্রোনা', currEn: 'Krona' },
  { bn: 'পোল্যান্ড', en: 'Poland', capBn: 'ওয়ারশ', capEn: 'Warsaw', currBn: 'জলটি', currEn: 'Zloty' },
  { bn: 'গ্রিস', en: 'Greece', capBn: 'অ্যাথেন্স', capEn: 'Athens', currBn: 'ইউরো', currEn: 'Euro' },
  { bn: 'দক্ষিণ আফ্রিকা', en: 'South Africa', capBn: 'প্রিটোরিয়া', capEn: 'Pretoria', currBn: 'র‍্যান্ড', currEn: 'Rand' },
  { bn: 'নাইজেরিয়া', en: 'Nigeria', capBn: 'আবুজা', capEn: 'Abuja', currBn: 'নায়রা', currEn: 'Naira' },
  { bn: 'কেনিয়া', en: 'Kenya', capBn: 'নাইরোবি', capEn: 'Nairobi', currBn: 'শিলিং', currEn: 'Shilling' },
  { bn: 'মেক্সিকো', en: 'Mexico', capBn: 'মেক্সিকো সিটি', capEn: 'Mexico City', currBn: 'মেক্সিকান পেসো', currEn: 'Mexican Peso' },
  { bn: 'ফিলিপাইন', en: 'Philippines', capBn: 'ম্যানিলা', capEn: 'Manila', currBn: 'ফিলিপাইন পেসো', currEn: 'Philippine Peso' },
  { bn: 'সিঙ্গাপুর', en: 'Singapore', capBn: 'সিঙ্গাপুর', capEn: 'Singapore', currBn: 'সিঙ্গাপুর ডলার', currEn: 'Singapore Dollar' },
  { bn: 'নিউজিল্যান্ড', en: 'New Zealand', capBn: 'ওয়েলিংটন', capEn: 'Wellington', currBn: 'নিউজিল্যান্ড ডলার', currEn: 'New Zealand Dollar' },
  { bn: 'আয়ারল্যান্ড', en: 'Ireland', capBn: 'ডাবলিন', capEn: 'Dublin', currBn: 'ইউরো', currEn: 'Euro' },
  { bn: 'জর্ডান', en: 'Jordan', capBn: 'আম্মান', capEn: 'Amman', currBn: 'জর্ডানিয়ান দিনার', currEn: 'Jordanian Dinar' },
  { bn: 'লেবানন', en: 'Lebanon', capBn: 'বৈরুত', capEn: 'Beirut', currBn: 'লেবানিজ পাউন্ড', currEn: 'Lebanese Pound' },
] as const;

const DAYS_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// All 64 districts mapped strictly to their verified 8 divisions
const BD_DIVISIONS: Array<{
  bn: string;
  en: string;
  districts: Array<{ bn: string; en: string }>;
}> = [
  {
    bn: 'ঢাকা',
    en: 'Dhaka',
    districts: [
      { bn: 'ঢাকা', en: 'Dhaka' },
      { bn: 'গাজীপুর', en: 'Gazipur' },
      { bn: 'নারায়ণগঞ্জ', en: 'Narayanganj' },
      { bn: 'নরসিংদী', en: 'Narsingdi' },
      { bn: 'টাঙ্গাইল', en: 'Tangail' },
      { bn: 'কিশোরগঞ্জ', en: 'Kishoreganj' },
      { bn: 'মানিকগঞ্জ', en: 'Manikganj' },
      { bn: 'মুন্সিগঞ্জ', en: 'Munshiganj' },
      { bn: 'ফরিদপুর', en: 'Faridpur' },
      { bn: 'গোপালগঞ্জ', en: 'Gopalganj' },
      { bn: 'মাদারীপুর', en: 'Madaripur' },
      { bn: 'রাজবাড়ী', en: 'Rajbari' },
      { bn: 'শরীয়তপুর', en: 'Shariatpur' },
    ],
  },
  {
    bn: 'চট্টগ্রাম',
    en: 'Chattogram',
    districts: [
      { bn: 'চট্টগ্রাম', en: 'Chattogram' },
      { bn: 'কক্সবাজার', en: "Cox's Bazar" },
      { bn: 'কুমিল্লা', en: 'Cumilla' },
      { bn: 'ব্রাহ্মণবাড়িয়া', en: 'Brahmanbaria' },
      { bn: 'চাঁদপুর', en: 'Chandpur' },
      { bn: 'ফেনী', en: 'Feni' },
      { bn: 'লক্ষ্মীপুর', en: 'Lakshmipur' },
      { bn: 'নোয়াখালী', en: 'Noakhali' },
      { bn: 'রাঙ্গামাটি', en: 'Rangamati' },
      { bn: 'খাগড়াছড়ি', en: 'Khagrachhari' },
      { bn: 'বান্দরবান', en: 'Bandarban' },
    ],
  },
  {
    bn: 'রাজশাহী',
    en: 'Rajshahi',
    districts: [
      { bn: 'রাজশাহী', en: 'Rajshahi' },
      { bn: 'বগুড়া', en: 'Bogura' },
      { bn: 'জয়পুরহাট', en: 'Joypurhat' },
      { bn: 'নওগাঁ', en: 'Naogaon' },
      { bn: 'নাটোর', en: 'Natore' },
      { bn: 'চাঁপাইনবাবগঞ্জ', en: 'Chapainawabganj' },
      { bn: 'পাবনা', en: 'Pabna' },
      { bn: 'সিরাজগঞ্জ', en: 'Sirajganj' },
    ],
  },
  {
    bn: 'খুলনা',
    en: 'Khulna',
    districts: [
      { bn: 'খুলনা', en: 'Khulna' },
      { bn: 'বাগেরহাট', en: 'Bagerhat' },
      { bn: 'সাতক্ষীরা', en: 'Satkhira' },
      { bn: 'যশোর', en: 'Jashore' },
      { bn: 'ঝিনাইদহ', en: 'Jhenaidah' },
      { bn: 'মাগুরা', en: 'Magura' },
      { bn: 'নড়াইল', en: 'Narail' },
      { bn: 'কুষ্টিয়া', en: 'Kushtia' },
      { bn: 'চুয়াডাঙ্গা', en: 'Chuadanga' },
      { bn: 'মেহেরপুর', en: 'Meherpur' },
    ],
  },
  {
    bn: 'বরিশাল',
    en: 'Barishal',
    districts: [
      { bn: 'বরিশাল', en: 'Barishal' },
      { bn: 'বরগুনা', en: 'Barguna' },
      { bn: 'ভোলা', en: 'Bhola' },
      { bn: 'ঝালকাঠি', en: 'Jhalokati' },
      { bn: 'পটুয়াখালী', en: 'Patuakhali' },
      { bn: 'পিরোজপুর', en: 'Pirojpur' },
    ],
  },
  {
    bn: 'সিলেট',
    en: 'Sylhet',
    districts: [
      { bn: 'সিলেট', en: 'Sylhet' },
      { bn: 'মৌলভীবাজার', en: 'Moulvibazar' },
      { bn: 'হবিগঞ্জ', en: 'Habiganj' },
      { bn: 'সুনামগঞ্জ', en: 'Sunamganj' },
    ],
  },
  {
    bn: 'রংপুর',
    en: 'Rangpur',
    districts: [
      { bn: 'রংপুর', en: 'Rangpur' },
      { bn: 'দিনাজপুর', en: 'Dinajpur' },
      { bn: 'গাইবান্ধা', en: 'Gaibandha' },
      { bn: 'কুড়িগ্রাম', en: 'Kurigram' },
      { bn: 'লালমনিরহাট', en: 'Lalmonirhat' },
      { bn: 'নীলফামারী', en: 'Nilphamari' },
      { bn: 'পঞ্চগড়', en: 'Panchagarh' },
      { bn: 'ঠাকুরগাঁও', en: 'Thakurgaon' },
    ],
  },
  {
    bn: 'ময়মনসিংহ',
    en: 'Mymensingh',
    districts: [
      { bn: 'ময়মনসিংহ', en: 'Mymensingh' },
      { bn: 'জামালপুর', en: 'Jamalpur' },
      { bn: 'নেত্রকোনা', en: 'Netrokona' },
      { bn: 'শেরপুর', en: 'Sherpur' },
    ],
  },
];

const BD_EVENTS = [
  { bn: 'ভাষা আন্দোলন', en: 'the Language Movement', year: 1952 },
  { bn: 'যুক্তফ্রন্ট নির্বাচন', en: 'the United Front election', year: 1954 },
  { bn: 'ছয় দফা আন্দোলন', en: 'the Six-Point Movement', year: 1966 },
  { bn: 'গণঅভ্যুত্থান', en: 'the Mass Uprising', year: 1969 },
  { bn: 'বাংলাদেশের মুক্তিযুদ্ধ ও স্বাধীনতা', en: 'Bangladesh Liberation War & Independence', year: 1971 },
  { bn: 'বাংলাদেশের সংবিধান কার্যকর', en: 'the Constitution of Bangladesh taking effect', year: 1972 },
  { bn: 'জাতিসংঘে বাংলাদেশের সদস্যপদ লাভ', en: 'Bangladesh joining the United Nations', year: 1974 },
  { bn: 'পার্বত্য চট্টগ্রাম শান্তি চুক্তি', en: 'the CHT Peace Accord', year: 1997 },
  { bn: 'বাংলাদেশের টেস্ট ক্রিকেট মর্যাদা লাভ', en: 'Bangladesh gaining Test cricket status', year: 2000 },
  { bn: 'পদ্মা সেতু উদ্বোধন', en: 'the Padma Bridge inauguration', year: 2022 },
] as const;

const ELEMENTS = [
  { z: 1, sym: 'H', bn: 'হাইড্রোজেন', en: 'Hydrogen' },
  { z: 2, sym: 'He', bn: 'হিলিয়াম', en: 'Helium' },
  { z: 3, sym: 'Li', bn: 'লিথিয়াম', en: 'Lithium' },
  { z: 4, sym: 'Be', bn: 'বেরিলিয়াম', en: 'Beryllium' },
  { z: 5, sym: 'B', bn: 'বোরন', en: 'Boron' },
  { z: 6, sym: 'C', bn: 'কার্বন', en: 'Carbon' },
  { z: 7, sym: 'N', bn: 'নাইট্রোজেন', en: 'Nitrogen' },
  { z: 8, sym: 'O', bn: 'অক্সিজেন', en: 'Oxygen' },
  { z: 9, sym: 'F', bn: 'ফ্লোরিন', en: 'Fluorine' },
  { z: 10, sym: 'Ne', bn: 'নিয়ন', en: 'Neon' },
  { z: 11, sym: 'Na', bn: 'সোডিয়াম', en: 'Sodium' },
  { z: 12, sym: 'Mg', bn: 'ম্যাগনেসিয়াম', en: 'Magnesium' },
  { z: 13, sym: 'Al', bn: 'অ্যালুমিনিয়াম', en: 'Aluminium' },
  { z: 14, sym: 'Si', bn: 'সিলিকন', en: 'Silicon' },
  { z: 15, sym: 'P', bn: 'ফসফরাস', en: 'Phosphorus' },
  { z: 16, sym: 'S', bn: 'সালফার', en: 'Sulfur' },
  { z: 17, sym: 'Cl', bn: 'ক্লোরিন', en: 'Chlorine' },
  { z: 18, sym: 'Ar', bn: 'আর্গন', en: 'Argon' },
  { z: 19, sym: 'K', bn: 'পটাসিয়াম', en: 'Potassium' },
  { z: 20, sym: 'Ca', bn: 'ক্যালসিয়াম', en: 'Calcium' },
  { z: 26, sym: 'Fe', bn: 'লোহা (আয়রন)', en: 'Iron' },
  { z: 28, sym: 'Ni', bn: 'নিকেল', en: 'Nickel' },
  { z: 29, sym: 'Cu', bn: 'তামা (কপার)', en: 'Copper' },
  { z: 30, sym: 'Zn', bn: 'দস্তা (জিংক)', en: 'Zinc' },
  { z: 47, sym: 'Ag', bn: 'রূপা (সিলভার)', en: 'Silver' },
  { z: 50, sym: 'Sn', bn: 'টিন', en: 'Tin' },
  { z: 53, sym: 'I', bn: 'আয়োডিন', en: 'Iodine' },
  { z: 74, sym: 'W', bn: 'টাংস্টেন', en: 'Tungsten' },
  { z: 78, sym: 'Pt', bn: 'প্লাটিনাম', en: 'Platinum' },
  { z: 79, sym: 'Au', bn: 'সোনা (গোল্ড)', en: 'Gold' },
  { z: 80, sym: 'Hg', bn: 'পারদ (মার্কারি)', en: 'Mercury' },
  { z: 82, sym: 'Pb', bn: 'সীসা (লেড)', en: 'Lead' },
  { z: 92, sym: 'U', bn: 'ইউরেনিয়াম', en: 'Uranium' },
] as const;

const SPORTS_FACTS = [
  { bn: 'ক্রিকেট', en: 'Cricket', players: 11 },
  { bn: 'ফুটবল', en: 'Football (Soccer)', players: 11 },
  { bn: 'হকি', en: 'Field Hockey', players: 11 },
  { bn: 'রাগবি ইউনিয়ন', en: 'Rugby Union', players: 15 },
  { bn: 'বেসবল', en: 'Baseball', players: 9 },
  { bn: 'কাবাডি', en: 'Kabaddi', players: 7 },
  { bn: 'ওয়াটার পোলো', en: 'Water Polo', players: 7 },
  { bn: 'হ্যান্ডবল', en: 'Handball', players: 7 },
  { bn: 'ভলিবল', en: 'Volleyball', players: 6 },
  { bn: 'আইস হকি', en: 'Ice Hockey', players: 6 },
  { bn: 'বাস্কেটবল', en: 'Basketball', players: 5 },
  { bn: 'ফুটসাল', en: 'Futsal', players: 5 },
  { bn: 'পোলো', en: 'Polo', players: 4 },
] as const;

const FIFA_HOSTS = [
  { year: 1998, bn: 'ফ্রান্স', en: 'France', winBn: 'ফ্রান্স', winEn: 'France' },
  { year: 2002, bn: 'দক্ষিণ কোরিয়া ও জাপান', en: 'South Korea & Japan', winBn: 'ব্রাজিল', winEn: 'Brazil' },
  { year: 2006, bn: 'জার্মানি', en: 'Germany', winBn: 'ইতালি', winEn: 'Italy' },
  { year: 2010, bn: 'দক্ষিণ আফ্রিকা', en: 'South Africa', winBn: 'স্পেন', winEn: 'Spain' },
  { year: 2014, bn: 'ব্রাজিল', en: 'Brazil', winBn: 'জার্মানি', winEn: 'Germany' },
  { year: 2018, bn: 'রাশিয়া', en: 'Russia', winBn: 'ফ্রান্স', winEn: 'France' },
  { year: 2022, bn: 'কাতার', en: 'Qatar', winBn: 'আর্জেন্টিনা', winEn: 'Argentina' },
] as const;

const CRICKET_WC_WINNERS = [
  { year: 1975, bn: 'ওয়েস্ট ইন্ডিজ', en: 'West Indies' },
  { year: 1979, bn: 'ওয়েস্ট ইন্ডিজ', en: 'West Indies' },
  { year: 1983, bn: 'ভারত', en: 'India' },
  { year: 1987, bn: 'অস্ট্রেলিয়া', en: 'Australia' },
  { year: 1992, bn: 'পাকিস্তান', en: 'Pakistan' },
  { year: 1996, bn: 'শ্রীলঙ্কা', en: 'Sri Lanka' },
  { year: 1999, bn: 'অস্ট্রেলিয়া', en: 'Australia' },
  { year: 2003, bn: 'অস্ট্রেলিয়া', en: 'Australia' },
  { year: 2007, bn: 'অস্ট্রেলিয়া', en: 'Australia' },
  { year: 2011, bn: 'ভারত', en: 'India' },
  { year: 2015, bn: 'অস্ট্রেলিয়া', en: 'Australia' },
  { year: 2019, bn: 'ইংল্যান্ড', en: 'England' },
  { year: 2023, bn: 'অস্ট্রেলিয়া', en: 'Australia' },
] as const;

// ---------- Category Generators ----------

function generateGeneralKnowledge(): QuizQuestion | null {
  const kind = cryptoRandInt(0, 6);

  if (kind === 0) {
    // Probashi timezone conversion
    const country = pickOne(PROBASHI_COUNTRIES);
    const bdHour = cryptoRandInt(0, 23);
    const localHour = ((bdHour + country.offsetFromBd) % 24 + 24) % 24;
    const toLocal = cryptoRandInt(0, 1) === 0;
    const correctH = toLocal ? localHour : bdHour;

    const wrongHours = new Set<number>();
    for (const off of shuffle([-4, -3, -2, -1, 1, 2, 3, 4, 5, -5])) {
      const candidate = ((correctH + off) % 24 + 24) % 24;
      if (candidate !== correctH) wrongHours.add(candidate);
      if (wrongHours.size === 3) break;
    }
    const allHours = shuffle([correctH, ...Array.from(wrongHours)]);
    const diffAbs = Math.abs(country.offsetFromBd);
    const relationBn = country.offsetFromBd < 0 ? `${toBn(diffAbs)} ঘণ্টা পিছিয়ে` : `${toBn(diffAbs)} ঘণ্টা এগিয়ে`;
    const relationEn = country.offsetFromBd < 0 ? `${diffAbs} hours behind` : `${diffAbs} hours ahead of`;

    if (toLocal) {
      return makeQuestion(
        'সাধারণ জ্ঞান',
        `বাংলাদেশে ${formatHour12Bn(bdHour)} হলে ${country.bn}-এ সময় কত?`,
        `If it is ${formatHour12En(bdHour)} in Bangladesh, what time is it in ${country.en}?`,
        allHours.map(formatHour12Bn),
        allHours.map(formatHour12En),
        allHours.indexOf(correctH),
        `${country.bn} বাংলাদেশের সময়ের চেয়ে সাধারণত ${relationBn}।`,
        `${country.en} is typically ${relationEn} Bangladesh time.`
      );
    }
    return makeQuestion(
      'সাধারণ জ্ঞান',
      `${country.bn}-এ ${formatHour12Bn(localHour)} হলে বাংলাদেশে সময় কত?`,
      `If it is ${formatHour12En(localHour)} in ${country.en}, what time is it in Bangladesh?`,
      allHours.map(formatHour12Bn),
      allHours.map(formatHour12En),
      allHours.indexOf(correctH),
      `${country.bn} বাংলাদেশের চেয়ে ${relationBn}, তাই বাংলাদেশে ${formatHour12Bn(bdHour)}।`,
      `Since ${country.en} is ${relationEn} Bangladesh, it is ${formatHour12En(bdHour)} in Bangladesh.`
    );
  }

  if (kind === 1) {
    // World country -> capital or capital -> country
    const target = pickOne(WORLD_COUNTRIES);
    const others = WORLD_COUNTRIES.filter((c) => c.bn !== target.bn);
    const askCapital = cryptoRandInt(0, 1) === 0;
    if (askCapital) {
      const built = buildPairOptions(
        { bn: target.capBn, en: target.capEn },
        others.map((o) => ({ bn: o.capBn, en: o.capEn }))
      );
      if (!built) return null;
      return makeQuestion(
        'সাধারণ জ্ঞান',
        `${target.bn}-এর রাজধানী কোনটি?`,
        `What is the capital of ${target.en}?`,
        built.options,
        built.optionsEn,
        built.correctAnswerIndex,
        `${target.capBn} হলো ${target.bn}-এর রাজধানী।`,
        `${target.capEn} is the capital of ${target.en}.`
      );
    }
    const built = buildPairOptions(
      { bn: target.bn, en: target.en },
      others.map((o) => ({ bn: o.bn, en: o.en }))
    );
    if (!built) return null;
    return makeQuestion(
      'সাধারণ জ্ঞান',
      `${target.capBn} কোন দেশের রাজধানী?`,
      `${target.capEn} is the capital of which country?`,
      built.options,
      built.optionsEn,
      built.correctAnswerIndex,
      `${target.capBn} ${target.bn}-এর রাজধানী।`,
      `${target.capEn} is the capital of ${target.en}.`
    );
  }

  if (kind === 2) {
    // World country -> currency
    const target = pickOne(WORLD_COUNTRIES);
    const distinctOthers = WORLD_COUNTRIES.filter(
      (c) => c.currBn !== target.currBn && c.currEn !== target.currEn
    );
    const built = buildPairOptions(
      { bn: target.currBn, en: target.currEn },
      distinctOthers.map((o) => ({ bn: o.currBn, en: o.currEn }))
    );
    if (!built) return null;
    return makeQuestion(
      'সাধারণ জ্ঞান',
      `${target.bn}-এর প্রচলিত মুদ্রার নাম কী?`,
      `What is the official currency of ${target.en}?`,
      built.options,
      built.optionsEn,
      built.correctAnswerIndex,
      `${target.bn}-এর মুদ্রা হলো ${target.currBn}।`,
      `The official currency of ${target.en} is the ${target.currEn}.`
    );
  }

  if (kind === 3) {
    // Fast mental math (arithmetic / percentage)
    const op = cryptoRandInt(0, 3);
    if (op === 0) {
      const a = cryptoRandInt(12, 85);
      const b = cryptoRandInt(11, 69);
      const ans = a + b;
      const opts = buildNumericOptions(ans, [-10, -2, -1, 1, 2, 10, 11, -11], toBn, String);
      return makeQuestion(
        'সাধারণ জ্ঞান',
        `${toBn(a)} + ${toBn(b)} = কত?`,
        `What is ${a} + ${b}?`,
        opts.options,
        opts.optionsEn,
        opts.correctAnswerIndex,
        `${toBn(a)} ও ${toBn(b)} যোগ করলে ${toBn(ans)} হয়।`,
        `${a} plus ${b} equals ${ans}.`
      );
    }
    if (op === 1) {
      const a = cryptoRandInt(6, 19);
      const b = cryptoRandInt(4, 15);
      const ans = a * b;
      const opts = buildNumericOptions(ans, [-a, a, -b, b, -2, 2, 10, -10], toBn, String);
      return makeQuestion(
        'সাধারণ জ্ঞান',
        `${toBn(a)} × ${toBn(b)} = কত?`,
        `What is ${a} × ${b}?`,
        opts.options,
        opts.optionsEn,
        opts.correctAnswerIndex,
        `${toBn(a)} এবং ${toBn(b)} গুণ করলে ${toBn(ans)} হয়।`,
        `${a} multiplied by ${b} equals ${ans}.`
      );
    }
    if (op === 2) {
      const pct = pickOne([10, 15, 20, 25, 30, 40, 50, 75]);
      const base = pickOne([40, 60, 80, 100, 120, 160, 200, 240, 300, 400, 500, 600, 800, 1000]);
      const ans = (base * pct) / 100;
      if (!Number.isInteger(ans)) return null;
      const opts = buildNumericOptions(ans, [-20, -10, -5, 5, 10, 15, 20, 25], toBn, String);
      return makeQuestion(
        'সাধারণ জ্ঞান',
        `${toBn(base)}-এর ${toBn(pct)}% কত?`,
        `What is ${pct}% of ${base}?`,
        opts.options,
        opts.optionsEn,
        opts.correctAnswerIndex,
        `(${toBn(base)} × ${toBn(pct)}) ÷ ১০০ = ${toBn(ans)}।`,
        `(${base} × ${pct}) ÷ 100 = ${ans}.`
      );
    }
    const divisor = cryptoRandInt(3, 12);
    const quotient = cryptoRandInt(4, 24);
    const dividend = divisor * quotient;
    const opts = buildNumericOptions(quotient, [-3, -2, -1, 1, 2, 3, 4], toBn, String);
    return makeQuestion(
      'সাধারণ জ্ঞান',
      `${toBn(dividend)} ÷ ${toBn(divisor)} = কত?`,
      `What is ${dividend} ÷ ${divisor}?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `${toBn(dividend)}-কে ${toBn(divisor)} দিয়ে ভাগ করলে ${toBn(quotient)} হয়।`,
      `${dividend} divided by ${divisor} equals ${quotient}.`
    );
  }

  if (kind === 4) {
    // Number series IQ
    const mode = cryptoRandInt(0, 2);
    if (mode === 0) {
      const start = cryptoRandInt(2, 25);
      const step = cryptoRandInt(3, 14);
      const seq = [start, start + step, start + step * 2, start + step * 3];
      const ans = start + step * 4;
      const opts = buildNumericOptions(ans, [-step, -2, -1, 1, 2, step, 3, -3], toBn, String);
      return makeQuestion(
        'সাধারণ জ্ঞান',
        `ধারাটির পরের সংখ্যা কত: ${seq.map(toBn).join(', ')}, ?`,
        `What comes next in the series: ${seq.join(', ')}, ?`,
        opts.options,
        opts.optionsEn,
        opts.correctAnswerIndex,
        `প্রতি ধাপে ${toBn(step)} করে বাড়ছে, তাই পরের সংখ্যা ${toBn(ans)}।`,
        `The series increases by ${step} each step, so the next number is ${ans}.`
      );
    }
    if (mode === 1) {
      const start = cryptoRandInt(1, 5);
      const ratio = pickOne([2, 3]);
      const seq = [start, start * ratio, start * ratio ** 2, start * ratio ** 3];
      const ans = start * ratio ** 4;
      const opts = buildNumericOptions(ans, [-ratio * 2, -start, start, ratio * 2, 10, -10, 4, -4], toBn, String);
      return makeQuestion(
        'সাধারণ জ্ঞান',
        `সিরিজটি সম্পূর্ণ করুন: ${seq.map(toBn).join(', ')}, ?`,
        `Complete the sequence: ${seq.join(', ')}, ?`,
        opts.options,
        opts.optionsEn,
        opts.correctAnswerIndex,
        `প্রতিটি সংখ্যা আগের সংখ্যার ${toBn(ratio)} গুণ, তাই উত্তর ${toBn(ans)}।`,
        `Each term is multiplied by ${ratio}, so the answer is ${ans}.`
      );
    }
    const base = cryptoRandInt(1, 10);
    const seq = [base ** 2, (base + 1) ** 2, (base + 2) ** 2, (base + 3) ** 2];
    const ans = (base + 4) ** 2;
    const opts = buildNumericOptions(ans, [-4, -2, -1, 1, 2, 4, 8, -8], toBn, String);
    return makeQuestion(
      'সাধারণ জ্ঞান',
      `বর্গ ধারাটির পরবর্তী সংখ্যা কত: ${seq.map(toBn).join(', ')}, ?`,
      `What is the next number in this square series: ${seq.join(', ')}, ?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `এটি ক্রমিক পূর্ণ সংখ্যার বর্গ; (${toBn(base + 4)})² = ${toBn(ans)}।`,
      `These are consecutive squares; (${base + 4})² = ${ans}.`
    );
  }

  if (kind === 5) {
    // Day of week math
    const startIdx = cryptoRandInt(0, 6);
    const delta = cryptoRandInt(3, 30);
    if (delta % 7 === 0) return null;
    const ansIdx = (startIdx + delta) % 7;
    const distractors = DAYS_BN.map((bn, i) => ({ bn, en: DAYS_EN[i], i }))
      .filter((d) => d.i !== ansIdx)
      .map(({ bn, en }) => ({ bn, en }));
    const built = buildPairOptions({ bn: DAYS_BN[ansIdx], en: DAYS_EN[ansIdx] }, distractors);
    if (!built) return null;
    return makeQuestion(
      'সাধারণ জ্ঞান',
      `আজ ${DAYS_BN[startIdx]} হলে ${toBn(delta)} দিন পর কী বার হবে?`,
      `If today is ${DAYS_EN[startIdx]}, what day will it be in ${delta} days?`,
      built.options,
      built.optionsEn,
      built.correctAnswerIndex,
      `${toBn(delta)}-কে ৭ দিয়ে ভাগ করলে ভাগশেষ ${toBn(delta % 7)}, তাই উত্তর ${DAYS_BN[ansIdx]}।`,
      `${delta} mod 7 is ${delta % 7}, so the day will be ${DAYS_EN[ansIdx]}.`
    );
  }

  // Unit/discount quick math
  const price = pickOne([200, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000]);
  const disc = pickOne([10, 15, 20, 25, 30, 40, 50]);
  const finalPrice = price - (price * disc) / 100;
  if (!Number.isInteger(finalPrice)) return null;
  const opts = buildNumericOptions(finalPrice, [-100, -50, -25, 25, 50, 100, 150], (n) => `৳${toBn(n)}`, (n) => `৳${n}`);
  return makeQuestion(
    'সাধারণ জ্ঞান',
    `৳${toBn(price)} মূল্যের পণ্যে ${toBn(disc)}% ছাড় দিলে দাম কত হবে?`,
    `After a ${disc}% discount on ৳${price}, what is the final price?`,
    opts.options,
    opts.optionsEn,
    opts.correctAnswerIndex,
    `ছাড় ৳${toBn((price * disc) / 100)}, তাই বিক্রয়মূল্য ৳${toBn(finalPrice)}।`,
    `The discount is ৳${(price * disc) / 100}, so the final price is ৳${finalPrice}.`
  );
}

function generateBangladesh(): QuizQuestion | null {
  const kind = cryptoRandInt(0, 4);

  if (kind === 0 || kind === 1) {
    // All 64 districts -> division
    const div = pickOne(BD_DIVISIONS);
    const dist = pickOne(div.districts);
    const otherDivs = BD_DIVISIONS.filter((d) => d.bn !== div.bn);
    if (kind === 0) {
      const built = buildPairOptions(
        { bn: div.bn, en: div.en },
        otherDivs.map((d) => ({ bn: d.bn, en: d.en }))
      );
      if (!built) return null;
      return makeQuestion(
        'বাংলাদেশ',
        `${dist.bn} জেলা বাংলাদেশের কোন বিভাগের অন্তর্গত?`,
        `Which division of Bangladesh does ${dist.en} district belong to?`,
        built.options,
        built.optionsEn,
        built.correctAnswerIndex,
        `${dist.bn} জেলা ${div.bn} বিভাগের অন্তর্গত।`,
        `${dist.en} district is located in ${div.en} Division.`
      );
    }
    // Reverse: which district belongs to this division
    const otherDistricts = otherDivs.flatMap((d) => d.districts);
    const built = buildPairOptions(dist, otherDistricts);
    if (!built) return null;
    return makeQuestion(
      'বাংলাদেশ',
      `নিচের কোন জেলাটি ${div.bn} বিভাগের অন্তর্গত?`,
      `Which of the following districts belongs to ${div.en} Division?`,
      built.options,
      built.optionsEn,
      built.correctAnswerIndex,
      `${dist.bn} জেলা ${div.bn} বিভাগের একটি জেলা।`,
      `${dist.en} is one of the districts in ${div.en} Division.`
    );
  }

  if (kind === 2) {
    // Remittance math (explicitly given rate -> always exact)
    const country = pickOne(PROBASHI_COUNTRIES);
    const rate =
      country.currEn === 'KWD' || country.currEn === 'BHD'
        ? pickOne([300, 320, 350, 380, 400])
        : country.currEn === 'GBP' || country.currEn === 'EUR' || country.currEn === 'USD'
          ? pickOne([110, 120, 125, 130, 140, 150])
          : pickOne([25, 28, 30, 32, 35, 40, 50, 80, 90]);
    const amount = pickOne([2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 100]);
    const ans = rate * amount;
    const opts = buildNumericOptions(
      ans,
      [-rate, rate, -rate * 2, rate * 2, 100, -100, 50, -50],
      (n) => `${toBn(n)} টাকা`,
      (n) => `${n} BDT`
    );
    return makeQuestion(
      'বাংলাদেশ',
      `১ ${country.currBn} = ${toBn(rate)} টাকা হলে ${toBn(amount)} ${country.currBn} সমান কত টাকা?`,
      `If 1 ${country.currEn} = ${rate} BDT, how much is ${amount} ${country.currEn}?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `${toBn(amount)} × ${toBn(rate)} = ${toBn(ans)} টাকা।`,
      `${amount} × ${rate} = ${ans} BDT.`
    );
  }

  if (kind === 3) {
    // Verified Bangladesh historical year difference
    const evA = pickOne(BD_EVENTS);
    const candidates = BD_EVENTS.filter((e) => e.year > evA.year);
    if (candidates.length === 0) return null;
    const evB = pickOne(candidates);
    const diff = evB.year - evA.year;
    const opts = buildNumericOptions(
      diff,
      [-3, -2, -1, 1, 2, 3, 4, 5],
      (n) => `${toBn(n)} বছর`,
      (n) => `${n} years`
    );
    return makeQuestion(
      'বাংলাদেশ',
      `${evA.bn} (${toBn(evA.year)})-এর কত বছর পর ${evB.bn} (${toBn(evB.year)}) ঘটে?`,
      `How many years after ${evA.en} (${evA.year}) did ${evB.en} (${evB.year}) occur?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `${toBn(evB.year)} − ${toBn(evA.year)} = ${toBn(diff)} বছর।`,
      `${evB.year} − ${evA.year} = ${diff} years.`
    );
  }

  // Historic event -> year
  const ev = pickOne(BD_EVENTS);
  const opts = buildNumericOptions(ev.year, [-3, -2, -1, 1, 2, 3, 4, -4], toBn, String);
  return makeQuestion(
    'বাংলাদেশ',
    `বাংলাদেশের ইতিহাসে ${ev.bn} কোন সালে ঘটে?`,
    `In which year did ${ev.en} happen in Bangladesh's history?`,
    opts.options,
    opts.optionsEn,
    opts.correctAnswerIndex,
    `${ev.bn} সংঘটিত হয় ${toBn(ev.year)} সালে।`,
    `${ev.en} took place in ${ev.year}.`
  );
}

function generateScienceTech(): QuizQuestion | null {
  const kind = cryptoRandInt(0, 5);

  if (kind === 0) {
    // Periodic table element symbol / atomic number
    const el = pickOne(ELEMENTS);
    const others = ELEMENTS.filter((e) => e.z !== el.z);
    const mode = cryptoRandInt(0, 2);
    if (mode === 0) {
      const built = buildPairOptions(
        { bn: el.sym, en: el.sym },
        others.map((o) => ({ bn: o.sym, en: o.sym }))
      );
      if (!built) return null;
      return makeQuestion(
        'বিজ্ঞান ও প্রযুক্তি',
        `রসায়নে "${el.bn}" মৌলের প্রতীক কোনটি?`,
        `What is the chemical symbol for ${el.en}?`,
        built.options,
        built.optionsEn,
        built.correctAnswerIndex,
        `${el.bn}-এর রাসায়নিক প্রতীক ${el.sym} (পারমাণবিক সংখ্যা ${toBn(el.z)})।`,
        `The chemical symbol for ${el.en} is ${el.sym} (atomic number ${el.z}).`
      );
    }
    if (mode === 1) {
      const built = buildPairOptions(
        { bn: el.bn, en: el.en },
        others.map((o) => ({ bn: o.bn, en: o.en }))
      );
      if (!built) return null;
      return makeQuestion(
        'বিজ্ঞান ও প্রযুক্তি',
        `রসায়নে "${el.sym}" কোন মৌলের প্রতীক?`,
        `"${el.sym}" is the chemical symbol for which element?`,
        built.options,
        built.optionsEn,
        built.correctAnswerIndex,
        `${el.sym} হলো ${el.bn}-এর রাসায়নিক প্রতীক।`,
        `${el.sym} is the chemical symbol for ${el.en}.`
      );
    }
    const opts = buildNumericOptions(el.z, [-4, -3, -2, -1, 1, 2, 3, 4], toBn, String);
    return makeQuestion(
      'বিজ্ঞান ও প্রযুক্তি',
      `${el.bn} (${el.sym})-এর পারমাণবিক সংখ্যা কত?`,
      `What is the atomic number of ${el.en} (${el.sym})?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `পর্যায় সারণিতে ${el.bn}-এর পারমাণবিক সংখ্যা ${toBn(el.z)}।`,
      `On the periodic table, ${el.en} has atomic number ${el.z}.`
    );
  }

  if (kind === 1) {
    // Temperature conversion (°C <-> °F, exact integers)
    const c = cryptoRandInt(-4, 24) * 5;
    const f = (c * 9) / 5 + 32;
    const toF = cryptoRandInt(0, 1) === 0;
    if (toF) {
      const opts = buildNumericOptions(
        f,
        [-10, -8, -5, 5, 8, 10, 12, -12],
        (n) => `${toBn(n)}°F`,
        (n) => `${n}°F`,
        true
      );
      return makeQuestion(
        'বিজ্ঞান ও প্রযুক্তি',
        `${toBn(c)}°C তাপমাত্রা ফারেনহাইটে কত?`,
        `What is ${c}°C in Fahrenheit?`,
        opts.options,
        opts.optionsEn,
        opts.correctAnswerIndex,
        `F = (C × ৯/৫) + ৩২ = ${toBn(f)}°F।`,
        `F = (C × 9/5) + 32 = ${f}°F.`
      );
    }
    const opts = buildNumericOptions(
      c,
      [-10, -5, -4, 4, 5, 10, 15, -15],
      (n) => `${toBn(n)}°C`,
      (n) => `${n}°C`,
      true
    );
    return makeQuestion(
      'বিজ্ঞান ও প্রযুক্তি',
      `${toBn(f)}°F তাপমাত্রা সেলসিয়াসে কত?`,
      `What is ${f}°F in Celsius?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `C = (F − ৩২) × ৫/৯ = ${toBn(c)}°C।`,
      `C = (F − 32) × 5/9 = ${c}°C.`
    );
  }

  if (kind === 2) {
    // Binary <-> Decimal conversion
    const dec = cryptoRandInt(3, 63);
    const bin = dec.toString(2);
    if (cryptoRandInt(0, 1) === 0) {
      const opts = buildNumericOptions(dec, [-4, -2, -1, 1, 2, 4, 8, -8], toBn, String);
      return makeQuestion(
        'বিজ্ঞান ও প্রযুক্তি',
        `বাইনারি সংখ্যা ${bin}-এর দশমিক (Decimal) মান কত?`,
        `What is the decimal value of binary ${bin}?`,
        opts.options,
        opts.optionsEn,
        opts.correctAnswerIndex,
        `বাইনারি ${bin} = দশমিক ${toBn(dec)}।`,
        `Binary ${bin} equals decimal ${dec}.`
      );
    }
    const wrongBins = new Set<string>();
    for (const off of shuffle([-4, -3, -2, -1, 1, 2, 3, 4, 5, -5])) {
      const c = dec + off;
      if (c > 0 && c !== dec) wrongBins.add(c.toString(2));
      if (wrongBins.size === 3) break;
    }
    const allBins = shuffle([bin, ...Array.from(wrongBins)]);
    return makeQuestion(
      'বিজ্ঞান ও প্রযুক্তি',
      `দশমিক সংখ্যা ${toBn(dec)}-এর বাইনারি (Binary) রূপ কোনটি?`,
      `What is the binary representation of decimal ${dec}?`,
      allBins,
      allBins,
      allBins.indexOf(bin),
      `দশমিক ${toBn(dec)}-কে বাইনারিতে লিখলে হয় ${bin}।`,
      `Decimal ${dec} converted to binary is ${bin}.`
    );
  }

  if (kind === 3) {
    // Data storage units (1024-based)
    const gb = pickOne([1, 2, 3, 4, 5, 6, 8, 10, 16]);
    const mb = gb * 1024;
    const opts = buildNumericOptions(
      mb,
      [-1024, -512, -256, 256, 512, 1024, 200, -200],
      (n) => `${toBn(n)} MB`,
      (n) => `${n} MB`
    );
    return makeQuestion(
      'বিজ্ঞান ও প্রযুক্তি',
      `বাইনারি হিসাবে ${toBn(gb)} GB সমান কত MB?`,
      `In binary units (1 GB = 1024 MB), how many MB is ${gb} GB?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `১ GB = ১০২৪ MB, তাই ${toBn(gb)} GB = ${toBn(mb)} MB।`,
      `1 GB = 1024 MB, so ${gb} GB = ${mb} MB.`
    );
  }

  if (kind === 4) {
    // Physics quick formulas (Ohm, Force, Power, Work)
    const fType = cryptoRandInt(0, 3);
    if (fType === 0) {
      const m = cryptoRandInt(2, 15);
      const a = cryptoRandInt(2, 12);
      const force = m * a;
      const opts = buildNumericOptions(force, [-m, m, -a, a, 2, -2, 10], (n) => `${toBn(n)} N`, (n) => `${n} N`);
      return makeQuestion(
        'বিজ্ঞান ও প্রযুক্তি',
        `${toBn(m)} কেজি ভরের বস্তুতে ${toBn(a)} m/s² ত্বরণ সৃষ্টি করতে কত বল (N) লাগবে?`,
        `What force (N) accelerates a ${m} kg mass at ${a} m/s²?`,
        opts.options,
        opts.optionsEn,
        opts.correctAnswerIndex,
        `সূত্র F = m × a = ${toBn(m)} × ${toBn(a)} = ${toBn(force)} নিউটন।`,
        `Using F = m × a = ${m} × ${a} = ${force} N.`
      );
    }
    if (fType === 1) {
      const i = cryptoRandInt(2, 12);
      const r = cryptoRandInt(2, 15);
      const v = i * r;
      const opts = buildNumericOptions(v, [-i, i, -r, r, -5, 5, 10], (n) => `${toBn(n)} V`, (n) => `${n} V`);
      return makeQuestion(
        'বিজ্ঞান ও প্রযুক্তি',
        `${toBn(r)} ওহম রোধে ${toBn(i)} অ্যাম্পিয়ার বিদ্যুৎ প্রবাহিত হলে ভোল্টেজ (V) কত?`,
        `By Ohm's law, what is the voltage for ${i} A current and ${r} Ω resistance?`,
        opts.options,
        opts.optionsEn,
        opts.correctAnswerIndex,
        `ওহমের সূত্র V = I × R = ${toBn(i)} × ${toBn(r)} = ${toBn(v)} ভোল্ট।`,
        `By Ohm's law, V = I × R = ${i} × ${r} = ${v} V.`
      );
    }
    if (fType === 2) {
      const v = pickOne([5, 6, 9, 10, 12, 20, 24, 50, 100, 220]);
      const i = pickOne([2, 3, 4, 5, 6, 8, 10]);
      const p = v * i;
      const opts = buildNumericOptions(p, [-v, v, -i * 2, i * 2, 10, -10], (n) => `${toBn(n)} W`, (n) => `${n} W`);
      return makeQuestion(
        'বিজ্ঞান ও প্রযুক্তি',
        `${toBn(v)} ভোল্ট এবং ${toBn(i)} অ্যাম্পিয়ার প্রবাহে বৈদ্যুতিক ক্ষমতা (Power) কত?`,
        `What is the electrical power at ${v} V and ${i} A?`,
        opts.options,
        opts.optionsEn,
        opts.correctAnswerIndex,
        `P = V × I = ${toBn(v)} × ${toBn(i)} = ${toBn(p)} ওয়াট।`,
        `P = V × I = ${v} × ${i} = ${p} W.`
      );
    }
    const speed = pickOne([20, 30, 40, 50, 60, 70, 80, 90, 100]);
    const hours = cryptoRandInt(2, 6);
    const dist = speed * hours;
    const opts = buildNumericOptions(dist, [-speed, speed, -20, 20, 30, -30], (n) => `${toBn(n)} কিমি`, (n) => `${n} km`);
    return makeQuestion(
      'বিজ্ঞান ও প্রযুক্তি',
      `ঘণ্টায় ${toBn(speed)} কিমি বেগে চললে ${toBn(hours)} ঘণ্টায় কত দূরত্ব অতিক্রম হবে?`,
      `Moving at ${speed} km/h, what distance is covered in ${hours} hours?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `দূরত্ব = বেগ × সময় = ${toBn(speed)} × ${toBn(hours)} = ${toBn(dist)} কিমি।`,
      `Distance = speed × time = ${speed} × ${hours} = ${dist} km.`
    );
  }

  // Geometry quick angle
  const a1 = cryptoRandInt(3, 12) * 10;
  const a2 = cryptoRandInt(2, Math.max(2, Math.floor((160 - a1) / 10))) * 10;
  const a3 = 180 - a1 - a2;
  if (a3 <= 0) return null;
  const opts = buildNumericOptions(a3, [-20, -15, -10, 10, 15, 20, 30], (n) => `${toBn(n)}°`, (n) => `${n}°`);
  return makeQuestion(
    'বিজ্ঞান ও প্রযুক্তি',
    `একটি ত্রিভুজের দুটি কোণ ${toBn(a1)}° ও ${toBn(a2)}° হলে তৃতীয় কোণটি কত?`,
    `If two angles of a triangle are ${a1}° and ${a2}°, what is the third angle?`,
    opts.options,
    opts.optionsEn,
    opts.correctAnswerIndex,
    `ত্রিভুজের তিন কোণের সমষ্টি ১৮০°; তাই তৃতীয় কোণ ${toBn(a3)}°।`,
    `Angles of a triangle sum to 180°; so the third angle is ${a3}°.`
  );
}

function generateSports(): QuizQuestion | null {
  const kind = cryptoRandInt(0, 5);

  if (kind === 0) {
    // Cricket overs to balls
    const overs = cryptoRandInt(2, 50);
    const extra = cryptoRandInt(0, 5);
    const balls = overs * 6 + extra;
    const opts = buildNumericOptions(balls, [-6, -2, -1, 1, 2, 6, 4, -4], (n) => `${toBn(n)} বল`, (n) => `${n} balls`);
    return makeQuestion(
      'খেলাধুলা',
      `ক্রিকেটে ${toBn(overs)}.${toBn(extra)} ওভারে মোট কতটি বৈধ বল হয়?`,
      `In cricket, how many legal balls are in ${overs}.${extra} overs?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `১ ওভার = ৬ বল; (${toBn(overs)} × ৬) + ${toBn(extra)} = ${toBn(balls)} বল।`,
      `1 over = 6 balls; (${overs} × 6) + ${extra} = ${balls} balls.`
    );
  }

  if (kind === 1) {
    // Cricket boundaries score
    const fours = cryptoRandInt(1, 14);
    const sixes = cryptoRandInt(1, 10);
    const total = fours * 4 + sixes * 6;
    const opts = buildNumericOptions(total, [-6, -4, -2, 2, 4, 6, 8, -8], (n) => `${toBn(n)} রান`, (n) => `${n} runs`);
    return makeQuestion(
      'খেলাধুলা',
      `একজন ব্যাটার ${toBn(fours)}টি চার ও ${toBn(sixes)}টি ছক্কা মারলে বাউন্ডারি থেকে কত রান?`,
      `A batter hits ${fours} fours and ${sixes} sixes. How many runs from boundaries?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `(${toBn(fours)} × ৪) + (${toBn(sixes)} × ৬) = ${toBn(total)} রান।`,
      `(${fours} × 4) + (${sixes} × 6) = ${total} runs.`
    );
  }

  if (kind === 2) {
    // Football league points
    const wins = cryptoRandInt(1, 15);
    const draws = cryptoRandInt(0, 10);
    const losses = cryptoRandInt(0, 8);
    const pts = wins * 3 + draws;
    const opts = buildNumericOptions(pts, [-4, -3, -2, -1, 1, 2, 3, 4], (n) => `${toBn(n)} পয়েন্ট`, (n) => `${n} points`);
    return makeQuestion(
      'খেলাধুলা',
      `ফুটবল লিগে ${toBn(wins)}টি জয়, ${toBn(draws)}টি ড্র ও ${toBn(losses)}টি হারলে মোট পয়েন্ট কত?`,
      `In a football league, how many points for ${wins} wins, ${draws} draws, and ${losses} losses?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `জয়ে ৩ ও ড্রয়ে ১ পয়েন্ট: (${toBn(wins)} × ৩) + ${toBn(draws)} = ${toBn(pts)}।`,
      `3 pts per win, 1 per draw: (${wins} × 3) + ${draws} = ${pts}.`
    );
  }

  if (kind === 3) {
    // Sports team size
    const sport = pickOne(SPORTS_FACTS);
    const opts = buildNumericOptions(
      sport.players,
      [-4, -3, -2, -1, 1, 2, 3, 4],
      (n) => `${toBn(n)} জন`,
      (n) => `${n} players`
    );
    return makeQuestion(
      'খেলাধুলা',
      `${sport.bn} খেলায় প্রতিটি দলে একসাথে মাঠে কতজন খেলোয়াড় থাকে?`,
      `How many players per team are on the field/court at once in ${sport.en}?`,
      opts.options,
      opts.optionsEn,
      opts.correctAnswerIndex,
      `${sport.bn} খেলায় প্রতি দলে একসাথে ${toBn(sport.players)} জন খেলোয়াড় খেলে।`,
      `${sport.en} has ${sport.players} active players per team.`
    );
  }

  if (kind === 4) {
    // FIFA host/winner
    const wc = pickOne(FIFA_HOSTS);
    const askHost = cryptoRandInt(0, 1) === 0;
    const others = FIFA_HOSTS.filter((h) => h.year !== wc.year);
    if (askHost) {
      const built = buildPairOptions(
        { bn: wc.bn, en: wc.en },
        others.map((o) => ({ bn: o.bn, en: o.en }))
      );
      if (!built) return null;
      return makeQuestion(
        'খেলাধুলা',
        `${toBn(wc.year)} সালের ফিফা ফুটবল বিশ্বকাপের আয়োজক দেশ কোনটি ছিল?`,
        `Which country hosted the ${wc.year} FIFA World Cup?`,
        built.options,
        built.optionsEn,
        built.correctAnswerIndex,
        `${toBn(wc.year)} সালের ফিফা বিশ্বকাপ অনুষ্ঠিত হয়েছিল ${wc.bn}-এ।`,
        `The ${wc.year} FIFA World Cup was hosted by ${wc.en}.`
      );
    }
    const built = buildPairOptions(
      { bn: wc.winBn, en: wc.winEn },
      others.filter((o) => o.winBn !== wc.winBn).map((o) => ({ bn: o.winBn, en: o.winEn }))
    );
    if (!built) return null;
    return makeQuestion(
      'খেলাধুলা',
      `${toBn(wc.year)} সালের ফিফা ফুটবল বিশ্বকাপ কোন দল জেতে?`,
      `Which team won the ${wc.year} FIFA World Cup?`,
      built.options,
      built.optionsEn,
      built.correctAnswerIndex,
      `${toBn(wc.year)} সালে ফিফা বিশ্বকাপ শিরোপা জেতে ${wc.winBn}।`,
      `${wc.winEn} won the ${wc.year} FIFA World Cup.`
    );
  }

  // Cricket WC winners
  const cwc = pickOne(CRICKET_WC_WINNERS);
  const distinctOthers = CRICKET_WC_WINNERS.filter((w) => w.bn !== cwc.bn);
  const built = buildPairOptions(
    { bn: cwc.bn, en: cwc.en },
    distinctOthers.map((o) => ({ bn: o.bn, en: o.en }))
  );
  if (!built) return null;
  return makeQuestion(
    'খেলাধুলা',
    `${toBn(cwc.year)} সালের ওয়ানডে ক্রিকেট বিশ্বকাপ চ্যাম্পিয়ন হয়েছিল কোন দল?`,
    `Which team won the ${cwc.year} ODI Cricket World Cup?`,
    built.options,
    built.optionsEn,
    built.correctAnswerIndex,
    `${toBn(cwc.year)} সালের ওয়ানডে ক্রিকেট বিশ্বকাপ জেতে ${cwc.bn}।`,
    `${cwc.en} won the ${cwc.year} ODI Cricket World Cup.`
  );
}

function generateForCategory(cat: Exclude<QuizCategory, 'সব'>): QuizQuestion | null {
  switch (cat) {
    case 'সাধারণ জ্ঞান':
      return generateGeneralKnowledge();
    case 'বাংলাদেশ':
      return generateBangladesh();
    case 'বিজ্ঞান ও প্রযুক্তি':
      return generateScienceTech();
    case 'খেলাধুলা':
      return generateSports();
  }
}

/**
 * Generates fresh, verified, bilingual procedural quiz questions.
 * Guaranteed unique against `excludeSet` and inside the returned batch.
 */
export function generateProceduralQuizBatch(
  category: string,
  count: number,
  excludeSet: Set<string>
): QuizQuestion[] {
  const results: QuizQuestion[] = [];
  const localSeen = new Set<string>();
  const targetCat: QuizCategory =
    category === 'সাধারণ জ্ঞান' ||
    category === 'বাংলাদেশ' ||
    category === 'বিজ্ঞান ও প্রযুক্তি' ||
    category === 'খেলাধুলা'
      ? category
      : 'সব';

  const maxAttempts = count * 40;
  let attempts = 0;

  while (results.length < count && attempts < maxAttempts) {
    attempts++;
    const chosenCat =
      targetCat === 'সব' ? pickOne(SPECIFIC_CATEGORIES) : targetCat;
    const candidate = generateForCategory(chosenCat);
    if (!candidate) continue;

    // Strict option uniqueness check
    if (candidate.options.length !== 4) continue;
    if (new Set(candidate.options.map(normalizeKey)).size < 4) continue;
    if (candidate.correctAnswerIndex < 0 || candidate.correctAnswerIndex > 3) continue;

    const norm = normalizeKey(candidate.question);
    if (excludeSet.has(norm) || localSeen.has(norm)) continue;

    localSeen.add(norm);
    results.push(candidate);
  }

  return results;
}
