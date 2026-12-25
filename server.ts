import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_CATEGORIES = [
  'সব',
  'সাধারণ জ্ঞান',
  'বাংলাদেশ',
  'বিজ্ঞান ও প্রযুক্তি',
  'খেলাধুলা',
] as const;

type AllowedCategory = (typeof ALLOWED_CATEGORIES)[number];

const SUBTOPICS_BY_CATEGORY: Record<Exclude<AllowedCategory, 'সব'>, string[]> = {
  'সাধারণ জ্ঞান': [
    'world rivers, oceans, and straits',
    'world capitals, flags, and currencies',
    'ancient and modern world history',
    'famous inventions and inventors',
    'Nobel Prize winners and discoveries',
    'world literature and classic authors',
    'UNESCO World Heritage Sites and monuments',
    'United Nations and international organizations',
    'geography, deserts, mountains, and islands',
    'wildlife, national animals, and ecosystems',
    'art, architecture, and classical music',
    'world economics, trade, and famous treaties',
    'space missions and astronomy facts',
    'famous historical leaders and explorers',
    'world languages, calendars, and cultures',
  ],
  'বাংলাদেশ': [
    '1952 Language Movement and martyrs',
    '1971 Liberation War, sectors, and Bir Sreshthos',
    'rivers, haors, beels, and bridges of Bangladesh',
    'districts, divisions, and geographic extremes',
    'Bengali literature, poets, and novelists',
    'Sundarbans, wildlife, and national symbols',
    'constitution, parliament, and administration',
    'archaeological sites like Paharpur, Mainamati, Mahasthangarh',
    'economy, agriculture, garments, and mega projects',
    'folk culture, festivals, Baul music, and heritage',
    'education, universities, and notable scientists of Bangladesh',
    'hills, forests, Coxs Bazar, and islands of Bangladesh',
  ],
  'বিজ্ঞান ও প্রযুক্তি': [
    'human anatomy, organs, and biology',
    'physics laws, electricity, and magnetism',
    'chemistry elements, compounds, and reactions',
    'astronomy, planets, stars, and galaxies',
    'computer science, internet, and cybersecurity',
    'artificial intelligence, robotics, and automation',
    'medical discoveries, vaccines, and vitamins',
    'optics, sound waves, and thermodynamics',
    'genetics, DNA, and microbiology',
    'renewable energy, climate science, and environment',
    'space telescopes, satellites, and rocket science',
    'telecommunications, smartphones, and modern chips',
  ],
  'খেলাধুলা': [
    'Cricket World Cup history and records',
    'Bangladesh cricket milestones and players',
    'FIFA Football World Cup winners and golden boots',
    'Summer and Winter Olympic records and hosts',
    'Tennis Grand Slams and legendary champions',
    'Chess world champions and rules',
    'Badminton, hockey, volleyball, and kabaddi',
    'Athletics, sprinting, marathon, and swimming records',
    'Famous stadiums and sports trophies worldwide',
    'Sports terminology, scoring rules, and team sizes',
    'European football clubs and Champions League',
    'Asian Games, SA Games, and Commonwealth Games',
  ],
};

function pickRandomSubtopics(category: AllowedCategory, count: number): string[] {
  const pool =
    category === 'সব'
      ? Object.entries(SUBTOPICS_BY_CATEGORY).flatMap(([cat, topics]) =>
          topics.map((t) => `${cat}: ${t}`)
        )
      : SUBTOPICS_BY_CATEGORY[category].map((t) => `${category}: ${t}`);

  const copy = pool.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy.slice(0, Math.min(count, copy.length));
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[\s\p{P}]+/gu, ' ').trim();
}

const RECENT_GLOBAL_TTL_MS = 5 * 60_000;
const MAX_RECENT_GLOBAL_PER_CAT = 200;
const recentGlobalQuizByCat = new Map<string, Array<{ text: string; norm: string; ts: number }>>();

function getRecentGlobalQuestions(category: AllowedCategory): string[] {
  const now = Date.now();
  const keys = category === 'সব' ? Array.from(recentGlobalQuizByCat.keys()) : [category];
  const collected: string[] = [];
  for (const key of keys) {
    const entries = recentGlobalQuizByCat.get(key);
    if (!entries) continue;
    const fresh = entries.filter((e) => now - e.ts < RECENT_GLOBAL_TTL_MS);
    recentGlobalQuizByCat.set(key, fresh);
    for (const e of fresh) collected.push(e.text);
  }
  return collected.slice(-120);
}

function recordRecentGlobalQuestions(category: AllowedCategory, questions: Array<{ category: string; question: string }>): void {
  const now = Date.now();
  for (const q of questions) {
    const bucketKey = category === 'সব' ? q.category : category;
    const existing = recentGlobalQuizByCat.get(bucketKey) || [];
    const fresh = existing.filter((e) => now - e.ts < RECENT_GLOBAL_TTL_MS);
    const norm = normalizeText(q.question);
    if (!fresh.some((e) => e.norm === norm)) {
      fresh.push({ text: q.question, norm, ts: now });
    }
    recentGlobalQuizByCat.set(bucketKey, fresh.slice(-MAX_RECENT_GLOBAL_PER_CAT));
  }
}

function sanitizeClientToken(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
}

const QUIZ_BATCH_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      category: {
        type: 'string',
        description:
          'Must be one of: সাধারণ জ্ঞান, বাংলাদেশ, বিজ্ঞান ও প্রযুক্তি, খেলাধুলা',
      },
      question: {
        type: 'string',
        description: 'Clear, unambiguous, factually accurate quiz question in natural Bengali.',
      },
      questionEn: {
        type: 'string',
        description: 'Exact English translation of the question.',
      },
      options: {
        type: 'array',
        items: { type: 'string' },
        description: 'Exactly 4 distinct short answer options in Bengali.',
      },
      optionsEn: {
        type: 'array',
        items: { type: 'string' },
        description: 'Exactly 4 corresponding English translations of options in the same order.',
      },
      correctAnswerIndex: {
        type: 'integer',
        description: 'Zero-based index (0, 1, 2, or 3) of the single unquestionably correct option.',
      },
      explanation: {
        type: 'string',
        description: 'One concise factual sentence in Bengali explaining the correct answer.',
      },
      explanationEn: {
        type: 'string',
        description: 'One concise factual sentence in English explaining the correct answer.',
      },
    },
    required: [
      'category',
      'question',
      'questionEn',
      'options',
      'optionsEn',
      'correctAnswerIndex',
      'explanation',
      'explanationEn',
    ],
  },
};

interface RawGeneratedQuestion {
  category?: unknown;
  question?: unknown;
  questionEn?: unknown;
  options?: unknown;
  optionsEn?: unknown;
  correctAnswerIndex?: unknown;
  explanation?: unknown;
  explanationEn?: unknown;
}

const VALID_SPECIFIC_CATEGORIES = new Set<string>([
  'সাধারণ জ্ঞান',
  'বাংলাদেশ',
  'বিজ্ঞান ও প্রযুক্তি',
  'খেলাধুলা',
]);

async function generateQuizBatch(
  category: AllowedCategory,
  count: number,
  excludeQuestions: string[],
  deviceId = '',
  sessionNonce = ''
) {
  const focusTopics = pickRandomSubtopics(category, 4);
  const nonce = crypto.randomBytes(6).toString('hex');
  const angleSeed = crypto.randomInt(1000, 999999);
  const difficultyMix =
    crypto.randomInt(0, 2) === 0 ? 'mix of easy and medium' : 'mix of medium and slightly challenging';

  const recentGlobal = getRecentGlobalQuestions(category);
  const mergedExclude: string[] = [];
  const seenEx = new Set<string>();
  for (const rawQ of [...recentGlobal, ...excludeQuestions]) {
    const norm = normalizeText(rawQ);
    if (!norm || seenEx.has(norm)) continue;
    seenEx.add(norm);
    mergedExclude.push(rawQ);
  }
  const promptExclude = mergedExclude.slice(-140);

  const excludeBlock =
    promptExclude.length > 0
      ? `\nDO NOT repeat or closely paraphrase ANY of these already-used questions:\n${promptExclude
          .map((q, idx) => `${idx + 1}. ${q}`)
          .join('\n')}\n`
      : '';

  const categoryInstruction =
    category === 'সব'
      ? 'Distribute questions across the 4 categories: সাধারণ জ্ঞান, বাংলাদেশ, বিজ্ঞান ও প্রযুক্তি, খেলাধুলা.'
      : `Every question MUST belong strictly to the category "${category}".`;

  const prompt = [
    `Session nonce: ${nonce} | Device tag: ${deviceId || 'anon'} | Client session: ${sessionNonce || 'fresh'} | Diversity seed: ${angleSeed}.`,
    `Generate exactly ${count} unique, factually verified multiple-choice quiz questions.`,
    `Multiple devices are playing simultaneously — pick obscure-but-fair, distinct angles so this device gets totally different questions from any other concurrent player.`,
    categoryInstruction,
    `Difficulty: ${difficultyMix}.`,
    `Prioritize variety from these specific subtopics: ${focusTopics.join(' | ')}.`,
    `Each question must be concise enough to read and answer within 10 seconds!`,
    `Avoid overly common starter questions (like largest planet Jupiter, Mount Everest location, capital of Bangladesh Dhaka, national bird Magpie-robin, etc.). Pick interesting, fresh, varied facts.`,
    excludeBlock,
    `Return ONLY the JSON array matching the requested schema.`,
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'You are a live bilingual (Bengali and English) quiz host for a fast-paced general knowledge game. Always verify every fact carefully before outputting. Ensure each question has exactly 1 unambiguously correct answer out of 4 distinct short options, with Bengali and English options in matching order. Keep questions and options crisp and quick to read.',
    generation_config: {
      thinking_level: 'minimal',
      seed: crypto.randomInt(1, 2147483647),
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: QUIZ_BATCH_SCHEMA,
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim() || '[]';
  const parsed = JSON.parse(rawText);
  if (!Array.isArray(parsed)) {
    throw new Error('Model returned an invalid quiz format.');
  }

  const excludedSet = new Set(mergedExclude.map(normalizeText).filter(Boolean));
  const seenInBatch = new Set<string>();
  const validQuestions = [];

  for (const item of parsed as RawGeneratedQuestion[]) {
    if (!item || typeof item !== 'object') continue;
    const qText = typeof item.question === 'string' ? item.question.trim() : '';
    const qTextEn = typeof item.questionEn === 'string' ? item.questionEn.trim() : '';
    const expText = typeof item.explanation === 'string' ? item.explanation.trim() : '';
    const expTextEn = typeof item.explanationEn === 'string' ? item.explanationEn.trim() : '';
    const options = Array.isArray(item.options)
      ? item.options.map((o) => (typeof o === 'string' ? o.trim() : '')).filter(Boolean)
      : [];
    const optionsEn = Array.isArray(item.optionsEn)
      ? item.optionsEn.map((o) => (typeof o === 'string' ? o.trim() : '')).filter(Boolean)
      : [];
    const correctIdx =
      typeof item.correctAnswerIndex === 'number' ? Math.trunc(item.correctAnswerIndex) : -1;

    if (!qText || options.length !== 4 || correctIdx < 0 || correctIdx > 3 || !expText) {
      continue;
    }

    // Ensure 4 distinct Bengali options
    if (new Set(options.map(normalizeText)).size < 4) {
      continue;
    }

    const normQ = normalizeText(qText);
    if (!normQ || excludedSet.has(normQ) || seenInBatch.has(normQ)) {
      continue;
    }
    seenInBatch.add(normQ);

    const rawCategory = typeof item.category === 'string' ? item.category.trim() : '';
    const finalCategory =
      category !== 'সব'
        ? category
        : VALID_SPECIFIC_CATEGORIES.has(rawCategory)
          ? rawCategory
          : 'সাধারণ জ্ঞান';

    validQuestions.push({
      id: Date.now() + crypto.randomInt(1000, 999999) + validQuestions.length,
      category: finalCategory,
      question: qText,
      questionEn: qTextEn || qText,
      options,
      optionsEn: optionsEn.length === 4 ? optionsEn : options,
      correctAnswerIndex: correctIdx,
      explanation: expText,
      explanationEn: expTextEn || expText,
      reward: 10,
      penalty: 5,
    });
  }

  return validQuestions;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-XSS-Protection', '0');
  next();
});

app.use(express.json({ limit: '64kb' }));

const MAX_RATE_BUCKETS = 5000;
const RATE_CLEANUP_INTERVAL_MS = 5 * 60_000;
const rateBuckets = new Map<string, number[]>();
const recentNotifyDedup = new Map<string, { ts: number; ttlMs: number }>();
const inFlightNotifyKeys = new Set<string>();

const RATE_WINDOW_MS = 60_000;
const QUIZ_MAX_PER_IP = 15;
const QUIZ_MAX_GLOBAL = 120;
const NOTIFY_MAX_PER_IP = 1000;
const NOTIFY_MAX_GLOBAL = 5000;
const NOTIFY_DEDUP_MS = 10_000;
const NOTIFY_EVENT_ID_DEDUP_MS = 60_000;
const TEST_MAX_PER_WINDOW = 6;

function getClientIp(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim().slice(0, 64);
  }
  return (req.ip || 'unknown').slice(0, 64);
}

function checkRateLimit(key: string, maxRequests: number, windowMs = RATE_WINDOW_MS): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  const hits = existing ? existing.filter((ts) => now - ts < windowMs) : [];
  if (hits.length >= maxRequests) {
    rateBuckets.set(key, hits);
    return false;
  }
  if (!existing && rateBuckets.size >= MAX_RATE_BUCKETS) {
    const oldestKey = rateBuckets.keys().next().value;
    if (oldestKey !== undefined) rateBuckets.delete(oldestKey);
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return true;
}

function hasRecentSuccessfulNotify(fingerprint: string): boolean {
  const now = Date.now();
  const entry = recentNotifyDedup.get(fingerprint);
  if (!entry) return false;
  if (now - entry.ts < entry.ttlMs) {
    return true;
  }
  recentNotifyDedup.delete(fingerprint);
  return false;
}

function recordSuccessfulNotify(fingerprint: string, ttlMs: number): void {
  const now = Date.now();
  if (recentNotifyDedup.size >= 2000) {
    const oldestKey = recentNotifyDedup.keys().next().value;
    if (oldestKey !== undefined) recentNotifyDedup.delete(oldestKey);
  }
  recentNotifyDedup.set(fingerprint, { ts: now, ttlMs });
}

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [k, hits] of rateBuckets.entries()) {
    const fresh = hits.filter((ts) => now - ts < RATE_WINDOW_MS);
    if (fresh.length === 0) rateBuckets.delete(k);
    else rateBuckets.set(k, fresh);
  }
  for (const [k, entry] of recentNotifyDedup.entries()) {
    if (now - entry.ts >= entry.ttlMs) recentNotifyDedup.delete(k);
  }
}, RATE_CLEANUP_INTERVAL_MS);
cleanupTimer.unref?.();

app.post('/api/quiz/generate', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (
    !checkRateLimit(`quiz:${ip}`, QUIZ_MAX_PER_IP) ||
    !checkRateLimit('quiz:__global__', QUIZ_MAX_GLOBAL)
  ) {
    res.status(429).json({
      error: 'Too many quiz requests right now. Please wait a moment and try again.',
      code: 'RATE_LIMITED',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Live quiz service is not configured yet (missing API key in Settings > Secrets).',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const rawCategory = typeof body.category === 'string' ? body.category.trim() : 'সব';
  const category: AllowedCategory = (ALLOWED_CATEGORIES as readonly string[]).includes(rawCategory)
    ? (rawCategory as AllowedCategory)
    : 'সব';

  const rawCount = Number(body.count);
  const count = Number.isFinite(rawCount) ? Math.min(10, Math.max(3, Math.trunc(rawCount))) : 6;

  const deviceId = sanitizeClientToken(body.deviceId);
  const sessionNonce = sanitizeClientToken(body.sessionNonce);

  const excludeQuestions = Array.isArray(body.excludeQuestions)
    ? body.excludeQuestions
        .filter((x: unknown): x is string => typeof x === 'string')
        .map((x: string) => x.trim().slice(0, 160))
        .filter(Boolean)
        .slice(-120)
    : [];

  try {
    let questions = await generateQuizBatch(category, count, excludeQuestions, deviceId, sessionNonce);

    // Retry once if filtering left too few questions
    if (questions.length < Math.min(3, count)) {
      const retryQuestions = await generateQuizBatch(
        category,
        count,
        [...excludeQuestions, ...questions.map((q) => q.question)],
        deviceId,
        sessionNonce
      );
      const existingNorms = new Set(questions.map((q) => normalizeText(q.question)));
      for (const rq of retryQuestions) {
        if (!existingNorms.has(normalizeText(rq.question))) {
          questions.push(rq);
          existingNorms.add(normalizeText(rq.question));
        }
      }
    }

    if (questions.length === 0) {
      res.status(502).json({
        error: 'Could not generate fresh quiz questions right now. Please try again.',
        code: 'EMPTY_BATCH',
      });
      return;
    }

    recordRecentGlobalQuestions(category, questions);

    res.json({
      questions,
      source: 'live',
      batchId: crypto.randomUUID(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    console.error('[quiz/generate] error:', message);
    const lower = message.toLowerCase();
    if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
      res.status(429).json({
        error: 'Live question quota reached temporarily. Please try again shortly.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    if (lower.includes('api_key') || lower.includes('403') || lower.includes('permission_denied')) {
      res.status(403).json({
        error: 'API key error. Please check your Gemini API key in Settings > Secrets.',
        code: 'INVALID_API_KEY',
      });
      return;
    }
    res.status(502).json({
      error: 'Failed to load live quiz questions. Please try again.',
      code: 'UPSTREAM_ERROR',
    });
  }
});

// --- Automatic Admin Alerts (Telegram Bot + ntfy) ---
const ADMIN_NOTIFY_EMAIL = 'zubayer6404@gmail.com';

function readFirebaseWebApiKey(): string {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: unknown };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

function safeClip(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\x00-\x1F\x7F]+/g, ' ').trim().slice(0, maxLen);
}

function safeNtfyServerUrl(raw?: string): string {
  const fallback = 'https://ntfy.sh';
  const candidate = (raw || '').trim();
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return fallback;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return fallback;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

interface ChannelSendResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

const TELEGRAM_TOKEN_REGEX = /^[0-9]{5,15}:[A-Za-z0-9_-]{20,100}$/;
const TELEGRAM_CHAT_ID_REGEX = /^-?[0-9]{3,32}$|^@[a-zA-Z0-9_]{4,64}$/;

interface RuntimeTelegramConfig {
  token: string;
  chatId: string;
  enabled: boolean;
}

// Held strictly in server memory (never written to disk, never exposed publicly).
// Valid env vars (TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID) take precedence,
// with automatic fallback to runtimeTelegramConfig if env vars are missing, malformed, or rejected.
let runtimeTelegramConfig: RuntimeTelegramConfig | null = null;
let lastTelegramError: string | null = null;
let lastTelegramOkAt: string | null = null;

function cleanSecretEnvValue(raw?: string): string {
  return (raw || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\u00A0]+/g, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

function getEnvTelegramConfig(): {
  token: string;
  chatId: string;
  present: boolean;
  valid: boolean;
} {
  const token = cleanSecretEnvValue(process.env.TELEGRAM_BOT_TOKEN);
  const chatId = cleanSecretEnvValue(process.env.TELEGRAM_CHAT_ID);
  const present = Boolean(token || chatId);
  const valid =
    Boolean(token && chatId) &&
    TELEGRAM_TOKEN_REGEX.test(token) &&
    TELEGRAM_CHAT_ID_REGEX.test(chatId);
  return { token, chatId, present, valid };
}

function getRuntimeTelegramConfig(): { token: string; chatId: string } | null {
  if (
    runtimeTelegramConfig &&
    runtimeTelegramConfig.enabled &&
    TELEGRAM_TOKEN_REGEX.test(runtimeTelegramConfig.token) &&
    TELEGRAM_CHAT_ID_REGEX.test(runtimeTelegramConfig.chatId)
  ) {
    return {
      token: runtimeTelegramConfig.token,
      chatId: runtimeTelegramConfig.chatId,
    };
  }
  return null;
}

function getEffectiveTelegramConfig(): {
  token: string;
  chatId: string;
  source: 'env' | 'runtime';
} | null {
  const envCfg = getEnvTelegramConfig();
  if (envCfg.valid) {
    return { token: envCfg.token, chatId: envCfg.chatId, source: 'env' };
  }
  const rtCfg = getRuntimeTelegramConfig();
  if (rtCfg) {
    return { token: rtCfg.token, chatId: rtCfg.chatId, source: 'runtime' };
  }
  return null;
}

async function postTelegramMessage(
  token: string,
  chatId: string,
  text: string
): Promise<{ ok: boolean; status?: number; error?: string }> {
  try {
    const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      return { ok: false, status: resp.status, error: `Telegram error (${resp.status})` };
    }
    return { ok: true };
  } catch (err) {
    console.warn(
      '[notify/telegram] connection error:',
      err instanceof Error ? err.message : 'unknown'
    );
    return { ok: false, error: 'Telegram সংযোগ ব্যর্থ হয়েছে' };
  }
}

async function sendTelegramAlert(text: string): Promise<ChannelSendResult> {
  const cfg = getEffectiveTelegramConfig();
  if (!cfg) {
    lastTelegramError = getEnvTelegramConfig().present
      ? 'env_format_invalid'
      : 'not_configured';
    return { ok: false, skipped: true, error: 'TELEGRAM_BOT_TOKEN বা TELEGRAM_CHAT_ID সেট করা হয়নি' };
  }
  const primary = await postTelegramMessage(cfg.token, cfg.chatId, text);
  if (primary.ok) {
    lastTelegramError = null;
    lastTelegramOkAt = new Date().toISOString();
    return { ok: true };
  }

  console.warn(
    `[notify/telegram] sendMessage (${cfg.source}) failed: ${primary.error || 'unknown'}`
  );

  // If env credentials failed (e.g. typo/wrong chatId/old bot) and a different valid runtime config exists, retry once with it.
  if (cfg.source === 'env') {
    const rtCfg = getRuntimeTelegramConfig();
    if (rtCfg && (rtCfg.token !== cfg.token || rtCfg.chatId !== cfg.chatId)) {
      const retry = await postTelegramMessage(rtCfg.token, rtCfg.chatId, text);
      if (retry.ok) {
        lastTelegramError = null;
        lastTelegramOkAt = new Date().toISOString();
        return { ok: true };
      }
      lastTelegramError = retry.status ? `http_${retry.status}` : 'network_error';
      return { ok: false, error: retry.error || 'Telegram সংযোগ ব্যর্থ হয়েছে' };
    }
  }

  lastTelegramError = primary.status ? `http_${primary.status}` : 'network_error';
  return { ok: false, error: primary.error || 'Telegram সংযোগ ব্যর্থ হয়েছে' };
}

interface NtfyOverrideConfig {
  topic?: string;
  server?: string;
  accessToken?: string;
}

async function sendNtfyAlert(
  title: string,
  text: string,
  priority: 'default' | 'high' | 'urgent' = 'high',
  tags: string[] = ['bell'],
  override?: NtfyOverrideConfig
): Promise<ChannelSendResult> {
  const topic = ((override?.topic ?? process.env.NTFY_TOPIC) || '').trim();
  if (!topic || !/^[a-zA-Z0-9_-]{3,128}$/.test(topic)) {
    return { ok: false, skipped: true, error: 'গোপন ntfy টপিক নাম সেট করা হয়নি' };
  }
  const baseUrl = safeNtfyServerUrl(override?.server ?? process.env.NTFY_SERVER);
  const rawToken = ((override?.accessToken ?? process.env.NTFY_TOKEN) || '')
    .replace(/[\r\n\x00-\x1F\x7F]+/g, '')
    .trim()
    .slice(0, 200);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'text/plain; charset=utf-8',
      Title: title.replace(/[^\x20-\x7E]/g, '').trim() || 'Admin Alert',
      Priority: priority,
      Tags: tags.join(','),
    };
    if (rawToken) {
      headers.Authorization = `Bearer ${rawToken}`;
    }
    const resp = await fetch(`${baseUrl}/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers,
      body: text,
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      if (resp.status === 429) {
        return {
          ok: false,
          error: 'ntfy 429 লিমিট — Access Token (tk_...) যোগ করুন।',
        };
      }
      return { ok: false, error: `ntfy error (${resp.status})` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'ntfy সংযোগ ব্যর্থ হয়েছে' };
  }
}

async function verifyAdminBearerToken(req: Request): Promise<boolean> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 20) return false;
  const apiKey = readFirebaseWebApiKey();
  if (!apiKey) return false;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!resp.ok) return false;
    const data = (await resp.json()) as {
      users?: { email?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    return (
      !!user &&
      typeof user.email === 'string' &&
      user.email.toLowerCase() === ADMIN_NOTIFY_EMAIL &&
      user.emailVerified === true
    );
  } catch {
    return false;
  }
}

app.get('/api/notify/status', (_req: Request, res: Response) => {
  const envCfg = getEnvTelegramConfig();
  const effective = getEffectiveTelegramConfig();
  const rawTopic = cleanSecretEnvValue(process.env.NTFY_TOPIC);
  const ntfyConfigured = Boolean(rawTopic && /^[a-zA-Z0-9_-]{3,128}$/.test(rawTopic));
  res.json({
    telegramConfigured: Boolean(effective),
    telegramSource: effective ? effective.source : 'none',
    telegramEnvPresent: envCfg.present,
    telegramEnvFormatValid: envCfg.valid,
    lastTelegramError,
    lastTelegramOkAt,
    ntfyConfigured,
  });
});

app.post('/api/notify/telegram-config', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`tg-cfg:${ip}`, 30)) {
    res.status(429).json({ ok: false, error: 'অনেকবার চেষ্টা করা হয়েছে। একটু পর আবার চেষ্টা করুন।' });
    return;
  }
  const isAdmin = await verifyAdminBearerToken(req);
  if (!isAdmin) {
    res.status(403).json({ ok: false, error: 'শুধুমাত্র অনুমোদিত অ্যাডমিন টেলিগ্রাম সেটিংস আপডেট করতে পারবেন।' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const token = typeof body.token === 'string' ? cleanSecretEnvValue(body.token).slice(0, 128) : '';
  const chatId =
    typeof body.chatId === 'string' ? cleanSecretEnvValue(body.chatId).slice(0, 64) : '';
  const enabled = body.enabled !== false;

  if (!token || !chatId) {
    runtimeTelegramConfig = null;
    res.json({ ok: true, telegramConfigured: Boolean(getEffectiveTelegramConfig()) });
    return;
  }

  if (!TELEGRAM_TOKEN_REGEX.test(token) || !TELEGRAM_CHAT_ID_REGEX.test(chatId)) {
    res.status(400).json({ ok: false, error: 'বট টোকেন বা চ্যাট আইডির ফরম্যাট সঠিক নয়।' });
    return;
  }

  runtimeTelegramConfig = { token, chatId, enabled };
  lastTelegramError = null;
  res.json({
    ok: true,
    telegramConfigured: Boolean(getEffectiveTelegramConfig()),
  });
});

app.post('/api/notify', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (
    !checkRateLimit(`notify:${ip}`, NOTIFY_MAX_PER_IP) ||
    !checkRateLimit('notify:__global__', NOTIFY_MAX_GLOBAL)
  ) {
    res.status(429).json({ ok: false, error: 'Too many requests' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const siteName = safeClip(body.siteName, 40) || '11xbdts';
  const channels = body.channels && typeof body.channels === 'object' ? body.channels : {};
  const wantTelegram = channels.telegram !== false;
  const wantNtfy = channels.ntfy !== false;
  const ev = body.event && typeof body.event === 'object' ? body.event : {};
  const type = safeClip(ev.type, 20).toUpperCase();
  const eventId = safeClip(ev.eventId, 80);

  const username = safeClip(ev.username, 64) || 'অজানা';
  const phone = safeClip(ev.phone, 32);
  const method = safeClip(ev.method, 32);
  const senderPhone = safeClip(ev.senderPhone, 32);
  const receiverPhone = safeClip(ev.receiverPhone, 32);
  const trxId = safeClip(ev.trxId, 64);
  const referralCode = safeClip(ev.referralCode, 32);
  const desiredCode = safeClip(ev.desiredCode, 32);
  const message = safeClip(ev.message, 400);
  const rawAmount = Number(ev.amount);
  const amountText = Number.isFinite(rawAmount) && rawAmount >= 0 ? `৳${rawAmount.toFixed(0)}` : '';
  const timeText = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' });

  let titleAscii = `[${siteName}] Alert`;
  let bodyLines: string[] = [];
  let tags: string[] = ['bell'];
  let priority: 'default' | 'high' | 'urgent' = 'high';

  if (type === 'DEPOSIT') {
    titleAscii = `[${siteName}] New Deposit ${amountText.replace(/৳/g, 'BDT ')}`.trim();
    tags = ['moneybag', 'arrow_down'];
    bodyLines = [
      `💰 নতুন ডিপোজিট রিকোয়েস্ট (${siteName})`,
      `ইউজার: ${username}`,
      ...(amountText ? [`পরিমাণ: ${amountText}`] : []),
      ...(method ? [`মাধ্যম: ${method}`] : []),
      ...(senderPhone ? [`প্রেরক নম্বর: ${senderPhone}`] : []),
      ...(trxId ? [`TrxID: ${trxId}`] : ['TrxID: দেওয়া হয়নি']),
      `সময়: ${timeText}`,
      `👉 অ্যাডমিন প্যানেল থেকে যাচাই করে অ্যাপ্রুভ করুন।`,
    ];
  } else if (type === 'WITHDRAW') {
    titleAscii = `[${siteName}] New Withdraw ${amountText.replace(/৳/g, 'BDT ')}`.trim();
    tags = ['warning', 'money_with_wings'];
    priority = 'urgent';
    bodyLines = [
      `💸 নতুন উইথড্র আবেদন (${siteName})`,
      `ইউজার: ${username}`,
      ...(amountText ? [`পরিমাণ: ${amountText}`] : []),
      ...(method ? [`মাধ্যম: ${method}`] : []),
      ...(receiverPhone ? [`রিসিভার নম্বর: ${receiverPhone}`] : []),
      `সময়: ${timeText}`,
      `👉 অ্যাডমিন প্যানেল থেকে পেমেন্ট সম্পন্ন করুন।`,
    ];
  } else if (type === 'REGISTER') {
    titleAscii = `[${siteName}] New User Registered`;
    tags = ['tada', 'bust_in_silhouette'];
    priority = 'default';
    bodyLines = [
      `🆕 নতুন ইউজার রেজিস্ট্রেশন (${siteName})`,
      `ইউজারনেম: ${username}`,
      ...(phone ? [`মোবাইল: ${phone}`] : []),
      ...(referralCode ? [`রেফারেল কোড: ${referralCode}`] : []),
      ...(amountText && rawAmount > 0 ? [`সাইনআপ বোনাস: ${amountText}`] : []),
      `সময়: ${timeText}`,
    ];
  } else if (type === 'SUPPORT') {
    titleAscii = `[${siteName}] New Support Message`;
    tags = ['speech_balloon'];
    bodyLines = [
      `💬 নতুন সাপোর্ট মেসেজ (${siteName})`,
      `ইউজার: ${username}`,
      ...(phone ? [`মোবাইল: ${phone}`] : []),
      ...(message ? [`বার্তা: ${message}`] : []),
      `সময়: ${timeText}`,
    ];
  } else if (type === 'AFFILIATE') {
    titleAscii = `[${siteName}] New Affiliate Application`;
    tags = ['handshake', 'sparkles'];
    bodyLines = [
      `🤝 নতুন এফিলিয়েট/রেফারেল আবেদন (${siteName})`,
      `নাম: ${username}`,
      ...(phone ? [`মোবাইল: ${phone}`] : []),
      ...(desiredCode ? [`পছন্দের কোড: ${desiredCode}`] : []),
      ...(message ? [`তথ্য: ${message}`] : []),
      `সময়: ${timeText}`,
      `👉 অ্যাডমিন প্যানেল থেকে আবেদন যাচাই করুন।`,
    ];
  } else {
    res.status(400).json({ ok: false, error: 'Invalid event type' });
    return;
  }

  const baseDedupKey = eventId
    ? `${type}:id:${eventId}`
    : `${type}:${username}:${phone}:${senderPhone}:${receiverPhone}:${amountText}:${method}:${trxId}:${desiredCode}:${message.slice(0, 60)}`;
  const dedupTtlMs = eventId ? NOTIFY_EVENT_ID_DEDUP_MS : NOTIFY_DEDUP_MS;
  const tgKey = `tg:${baseDedupKey}`;
  const ntfyKey = `ntfy:${baseDedupKey}`;

  const tgAlreadySent = wantTelegram && hasRecentSuccessfulNotify(tgKey);
  const tgInFlight = wantTelegram && inFlightNotifyKeys.has(tgKey);
  const ntfyAlreadySent = wantNtfy && hasRecentSuccessfulNotify(ntfyKey);
  const ntfyInFlight = wantNtfy && inFlightNotifyKeys.has(ntfyKey);

  const shouldSendTg = wantTelegram && !tgAlreadySent && !tgInFlight;
  const shouldSendNtfy = wantNtfy && !ntfyAlreadySent && !ntfyInFlight;

  if (!shouldSendTg && !shouldSendNtfy) {
    res.json({ ok: true, deduplicated: true });
    return;
  }

  if (shouldSendTg) inFlightNotifyKeys.add(tgKey);
  if (shouldSendNtfy) inFlightNotifyKeys.add(ntfyKey);
  try {
    const finalMessage = bodyLines.join('\n');

    const [telegram, ntfy] = await Promise.all([
      shouldSendTg
        ? sendTelegramAlert(finalMessage)
        : Promise.resolve(
            tgAlreadySent
              ? ({ ok: true } as ChannelSendResult)
              : ({ ok: false, skipped: true } as ChannelSendResult)
          ),
      shouldSendNtfy
        ? sendNtfyAlert(titleAscii, finalMessage, priority, tags)
        : Promise.resolve(
            ntfyAlreadySent
              ? ({ ok: true } as ChannelSendResult)
              : ({ ok: false, skipped: true } as ChannelSendResult)
          ),
    ]);

    if (shouldSendTg && telegram.ok) {
      recordSuccessfulNotify(tgKey, dedupTtlMs);
    }
    if (shouldSendNtfy && ntfy.ok) {
      recordSuccessfulNotify(ntfyKey, dedupTtlMs);
    }

    const anyOk = telegram.ok || ntfy.ok;
    console.log(
      `[notify] type=${type} tg=${telegram.ok ? (tgAlreadySent ? 'dedup' : 'ok') : telegram.skipped ? 'skip' : telegram.error || 'err'} ntfy=${ntfy.ok ? (ntfyAlreadySent ? 'dedup' : 'ok') : ntfy.skipped ? 'skip' : ntfy.error || 'err'}`
    );

    res.json({
      ok: anyOk,
      telegram,
      ntfy,
    });
  } finally {
    if (shouldSendTg) inFlightNotifyKeys.delete(tgKey);
    if (shouldSendNtfy) inFlightNotifyKeys.delete(ntfyKey);
  }
});

app.post('/api/notify/test', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`notify-test:${ip}`, TEST_MAX_PER_WINDOW)) {
    res.status(429).json({ ok: false, error: 'অনেকবার চেষ্টা করা হয়েছে। ১ মিনিট পর আবার চেষ্টা করুন।' });
    return;
  }
  const isAdmin = await verifyAdminBearerToken(req);
  if (!isAdmin) {
    res.status(403).json({ ok: false, error: 'শুধুমাত্র অনুমোদিত অ্যাডমিন টেস্ট নোটিফিকেশন পাঠাতে পারবেন।' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const channel = safeClip(body.channel, 16).toLowerCase();
  const ntfyBody = body.ntfy && typeof body.ntfy === 'object' ? body.ntfy : null;
  const ntfyOverride: NtfyOverrideConfig | undefined =
    ntfyBody && typeof ntfyBody.topic === 'string' && ntfyBody.topic.trim()
      ? {
          topic: safeClip(ntfyBody.topic, 128),
          server: typeof ntfyBody.server === 'string' ? safeClip(ntfyBody.server, 200) : undefined,
          accessToken:
            typeof ntfyBody.accessToken === 'string'
              ? safeClip(ntfyBody.accessToken, 200)
              : undefined,
        }
      : undefined;

  const timeText = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' });
  const text = `✅ টেস্ট নোটিফিকেশন সফল!\nআপনার ওয়েবসাইটের ডিপোজিট, উইথড্র, রেজিস্ট্রেশন ও সাপোর্ট অ্যালার্ট এখন সক্রিয় আছে।\nসময়: ${timeText}`;

  const [telegram, ntfy] = await Promise.all([
    channel === 'ntfy'
      ? Promise.resolve({ ok: false, skipped: true } as ChannelSendResult)
      : sendTelegramAlert(text),
    channel === 'telegram'
      ? Promise.resolve({ ok: false, skipped: true } as ChannelSendResult)
      : sendNtfyAlert(
          'Admin Notification Test OK',
          text,
          'high',
          ['white_check_mark', 'bell'],
          ntfyOverride
        ),
  ]);

  res.json({
    ok: channel === 'ntfy' ? ntfy.ok : channel === 'telegram' ? telegram.ok : telegram.ok || ntfy.ok,
    telegram,
    ntfy,
  });
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      plugins: [
        {
          name: 'disable-preview-hmr-websocket',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs') || id.includes('/@vite/client')) {
              return code.replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled in middleware preview mode */'
              );
            }
            return undefined;
          },
        },
      ],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
        etag: true,
      })
    );
    app.use(
      express.static(distPath, {
        maxAge: '1h',
        etag: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
