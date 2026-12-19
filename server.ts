import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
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
  excludeQuestions: string[]
) {
  const focusTopics = pickRandomSubtopics(category, 4);
  const nonce = crypto.randomBytes(6).toString('hex');
  const difficultyMix =
    crypto.randomInt(0, 2) === 0 ? 'mix of easy and medium' : 'mix of medium and slightly challenging';

  const excludeBlock =
    excludeQuestions.length > 0
      ? `\nDO NOT repeat or closely paraphrase ANY of these already-used questions:\n${excludeQuestions
          .map((q, idx) => `${idx + 1}. ${q}`)
          .join('\n')}\n`
      : '';

  const categoryInstruction =
    category === 'সব'
      ? 'Distribute questions across the 4 categories: সাধারণ জ্ঞান, বাংলাদেশ, বিজ্ঞান ও প্রযুক্তি, খেলাধুলা.'
      : `Every question MUST belong strictly to the category "${category}".`;

  const prompt = [
    `Session nonce: ${nonce} (generate a completely fresh unique set, never clichés).`,
    `Generate exactly ${count} unique, factually verified multiple-choice quiz questions.`,
    categoryInstruction,
    `Difficulty: ${difficultyMix}.`,
    `Prioritize variety from these specific subtopics: ${focusTopics.join(' | ')}.`,
    `Each question must be concise enough to read and answer within 5 seconds!`,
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

  const excludedSet = new Set(excludeQuestions.map(normalizeText).filter(Boolean));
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
app.use(express.json({ limit: '100kb' }));

app.post('/api/quiz/generate', async (req: Request, res: Response) => {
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

  const excludeQuestions = Array.isArray(body.excludeQuestions)
    ? body.excludeQuestions
        .filter((x: unknown): x is string => typeof x === 'string')
        .map((x: string) => x.trim().slice(0, 160))
        .filter(Boolean)
        .slice(-80)
    : [];

  try {
    let questions = await generateQuizBatch(category, count, excludeQuestions);

    // Retry once if filtering left too few questions
    if (questions.length < Math.min(3, count)) {
      const retryQuestions = await generateQuizBatch(category, count, [
        ...excludeQuestions,
        ...questions.map((q) => q.question),
      ]);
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

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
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
