export interface VirtualPlayer {
  name: string;
  city: string;
  avatarColor: string;
}

const AVATAR_COLORS = [
  'bg-emerald-600',
  'bg-blue-600',
  'bg-rose-600',
  'bg-amber-600',
  'bg-indigo-600',
  'bg-teal-600',
  'bg-cyan-600',
  'bg-violet-600',
  'bg-orange-600',
  'bg-pink-600',
  'bg-lime-700',
  'bg-sky-600',
  'bg-emerald-700',
  'bg-purple-600',
  'bg-blue-700',
  'bg-fuchsia-700',
  'bg-slate-600',
  'bg-red-600',
];

const BN_FIRST_NAMES = [
  'রাকিব', 'ফাহিম', 'তানভীর', 'রাফি', 'সাকিব', 'মেহেদী', 'আরিফ', 'সাব্বির',
  'নাঈম', 'তাসনিম', 'নুসরাত', 'সাদিয়া', 'ফারহানা', 'জাহিদ', 'মাহমুদ', 'আশিক',
  'শাকিল', 'সিয়াম', 'ইমরান', 'তারেক', 'সাজিদ', 'হাসান', 'রনি', 'কামরুল',
  'মিজান', 'শুভ', 'সুমন', 'রুবেল', 'লিটন', 'সোহেল', 'মামুন', 'জীবন',
  'হৃদয়', 'নাফিস', 'আরাফাত', 'জোবায়ের', 'সাইফুল', 'শফিক', 'রফিক', 'মনির',
  'নজরুল', 'রিয়াদ', 'হাবিব', 'শাহীন', 'আকাশ', 'সাগর', 'তৌহিদ', 'ফারুক',
  'ইয়াসিন', 'রবিউল', 'বাপ্পি', 'পলাশ', 'তপু', 'মাসুদ', 'কবির', 'আলমগীর',
  'নাহিদ', 'শামিম', 'ইসমাইল', 'সালমান', 'রোহান', 'আদনান', 'জয়', 'অপু',
  'পার্থ', 'রিপন', 'বাবুল', 'আক্তার', 'কাজী', 'মুন্না', 'ইকবাল', 'জসীম',
  'রাহাত', 'মৌসুমী', 'শারমিন', 'তানিয়া', 'মিম', 'রুবাইয়া', 'আফসানা', 'মারিয়া',
  'লামিয়া', 'সুমাইয়া', 'ইশরাত', 'জেরিন', 'নীলা', 'প্রিয়া', 'সঞ্জয়', 'অমিত',
  'সৌরভ', 'অভি', 'দীপক', 'বিপ্লব', 'কৌশিক', 'নিলয়', 'জাকির', 'শোয়েব',
];

const BN_LAST_NAMES = [
  'আহমেদ', 'হাসান', 'হোসেন', 'ইসলাম', 'রহমান', 'মাহমুদ', 'খান', 'মিয়া',
  'চৌধুরী', 'সরকার', 'শেখ', 'মোল্লা', 'তালুকদার', 'উদ্দিন', 'করিম', 'হক',
  'মন্ডল', 'বিশ্বাস', 'পাটোয়ারী', 'ভূঁইয়া', 'সিকদার', 'কবির', 'আলম', 'মজুমদার',
  'আক্তার', 'জাহান', 'সুলতানা', 'বেগম', 'রয়', 'দাস', 'পালের', 'সেন',
  'দেওয়ান', 'প্রধান', 'মুন্সী', 'মাতব্বর', 'হায়দার', 'ইকবাল', 'জামান', 'মল্লিক',
  'হাওলাদার', 'মাহাতাব', 'রেজা', 'সাদিক', 'আলী', 'ফরাজী', 'শিকদার', 'আব্বাস',
];

const BN_CITIES = [
  'ঢাকা', 'চট্টগ্রাম', 'সিলেট', 'রাজশাহী', 'খুলনা', 'বরিশাল', 'রংপুর', 'ময়মনসিংহ',
  'কুমিল্লা', 'গাজীপুর', 'নারায়ণগঞ্জ', 'বগুড়া', 'নোয়াখালী', 'ফেনী', 'যশোর', 'দিনাজপুর',
  'টাঙ্গাইল', 'নরসিংদী', 'ব্রাহ্মণবাড়িয়া', 'কক্সবাজার', 'চাঁদপুর', 'লক্ষ্মীপুর', 'হবিগঞ্জ', 'মৌলভীবাজার',
  'সুনামগঞ্জ', 'ফরিদপুর', 'মাদারীপুর', 'মানিকগঞ্জ', 'মুন্সিগঞ্জ', 'গোপালগঞ্জ', 'কিশোরগঞ্জ', 'জামালপুর',
  'শেরপুর', 'নেত্রকোণা', 'সিরাজগঞ্জ', 'পাবনা', 'নাটোর', 'নওগাঁ', 'জয়পুরহাট', 'কুষ্টিয়া',
  'ঝিনাইদহ', 'মাগুরা', 'সাতক্ষীরা', 'বাগেরহাট', 'পটুয়াখালী', 'ভোলা', 'পিরোজপুর', 'কুড়িগ্রাম',
];

const EN_FIRST_NAMES = [
  'rakib', 'fahim', 'tanvir', 'rafi', 'sakib', 'mehedi', 'arif', 'sabbir',
  'naim', 'shuvo', 'imran', 'tarek', 'sajid', 'hasan', 'rony', 'kamrul',
  'mizan', 'ashik', 'shakil', 'siam', 'sumon', 'rubel', 'liton', 'sohel',
  'mamun', 'jibon', 'ridoy', 'nafis', 'arafat', 'saiful', 'shafiq', 'rafiq',
  'monir', 'riyad', 'habib', 'shahin', 'akash', 'sagor', 'touhid', 'faruk',
  'yasin', 'robiul', 'bappi', 'polash', 'topu', 'masud', 'kabir', 'nahid',
  'shamim', 'ismail', 'salman', 'rohan', 'adnan', 'joy', 'opu', 'ripon',
  'munna', 'iqbal', 'jasim', 'rahat', 'farhan', 'nayeem', 'jewel', 'rasel',
  'badhon', 'tusher', 'parvez', 'jubayer', 'shohan', 'biplob', 'sujon', 'emon',
  'shawon', 'arjun', 'amit', 'sourav', 'niloy', 'zakir', 'shoeb', 'sajib',
  'sadia', 'nusrat', 'tasnim', 'farhana', 'mim', 'tania', 'lamia', 'sumaiya',
  'sharmin', 'maria', 'afsana', 'jerin', 'nila', 'priya', 'anika', 'ishrat',
  'azad', 'momin', 'tamim', 'ashraf', 'mahmud', 'jahid', 'kamal', 'nasir',
  'arman', 'babul', 'faisal', 'habibur', 'zihad', 'shaon', 'maruf', 'ashraful',
];

const EN_LAST_NAMES = [
  'ahmed', 'hasan', 'hossain', 'islam', 'rahman', 'mahmud', 'khan', 'mia',
  'chowdhury', 'sarkar', 'sheikh', 'molla', 'uddin', 'karim', 'haque', 'mondol',
  'biswas', 'bhuiyan', 'sikder', 'alam', 'mazumder', 'akter', 'jahan', 'sultana',
  'roy', 'das', 'dewan', 'munshi', 'hayder', 'zaman', 'mollik', 'reza',
  'ali', 'abbas', 'halder', 'paul', 'sen', 'kabir', 'iqbal', 'patwary',
];

const EN_CITY_TAGS = [
  'dhk', 'ctg', 'syl', 'raj', 'khu', 'bar', 'rng', 'mym',
  'com', 'gaz', 'nar', 'bog', 'noa', 'fen', 'jes', 'din',
  'bd', 'pro', 'live', 'op', 'vip', 'max', 'king', 'star',
  'x', 'play', 'zone', 'club', 'bhai', 'boss', 'bro', 'top',
];

const EN_CITIES = [
  'Dhaka', 'Chittagong', 'Sylhet', 'Rajshahi', 'Khulna', 'Barisal', 'Rangpur', 'Mymensingh',
  'Comilla', 'Gazipur', 'Narayanganj', 'Bogra', 'Noakhali', 'Feni', 'Jessore', 'Dinajpur',
  'Tangail', 'Narsingdi', 'Coxs Bazar', 'Chandpur', 'Lakshmipur', 'Habiganj', 'Faridpur', 'Pabna',
  'Sirajganj', 'Kushtia', 'Jhenaidah', 'Satkhira', 'Patuakhali', 'Bhola', 'Natore', 'Naogaon',
];

const USED_NAMES_STORAGE_KEY = '11xbdts_used_opp_names_v1';
const MAX_USED_NAMES_HISTORY = 2000;

function cryptoRandomInt(max: number): number {
  if (max <= 1) return 0;
  try {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const limit = Math.floor(0x100000000 / max) * max;
      const buf = new Uint32Array(1);
      let val = 0;
      do {
        window.crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return val % max;
    }
  } catch {
    // fallback below
  }
  return Math.floor(Math.random() * max);
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[cryptoRandomInt(arr.length)];
}

function maybeCapitalize(word: string): string {
  const mode = cryptoRandomInt(3);
  if (mode === 0) return word.charAt(0).toUpperCase() + word.slice(1);
  if (mode === 1) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function loadUsedNames(bucket: 'bn' | 'en'): Set<string> {
  try {
    const raw = window.localStorage.getItem(USED_NAMES_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    const list = parsed?.[bucket];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveUsedNames(bucket: 'bn' | 'en', set: Set<string>): void {
  try {
    const raw = window.localStorage.getItem(USED_NAMES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const safeObj = parsed && typeof parsed === 'object' ? parsed : {};
    const arr = Array.from(set);
    safeObj[bucket] = arr.slice(-MAX_USED_NAMES_HISTORY);
    window.localStorage.setItem(USED_NAMES_STORAGE_KEY, JSON.stringify(safeObj));
  } catch {
    // ignore storage errors
  }
}

function generateUniqueBangladeshiName(): string {
  const first = pickRandom(BN_FIRST_NAMES);
  const last = pickRandom(BN_LAST_NAMES);
  const pattern = cryptoRandomInt(10);

  if (pattern < 4) {
    return `${first} ${last}`;
  }
  if (pattern < 6) {
    return `মো. ${first} ${last}`;
  }
  if (pattern === 6) {
    const num = 10 + cryptoRandomInt(89);
    const bnDigits = String(num).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
    return `${first} ${last} ${bnDigits}`;
  }
  if (pattern === 7) {
    return `এস.এম. ${first} ${last}`;
  }
  if (pattern === 8) {
    const year = 90 + cryptoRandomInt(17);
    const bnDigits = String(year).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
    return `${first} ${bnDigits}`;
  }
  return `${first}_${100 + cryptoRandomInt(899)}`;
}

function generateUniqueUserHandle(): string {
  const first = pickRandom(EN_FIRST_NAMES);
  const last = pickRandom(EN_LAST_NAMES);
  const cityTag = pickRandom(EN_CITY_TAGS);
  const pattern = cryptoRandomInt(10);

  switch (pattern) {
    case 0:
      return `${maybeCapitalize(first)}_${10 + cryptoRandomInt(990)}`;
    case 1:
      return `${maybeCapitalize(first)}${maybeCapitalize(last).slice(0, 5)}${cryptoRandomInt(99)}`;
    case 2:
      return `${first}.${last}${1 + cryptoRandomInt(98)}`;
    case 3:
      return `${maybeCapitalize(first)}_${cityTag}${1 + cryptoRandomInt(98)}`;
    case 4:
      return `md_${first}${1988 + cryptoRandomInt(20)}`;
    case 5:
      return `${maybeCapitalize(first)}${1990 + cryptoRandomInt(19)}`;
    case 6:
      return `${first}_${last.slice(0, 4)}`;
    case 7:
      return `${maybeCapitalize(first)}_${1000 + cryptoRandomInt(8999)}`;
    case 8:
      return `${first}.${cityTag}_${10 + cryptoRandomInt(89)}`;
    default:
      return `${maybeCapitalize(first)}_${maybeCapitalize(last).slice(0, 1)}${10 + cryptoRandomInt(899)}`;
  }
}

export function pickBangladeshiOpponents(count: number, excludeName?: string): VirtualPlayer[] {
  const used = loadUsedNames('bn');
  const normExclude = (excludeName || '').trim().toLowerCase();
  const picked: VirtualPlayer[] = [];
  const sessionSeen = new Set<string>();

  for (let i = 0; i < count; i++) {
    let candidate = '';
    for (let attempt = 0; attempt < 40; attempt++) {
      const generated = generateUniqueBangladeshiName();
      const key = generated.toLowerCase();
      if (key !== normExclude && !used.has(key) && !sessionSeen.has(key)) {
        candidate = generated;
        break;
      }
    }
    if (!candidate) {
      candidate = `${pickRandom(BN_FIRST_NAMES)} ${pickRandom(BN_LAST_NAMES)} ${100 + cryptoRandomInt(8999)}`;
    }
    const key = candidate.toLowerCase();
    sessionSeen.add(key);
    used.add(key);
    picked.push({
      name: candidate,
      city: pickRandom(BN_CITIES),
      avatarColor: pickRandom(AVATAR_COLORS),
    });
  }

  saveUsedNames('bn', used);
  return picked;
}

export function pickEnglishGamerOpponents(count: number, excludeName?: string): VirtualPlayer[] {
  const used = loadUsedNames('en');
  const normExclude = (excludeName || '').trim().toLowerCase();
  const picked: VirtualPlayer[] = [];
  const sessionSeen = new Set<string>();

  for (let i = 0; i < count; i++) {
    let candidate = '';
    for (let attempt = 0; attempt < 40; attempt++) {
      const generated = generateUniqueUserHandle();
      const key = generated.toLowerCase();
      if (key !== normExclude && !used.has(key) && !sessionSeen.has(key)) {
        candidate = generated;
        break;
      }
    }
    if (!candidate) {
      candidate = `${maybeCapitalize(pickRandom(EN_FIRST_NAMES))}_${10000 + cryptoRandomInt(89999)}`;
    }
    const key = candidate.toLowerCase();
    sessionSeen.add(key);
    used.add(key);
    picked.push({
      name: candidate,
      city: pickRandom(EN_CITIES),
      avatarColor: pickRandom(AVATAR_COLORS),
    });
  }

  saveUsedNames('en', used);
  return picked;
}

export function toEnglishGamerHandle(rawName?: string): string {
  const name = (rawName || '').trim();
  const asciiOnly = name.replace(/[^a-zA-Z0-9_]/g, '');
  if (asciiOnly.length >= 2) {
    if (/\d/.test(asciiOnly)) {
      return asciiOnly.slice(0, 14);
    }
    let hash = 0;
    for (let i = 0; i < asciiOnly.length; i++) {
      hash = (hash * 31 + asciiOnly.charCodeAt(i)) % 90;
    }
    return `${asciiOnly.slice(0, 10)}_${10 + hash}`;
  }
  const fallbackPool = ['Player_24', 'KingBD_07', 'ProGamer_99', 'Tiger_71', 'StarHero_88'];
  let sum = 0;
  for (let i = 0; i < name.length; i++) {
    sum += name.charCodeAt(i);
  }
  return fallbackPool[sum % fallbackPool.length];
}
