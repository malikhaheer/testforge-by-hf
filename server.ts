import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const UPLOAD_ROOT = path.resolve(__dirname, '.project-uploads');
fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

const SAFE_ID_RE = /^[a-zA-Z0-9_\-]{6,64}$/;

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const EXT_BY_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/markdown': '.md',
  'text/csv': '.csv',
  'application/json': '.json',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

function assertSafeId(value: string): boolean {
  return typeof value === 'string' && SAFE_ID_RE.test(value);
}

function resolveProjectDir(projectId: string): string {
  if (!assertSafeId(projectId)) {
    throw new Error('Invalid project identifier.');
  }
  const resolved = path.resolve(UPLOAD_ROOT, projectId);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  return resolved;
}

function findMaterialFile(projectId: string, materialId: string): { filePath: string; mimeType: string } | null {
  if (!assertSafeId(projectId) || !assertSafeId(materialId)) return null;
  const projectDir = resolveProjectDir(projectId);
  if (!fs.existsSync(projectDir)) return null;

  const entries = fs.readdirSync(projectDir);
  const match = entries.find((entry) => entry.startsWith(`${materialId}.`));
  if (!match) return null;

  const fullPath = path.resolve(projectDir, match);
  if (!fullPath.startsWith(projectDir + path.sep)) return null;

  const ext = path.extname(match).toLowerCase();
  const mime =
    ext === '.pdf'
      ? 'application/pdf'
      : ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp'
            ? 'image/webp'
            : ext === '.md'
              ? 'text/markdown'
              : ext === '.csv'
                ? 'text/csv'
                : ext === '.json'
                  ? 'application/json'
                  : 'text/plain';

  return { filePath: fullPath, mimeType: mime };
}

function removeMaterialFiles(projectId: string, materialId: string): void {
  const found = findMaterialFile(projectId, materialId);
  if (found && fs.existsSync(found.filePath)) {
    fs.unlinkSync(found.filePath);
  }
}

function removeProjectFolder(projectId: string): void {
  const projectDir = resolveProjectDir(projectId);
  if (fs.existsSync(projectDir)) {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
}

// Disk-streaming upload for Project Materials & Studio PDFs (up to 100 MB per file!)
const projectDiskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const tmpDir = path.resolve(os.tmpdir(), 'testforge-uploads');
    fs.mkdirSync(tmpDir, { recursive: true });
    cb(null, tmpDir);
  },
  filename: (_req, file, cb) => {
    const ext = EXT_BY_MIME[file.mimetype] || '.bin';
    cb(null, `tf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});

// Disk-streaming upload for quick standalone Studio (2 files, up to 24 MB each)
const studioUpload = multer({
  storage: projectDiskStorage,
  limits: {
    fileSize: 24 * 1024 * 1024,
    files: 2,
    fieldSize: 512 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file format (${file.mimetype}). Upload PDF, PNG, JPG, WEBP, TXT, or MD.`));
    }
  },
});

const projectUpload = multer({
  storage: projectDiskStorage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100 MB per file
    files: 1,
    fieldSize: 512 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file format (${file.mimetype}). Upload PDF, PNG, JPG, WEBP, TXT, or MD.`));
    }
  },
});

// ---- Zod Schemas ----
const GeneratedQuestionSchema = z.object({
  prompt: z.string().min(4).max(1200),
  options: z.array(z.string().min(1).max(400)).length(4),
  questionType: z.enum(['single', 'multi']).optional().default('single'),
  correctIndex: z.number().int().min(0).max(3).optional(),
  correctIndices: z.array(z.number().int().min(0).max(3)).min(1).max(4).optional(),
  explanation: z.string().max(900).optional().default(''),
  topic: z.string().max(80).optional().default('General'),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional().default('medium'),
  origin: z.enum(['extracted', 'generated']).optional().default('generated'),
});

const GeneratedQuizSchema = z.object({
  title: z.string().min(2).max(140),
  subject: z.string().min(1).max(80),
  description: z.string().max(500).optional().default(''),
  questions: z.array(GeneratedQuestionSchema).min(1).max(80),
});

const MaterialIndexSchema = z.object({
  chapters: z.array(z.string().max(120)).max(40).optional().default([]),
  summary: z.string().max(4000).optional().default(''),
  keyPoints: z.array(z.string().max(240)).max(25).optional().default([]),
  extractedQuestions: z.array(GeneratedQuestionSchema).max(60).optional().default([]),
});

const StudioMetaSchema = z.object({
  mode: z.enum(['extract_and_generate', 'extract_only', 'generate_from_book']).default('extract_and_generate'),
  questionCount: z.coerce.number().int().min(1).max(60).default(12),
  multiCount: z.coerce.number().int().min(0).max(30).default(0),
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('mixed'),
  rawText: z.string().max(120000).optional().default(''),
  titleHint: z.string().max(140).optional().default(''),
  subjectHint: z.string().max(80).optional().default(''),
});

const ProjectGenerateSchema = z.object({
  projectName: z.string().min(1).max(120),
  subject: z.string().min(1).max(80),
  scopeMode: z.enum(['full_mock', 'portion', 'important_mcqs']).default('full_mock'),
  portionText: z.string().max(600).optional().default(''),
  singleCount: z.coerce.number().int().min(0).max(70).default(15),
  multiCount: z.coerce.number().int().min(0).max(40).default(5),
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('mixed'),
  patternNotes: z.string().max(600).optional().default(''),
  titleHint: z.string().max(140).optional().default(''),
  materials: z
    .array(
      z.object({
        id: z.string().min(6).max(64),
        fileName: z.string().max(180),
        category: z.enum(['book', 'assignment', 'model_paper', 'past_paper', 'notes']),
        chapters: z.array(z.string().max(120)).max(40).optional().default([]),
        summary: z.string().max(4000).optional().default(''),
        keyPoints: z.array(z.string().max(240)).max(25).optional().default([]),
        extractedQuestions: z.array(z.record(z.string(), z.unknown())).max(60).optional().default([]),
      })
    )
    .min(1)
    .max(30),
});

// ---- JSON Schemas for Gemini Structured Output ----
const QUIZ_QUESTION_JSON_ITEM = {
  type: 'object',
  properties: {
    prompt: { type: 'string', description: 'Clear, unambiguous question stem.' },
    options: {
      type: 'array',
      items: { type: 'string' },
      description: 'Exactly 4 distinct answer choices with NO leading A)/B)/C)/D) prefix.',
    },
    questionType: {
      type: 'string',
      enum: ['single', 'multi'],
      description: '"single" for exactly 1 correct option; "multi" when 2, 3, or 4 options are correct.',
    },
    correctIndex: {
      type: 'integer',
      description: 'Zero-based index (0-3) of the first correct option.',
    },
    correctIndices: {
      type: 'array',
      items: { type: 'integer' },
      description: 'Sorted zero-based indices of ALL correct options. Length 1 for "single", length 2-4 for "multi".',
    },
    explanation: {
      type: 'string',
      description: 'Concise, accurate explanation of why the correct option(s) are right.',
    },
    topic: {
      type: 'string',
      description: 'Chapter, section, or concept label (2-4 words).',
    },
    difficulty: {
      type: 'string',
      enum: ['easy', 'medium', 'hard'],
    },
    origin: {
      type: 'string',
      enum: ['extracted', 'generated'],
      description: '"extracted" if adapted from saved assignment/model/past paper MCQs; "generated" if crafted from textbook.',
    },
  },
  required: [
    'prompt',
    'options',
    'questionType',
    'correctIndex',
    'correctIndices',
    'explanation',
    'topic',
    'difficulty',
    'origin',
  ],
};

const QUIZ_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    subject: { type: 'string' },
    description: { type: 'string' },
    questions: {
      type: 'array',
      items: QUIZ_QUESTION_JSON_ITEM,
    },
  },
  required: ['title', 'subject', 'description', 'questions'],
};

const MATERIAL_INDEX_JSON_SCHEMA = {
  type: 'object',
  properties: {
    chapters: {
      type: 'array',
      items: { type: 'string' },
      description: 'Ordered list of chapters, units, or major section titles found in the document (up to 35).',
    },
    summary: {
      type: 'string',
      description: 'Comprehensive study digest summarizing the core topics, definitions, laws, and scope (max 3200 chars).',
    },
    keyPoints: {
      type: 'array',
      items: { type: 'string' },
      description: 'High-yield exam facts, formulas, and frequently tested concepts (up to 20 bullets).',
    },
    extractedQuestions: {
      type: 'array',
      items: QUIZ_QUESTION_JSON_ITEM,
      description: 'Existing MCQs extracted directly from this assignment/model paper/past paper (up to 45). Preserve multi-select MCQs where 2+ answers are correct.',
    },
  },
  required: ['chapters', 'summary', 'keyPoints', 'extractedQuestions'],
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY is not configured. Please add your key in Settings > Secrets.');
    (err as Error & { status?: number }).status = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { statusCode?: number })?.statusCode;
  if (status === 429 || status === 503 || status === 502 || status === 504) return true;
  const msg = err instanceof Error ? err.message : '';
  return /\b(429|503|UNAVAILABLE|overloaded)\b/i.test(msg);
}

function cleanOptionText(option: string): string {
  return option.replace(/^\s*(?:[A-Da-d]|[1-4])\s*[\).:\-]\s+/, '').trim();
}

function makeQuestionId(index: number): string {
  return `q_${Date.now().toString(36)}_${index + 1}_${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeQuestion(raw: z.infer<typeof GeneratedQuestionSchema>, idx: number, defaultOrigin: 'extracted' | 'generated') {
  const rawIndices =
    Array.isArray(raw.correctIndices) && raw.correctIndices.length > 0
      ? raw.correctIndices
      : typeof raw.correctIndex === 'number'
        ? [raw.correctIndex]
        : [0];

  const uniqueSorted = Array.from(
    new Set(rawIndices.filter((n) => Number.isInteger(n) && n >= 0 && n <= 3))
  ).sort((a, b) => a - b);

  const isMulti = raw.questionType === 'multi' || uniqueSorted.length > 1;
  const finalIndices = uniqueSorted.length > 0 ? uniqueSorted : [0];

  return {
    id: makeQuestionId(idx),
    prompt: raw.prompt.trim().slice(0, 1200),
    options: raw.options.map((opt) => cleanOptionText(opt).slice(0, 400)),
    questionType: (isMulti && finalIndices.length >= 2 ? 'multi' : 'single') as 'single' | 'multi',
    correctIndex: finalIndices[0],
    correctIndices: isMulti && finalIndices.length >= 2 ? finalIndices : [finalIndices[0]],
    explanation: (raw.explanation || 'Review the corresponding chapter concept for deeper understanding.')
      .trim()
      .slice(0, 900),
    topic: (raw.topic || 'General').trim().slice(0, 80),
    difficulty: raw.difficulty ?? 'medium',
    origin: raw.origin ?? defaultOrigin,
  };
}

async function callGeminiWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['interactions']['create']>[0] & { stream?: false }
) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await ai.interactions.create({ ...params, stream: false });
      return result as { output_text?: string };
    } catch (err) {
      lastError = err;
      if (attempt < 2 && isRetryableStatus(err)) {
        await sleep(800 * Math.pow(2, attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'document'; mime_type: string; data?: string; uri?: string }
  | { type: 'image'; mime_type: string; data?: string; uri?: string };

async function uploadToGeminiFilesAndWait(
  ai: GoogleGenAI,
  filePath: string,
  mimeType: string,
  displayName: string
): Promise<{ uri: string; name?: string } | null> {
  try {
    const uploaded = await ai.files.upload({
      file: filePath,
      config: { mimeType, displayName: displayName.slice(0, 100) },
    });

    let current = uploaded;
    for (let i = 0; i < 15 && current.state === 'PROCESSING' && current.name; i++) {
      await sleep(1000);
      current = await ai.files.get({ name: current.name });
    }

    if (current.uri && current.state !== 'FAILED') {
      return { uri: current.uri, name: current.name };
    }
    return null;
  } catch (err) {
    console.warn('Gemini Files API upload fallback:', err instanceof Error ? err.message : err);
    return null;
  }
}

async function buildFileContentBlock(
  ai: GoogleGenAI,
  filePath: string,
  mimeType: string,
  displayName: string,
  tempGeminiFileNames: string[]
): Promise<ContentBlock> {
  const stat = fs.statSync(filePath);

  if (mimeType === 'application/pdf' || mimeType.startsWith('image/')) {
    // Use Gemini Files API for PDFs > 4 MB or whenever available for large book files
    if (stat.size > 4 * 1024 * 1024 || mimeType === 'application/pdf') {
      const remote = await uploadToGeminiFilesAndWait(ai, filePath, mimeType, displayName);
      if (remote) {
        if (remote.name) tempGeminiFileNames.push(remote.name);
        return mimeType.startsWith('image/')
          ? { type: 'image', mime_type: mimeType, uri: remote.uri }
          : { type: 'document', mime_type: mimeType, uri: remote.uri };
      }
    }

    // Inline fallback for files up to 15 MB
    if (stat.size <= 15 * 1024 * 1024) {
      const base64 = fs.readFileSync(filePath).toString('base64');
      return mimeType.startsWith('image/')
        ? { type: 'image', mime_type: mimeType, data: base64 }
        : { type: 'document', mime_type: mimeType, data: base64 };
    }

    throw new Error(`Could not process large file "${displayName}" (${(stat.size / 1024 / 1024).toFixed(1)} MB) with the Files API.`);
  }

  // Plain text / markdown / csv / json
  const decoded = fs.readFileSync(filePath, 'utf-8').slice(0, 120000);
  return {
    type: 'text',
    text: `Saved material (${displayName}):\n${decoded}`,
  };
}

async function cleanupGeminiFiles(ai: GoogleGenAI, names: string[]) {
  await Promise.allSettled(
    names.map((name) => ai.files.delete({ name }).catch(() => undefined))
  );
}

function sendGeminiError(res: Response, err: unknown, fallbackContext: string) {
  const status = (err as { status?: number })?.status;
  const message = err instanceof Error ? err.message : fallbackContext;

  if (status === 403 || (status === 400 && /API_KEY_INVALID|key/i.test(message))) {
    res.status(401).json({
      error: 'Gemini API key is invalid or missing. Please verify it in Settings > Secrets.',
    });
    return;
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(message)) {
    res.status(429).json({
      error: 'API quota limit reached. Please wait a moment or check your billing quota in Settings > Secrets.',
    });
    return;
  }
  if (status === 404) {
    res.status(502).json({
      error: 'The configured Gemini model could not be reached. Please try again later.',
    });
    return;
  }

  console.error(`Error (${fallbackContext}):`, message);
  res.status(status && status >= 400 && status < 600 ? status : 500).json({
    error: message,
  });
}

// ---- Express Setup ----
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));
const APK_ALLOWED_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
]);

app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store');
  const origin = req.headers.origin;
  if (typeof origin === 'string' && APK_ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// 1. Standalone Quick Studio Generator (supports single + multi-select!)
app.post('/api/generate-quiz', (req: Request, res: Response) => {
  studioUpload.array('files', 2)(req, res, async (uploadErr: unknown) => {
    const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
    const cleanupUploadedFiles = () => {
      for (const f of files) {
        if (f.path && fs.existsSync(f.path)) {
          try {
            fs.unlinkSync(f.path);
          } catch {
            // ignore
          }
        }
      }
    };

    if (uploadErr) {
      cleanupUploadedFiles();
      const msg = uploadErr instanceof Error ? uploadErr.message : 'File upload failed.';
      res.status(400).json({ error: msg });
      return;
    }

    let ai: GoogleGenAI | null = null;
    const geminiFilesToCleanup: string[] = [];

    try {
      const parsedMeta = StudioMetaSchema.safeParse(req.body ?? {});
      if (!parsedMeta.success) {
        res.status(400).json({
          error: 'Invalid quiz generation parameters.',
          details: parsedMeta.error.flatten().fieldErrors,
        });
        return;
      }

      const { mode, questionCount, multiCount, difficulty, rawText, titleHint, subjectHint } =
        parsedMeta.data;
      const trimmedText = rawText.trim();

      if (files.length === 0 && trimmedText.length < 30) {
        res.status(400).json({
          error: 'Please upload at least one PDF/document or paste at least 30 characters of book content or assignment MCQs.',
        });
        return;
      }

      const effectiveMulti = Math.min(multiCount, questionCount);
      const effectiveSingle = Math.max(0, questionCount - effectiveMulti);

      const multiGuidance =
        effectiveMulti > 0
          ? `Generate EXACTLY ${effectiveSingle} single-choice MCQs ("questionType": "single", 1 correct index in "correctIndices") AND EXACTLY ${effectiveMulti} multi-select MCQs ("questionType": "multi", where 2 or 3 options are genuinely correct and listed in "correctIndices").`
          : `All ${questionCount} questions should be single-choice unless an extracted assignment MCQ explicitly has more than one correct answer (mark those as "questionType": "multi").`;

      const modeInstructions =
        mode === 'extract_only'
          ? 'Extract existing multiple-choice questions faithfully from the provided material. Preserve verified correct answers, including multi-select MCQs with 2+ correct options.'
          : mode === 'generate_from_book'
            ? `Generate ${questionCount} original exam-grade MCQs strictly grounded in the provided textbook/study material.`
            : `First extract any existing MCQs from assignments/papers (origin: "extracted"), then generate additional MCQs grounded in the textbook (origin: "generated") to reach ${questionCount} total questions.`;

      const difficultyGuidance =
        difficulty === 'mixed'
          ? 'Balance difficulties roughly across easy, medium, and hard.'
          : `Target primarily "${difficulty}" difficulty level.`;

      const systemInstruction = [
        'You are an expert university examiner and computer-based testing (CBT) author.',
        'Return strictly valid JSON matching the provided schema.',
        'Every question must have EXACTLY 4 distinct, plausible answer options with NO leading "A)", "B)", "C)", "D)" prefixes.',
        'For "single" questions, correctIndices must contain exactly 1 index. For "multi" questions, correctIndices must contain 2, 3, or 4 distinct sorted indices that are all genuinely true.',
        'Always set correctIndex equal to correctIndices[0].',
        'Write concise, pedagogically helpful explanations (1-2 sentences).',
      ].join(' ');

      ai = getGeminiClient();

      const contentBlocks: ContentBlock[] = [];
      for (const file of files) {
        if (file.path && fs.existsSync(file.path)) {
          const block = await buildFileContentBlock(
            ai,
            file.path,
            file.mimetype,
            file.originalname,
            geminiFilesToCleanup
          );
          contentBlocks.push(block);
        }
      }

      if (trimmedText.length > 0) {
        contentBlocks.push({
          type: 'text',
          text: `Pasted study material / assignment MCQs:\n${trimmedText}`,
        });
      }

      contentBlocks.push({
        type: 'text',
        text: [
          modeInstructions,
          multiGuidance,
          difficultyGuidance,
          titleHint ? `Preferred quiz title: ${titleHint}` : '',
          subjectHint ? `Preferred subject: ${subjectHint}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      });

      const interaction = await callGeminiWithRetry(ai, {
        model: 'gemini-helium',
        input: contentBlocks,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: QUIZ_RESPONSE_JSON_SCHEMA,
        },
      });

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        res.status(502).json({ error: 'The model returned an empty response. Please try again.' });
        return;
      }

      let decodedJson: unknown;
      try {
        decodedJson = JSON.parse(rawOutput);
      } catch {
        res.status(502).json({ error: 'Could not parse generated quiz data. Please try again.' });
        return;
      }

      const validated = GeneratedQuizSchema.safeParse(decodedJson);
      if (!validated.success) {
        res.status(502).json({ error: 'Generated quiz output did not match required MCQ structure.' });
        return;
      }

      const defaultOrigin = mode === 'extract_only' ? 'extracted' : 'generated';
      const normalizedQuestions = validated.data.questions
        .slice(0, 80)
        .map((q, idx) => normalizeQuestion(q, idx, defaultOrigin));

      res.json({
        title: (titleHint.trim() || validated.data.title).slice(0, 140),
        subject: (subjectHint.trim() || validated.data.subject).slice(0, 80),
        description: validated.data.description.trim().slice(0, 500),
        sourceType: files.some((f) => f.mimetype === 'application/pdf')
          ? trimmedText.length > 0
            ? 'mixed'
            : 'pdf'
          : 'text',
        sourceFileName: files.map((f) => f.originalname).join(', ').slice(0, 180) || 'Pasted content',
        questions: normalizedQuestions,
      });
    } catch (err) {
      sendGeminiError(res, err, 'Failed to generate quiz.');
    } finally {
      cleanupUploadedFiles();
      if (ai && geminiFilesToCleanup.length > 0) {
        cleanupGeminiFiles(ai, geminiFilesToCleanup);
      }
    }
  });
});

// 2. Upload & Index Large File into a Project (up to 100 MB per file!)
app.post('/api/projects/:projectId/materials/upload', (req: Request, res: Response) => {
  projectUpload.single('file')(req, res, async (uploadErr: unknown) => {
    const tempFile = req.file;
    if (uploadErr) {
      const msg = uploadErr instanceof Error ? uploadErr.message : 'File upload failed.';
      res.status(400).json({ error: msg });
      return;
    }

    const projectId = String(req.params.projectId ?? '');
    const materialId = String(req.body?.materialId ?? '');
    const category = String(req.body?.category ?? 'book');

    const cleanupTemp = () => {
      if (tempFile && fs.existsSync(tempFile.path)) {
        try {
          fs.unlinkSync(tempFile.path);
        } catch {
          // ignore
        }
      }
    };

    if (!tempFile) {
      res.status(400).json({ error: 'Please select a file to upload.' });
      return;
    }
    if (!assertSafeId(projectId) || !assertSafeId(materialId)) {
      cleanupTemp();
      res.status(400).json({ error: 'Invalid project or material identifier.' });
      return;
    }
    if (!['book', 'assignment', 'model_paper', 'past_paper', 'notes'].includes(category)) {
      cleanupTemp();
      res.status(400).json({ error: 'Invalid material category.' });
      return;
    }

    const projectDir = resolveProjectDir(projectId);
    fs.mkdirSync(projectDir, { recursive: true });
    const ext = EXT_BY_MIME[tempFile.mimetype] || path.extname(tempFile.originalname) || '.bin';
    const destPath = path.resolve(projectDir, `${materialId}${ext}`);
    if (!destPath.startsWith(projectDir + path.sep)) {
      cleanupTemp();
      res.status(400).json({ error: 'Invalid destination path.' });
      return;
    }

    let ai: GoogleGenAI | null = null;
    const geminiFilesToCleanup: string[] = [];

    try {
      ai = getGeminiClient();
      // Persist file to project upload storage on disk
      fs.copyFileSync(tempFile.path, destPath);
      cleanupTemp();

      const block = await buildFileContentBlock(
        ai,
        destPath,
        tempFile.mimetype,
        tempFile.originalname,
        geminiFilesToCleanup
      );

      const categoryPrompt =
        category === 'book'
          ? 'This is a textbook/book PDF. Identify ALL chapters/units/major topics in order, write a rich high-density conceptual summary covering key sections, list up to 20 high-yield exam concepts/formulas, and extract up to 25 representative review MCQs if the book contains end-of-chapter questions.'
          : category === 'assignment' || category === 'model_paper' || category === 'past_paper'
            ? `This is a ${category.replace('_', ' ')}. Carefully extract up to 45 existing MCQs verbatim (preserving multi-select MCQs where 2 or more options are correct with questionType "multi" and all valid correctIndices). Also capture chapters/topics covered, a concise summary of the paper pattern & recurring topics, and key exam points.`
            : 'These are study notes/slides. Extract major headings/topics, a dense conceptual summary, up to 20 key exam points/definitions, and any embedded MCQs.';

      const systemInstruction = [
        'You are an academic archivist indexing study materials for a Computer-Based Test (CBT) platform.',
        'Return strictly valid JSON matching the schema.',
        'For extractedQuestions: every question must have EXACTLY 4 distinct options without A)/B)/C)/D) prefixes.',
        'If an MCQ has more than one correct answer, mark questionType as "multi" and list all sorted indices in correctIndices.',
      ].join(' ');

      const interaction = await callGeminiWithRetry(ai, {
        model: 'gemini-helium',
        input: [
          block,
          {
            type: 'text',
            text: `File name: ${tempFile.originalname.slice(0, 140)}\nCategory: ${category}\n${categoryPrompt}`,
          },
        ],
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: MATERIAL_INDEX_JSON_SCHEMA,
        },
      });

      const rawOutput = interaction.output_text?.trim();
      let indexed: z.infer<typeof MaterialIndexSchema> = {
        chapters: [],
        summary: '',
        keyPoints: [],
        extractedQuestions: [],
      };

      if (rawOutput) {
        try {
          const parsed = MaterialIndexSchema.safeParse(JSON.parse(rawOutput));
          if (parsed.success) {
            indexed = parsed.data;
          }
        } catch {
          // Keep safe empty index if model output was truncated
        }
      }

      const normalizedQuestions = indexed.extractedQuestions
        .slice(0, 60)
        .map((q, idx) => normalizeQuestion(q, idx, 'extracted'));

      res.json({
        materialId,
        fileName: tempFile.originalname.slice(0, 180),
        mimeType: tempFile.mimetype,
        sizeBytes: tempFile.size,
        category,
        chapters: indexed.chapters.map((c) => c.trim().slice(0, 120)).filter(Boolean).slice(0, 40),
        summary: indexed.summary.trim().slice(0, 4000),
        keyPoints: indexed.keyPoints.map((k) => k.trim().slice(0, 240)).filter(Boolean).slice(0, 25),
        extractedQuestions: normalizedQuestions,
        storedOnDisk: true,
      });
    } catch (err) {
      cleanupTemp();
      sendGeminiError(res, err, 'Failed to upload and index project material.');
    } finally {
      if (ai && geminiFilesToCleanup.length > 0) {
        cleanupGeminiFiles(ai, geminiFilesToCleanup);
      }
    }
  });
});

// 3. Delete Project Material or Whole Project Disk Files
app.delete('/api/projects/:projectId/materials/:materialId', (req: Request, res: Response) => {
  try {
    const projectId = String(req.params.projectId ?? '');
    const materialId = String(req.params.materialId ?? '');
    if (!assertSafeId(projectId) || !assertSafeId(materialId)) {
      res.status(400).json({ error: 'Invalid identifier.' });
      return;
    }
    removeMaterialFiles(projectId, materialId);
    res.json({ ok: true });
  } catch (err) {
    console.error('Error removing material file:', err);
    res.status(500).json({ error: 'Failed to remove material file.' });
  }
});

app.delete('/api/projects/:projectId', (req: Request, res: Response) => {
  try {
    const projectId = String(req.params.projectId ?? '');
    if (!assertSafeId(projectId)) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    removeProjectFolder(projectId);
    res.json({ ok: true });
  } catch (err) {
    console.error('Error removing project folder:', err);
    res.status(500).json({ error: 'Failed to remove project folder.' });
  }
});

// 4. Generate Test / Full Mock Exam from Project Materials + Real Paper Pattern
app.post('/api/projects/:projectId/generate-test', async (req: Request, res: Response) => {
  const projectId = String(req.params.projectId ?? '');
  if (!assertSafeId(projectId)) {
    res.status(400).json({ error: 'Invalid project identifier.' });
    return;
  }

  const parsed = ProjectGenerateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid paper pattern configuration.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const {
    projectName,
    subject,
    scopeMode,
    portionText,
    singleCount,
    multiCount,
    difficulty,
    patternNotes,
    titleHint,
    materials,
  } = parsed.data;

  const totalRequested = singleCount + multiCount;
  if (totalRequested < 1 || totalRequested > 80) {
    res.status(400).json({ error: 'Total questions (single + multi-select) must be between 1 and 80.' });
    return;
  }

  let ai: GoogleGenAI | null = null;
  const geminiFilesToCleanup: string[] = [];

  try {
    ai = getGeminiClient();
    const contentBlocks: ContentBlock[] = [];

    // Attach up to 4 original disk-cached PDFs/docs directly via Gemini Files API for deep textbook fidelity
    let attachedOriginalCount = 0;
    for (const mat of materials) {
      if (attachedOriginalCount >= 4) break;
      const onDisk = findMaterialFile(projectId, mat.id);
      if (onDisk) {
        try {
          const block = await buildFileContentBlock(
            ai,
            onDisk.filePath,
            onDisk.mimeType,
            mat.fileName,
            geminiFilesToCleanup
          );
          contentBlocks.push({
            type: 'text',
            text: `=== ORIGINAL FILE: ${mat.fileName} (Category: ${mat.category}) ===`,
          });
          contentBlocks.push(block);
          attachedOriginalCount++;
        } catch (err) {
          console.warn(`Skipping direct attach for ${mat.fileName}:`, err instanceof Error ? err.message : err);
        }
      }
    }

    // Always include persisted Firestore digests & extracted MCQs for ALL selected materials
    const digestParts: string[] = [];
    for (const mat of materials) {
      const sectionLines = [
        `--- Material: ${mat.fileName} [${mat.category.replace('_', ' ').toUpperCase()}] ---`,
      ];
      if (mat.chapters.length > 0) {
        sectionLines.push(`Chapters/Sections: ${mat.chapters.join(' | ')}`);
      }
      if (mat.summary) {
        sectionLines.push(`Summary: ${mat.summary}`);
      }
      if (mat.keyPoints.length > 0) {
        sectionLines.push(`Key Exam Points:\n- ${mat.keyPoints.join('\n- ')}`);
      }
      if (mat.extractedQuestions.length > 0) {
        sectionLines.push(
          `Saved Extracted MCQs (${mat.extractedQuestions.length}):\n${JSON.stringify(
            mat.extractedQuestions.slice(0, 35)
          )}`
        );
      }
      digestParts.push(sectionLines.join('\n'));
    }

    contentBlocks.push({
      type: 'text',
      text: `=== INDEXED PROJECT KNOWLEDGE BASE (${projectName} — ${subject}) ===\n${digestParts.join('\n\n').slice(0, 120000)}`,
    });

    const scopeInstruction =
      scopeMode === 'full_mock'
        ? 'Generate a FULL-BOOK MOCK EXAM simulating the real paper pattern across ALL major chapters, balancing important concepts from the textbook(s) with high-yield/repeated MCQs from assignments, model papers, and past papers.'
        : scopeMode === 'portion'
          ? `Generate a FOCUSED PORTION TEST strictly from this specified syllabus/chapters/topics: "${portionText || 'core chapters'}". Do not pull questions from unrelated chapters outside that portion.`
          : 'Prioritize the most IMPORTANT, frequently tested MCQs from the saved assignments, model papers, and past papers, filling any remaining slots with high-yield textbook conceptual questions.';

    const multiInstruction =
      multiCount > 0
        ? `STRICT QUESTION TYPE MIX:\n- Generate EXACTLY ${singleCount} single-choice MCQs ("questionType": "single", "correctIndices" has EXACTLY 1 index).\n- Generate EXACTLY ${multiCount} multi-select MCQs ("questionType": "multi", "correctIndices" has 2, 3, or 4 genuinely correct distinct sorted indices, e.g. [0, 2] or [1, 2, 3]). Clearly frame multi-select prompts so multiple correct choices make complete academic sense (e.g. "Which of the following statements are true..." or "Select all that apply...").`
        : `Generate EXACTLY ${singleCount} single-choice MCQs ("questionType": "single", "correctIndices" has length 1).`;

    const difficultyInstruction =
      difficulty === 'mixed'
        ? 'Match a realistic exam difficulty curve: ~30% easy, ~45% medium, ~25% hard/analytical.'
        : `Target primarily "${difficulty}" difficulty level.`;

    const promptText = [
      `Project: ${projectName} | Subject: ${subject}`,
      scopeInstruction,
      multiInstruction,
      difficultyInstruction,
      patternNotes ? `Paper Pattern Instructions from User:\n${patternNotes}` : '',
      titleHint ? `Suggested Test Title: ${titleHint}` : '',
      'Ensure ZERO duplicate questions. Mark origin as "extracted" when adapted from saved assignment/model/past paper MCQs, or "generated" when newly written from the textbook.',
      'Every question MUST have exactly 4 distinct options without A)/B)/C)/D) prefixes.',
    ]
      .filter(Boolean)
      .join('\n\n');

    contentBlocks.push({ type: 'text', text: promptText });

    const systemInstruction = [
      'You are a senior university board examiner crafting an authentic Computer-Based Test (CBT) strictly grounded in the provided project books, assignments, model papers, and past papers.',
      'Return strictly valid JSON matching the schema.',
      'For every "multi" question, double-check that EVERY index listed in correctIndices is factually true and EVERY unlisted index is factually false.',
      'Always set correctIndex equal to correctIndices[0].',
    ].join(' ');

    const interaction = await callGeminiWithRetry(ai, {
      model: 'gemini-helium',
      input: contentBlocks,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: QUIZ_RESPONSE_JSON_SCHEMA,
      },
    });

    const rawOutput = interaction.output_text?.trim();
    if (!rawOutput) {
      res.status(502).json({ error: 'The model returned an empty response. Please try again.' });
      return;
    }

    let decodedJson: unknown;
    try {
      decodedJson = JSON.parse(rawOutput);
    } catch {
      res.status(502).json({ error: 'Could not parse generated mock exam data. Please try fewer questions.' });
      return;
    }

    const validated = GeneratedQuizSchema.safeParse(decodedJson);
    if (!validated.success) {
      res.status(502).json({ error: 'Generated test did not match required CBT structure. Please try again.' });
      return;
    }

    const normalizedQuestions = validated.data.questions
      .slice(0, 80)
      .map((q, idx) => normalizeQuestion(q, idx, scopeMode === 'important_mcqs' ? 'extracted' : 'generated'));

    const actualSingle = normalizedQuestions.filter((q) => q.questionType === 'single').length;
    const actualMulti = normalizedQuestions.filter((q) => q.questionType === 'multi').length;

    res.json({
      title: (titleHint.trim() || validated.data.title).slice(0, 140),
      subject: (subject.trim() || validated.data.subject).slice(0, 80),
      description: validated.data.description.trim().slice(0, 500),
      sourceType: 'mixed',
      sourceFileName: materials
        .map((m) => m.fileName)
        .join(', ')
        .slice(0, 180),
      paperPatternSummary: `${actualSingle} single-choice · ${actualMulti} multi-select · ${
        scopeMode === 'full_mock'
          ? 'Full Mock'
          : scopeMode === 'portion'
            ? 'Portion Test'
            : 'Important MCQs'
      }`.slice(0, 200),
      questions: normalizedQuestions,
    });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to generate test from project materials.');
  } finally {
    if (ai && geminiFilesToCleanup.length > 0) {
      cleanupGeminiFiles(ai, geminiFilesToCleanup);
    }
  }
});

app.use((err: Error & { type?: string; status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Express error:', err.message);
  if (err.type === 'entity.too.large' || err.status === 413) {
    res.status(413).json({ error: 'Uploaded content is too large for a single request. Please use a smaller file.' });
    return;
  }
  res.status(err.status && err.status >= 400 && err.status < 600 ? err.status : 500).json({
    error: err.message || 'Internal server error.',
  });
});

async function startServer() {
  // Digital Asset Links for Android TWA (enables full-screen mode & app-owned notifications)
  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const envFingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/.test(s));
    const packageName = (process.env.ANDROID_PACKAGE_NAME || 'com.hf.testforge').trim();

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'public, max-age=300');

    if (envFingerprints.length > 0) {
      res.json([
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: packageName,
            sha256_cert_fingerprints: envFingerprints,
          },
        },
      ]);
      return;
    }

    const staticPath = path.resolve(
      __dirname,
      IS_PROD ? 'dist' : 'public',
      '.well-known',
      'assetlinks.json'
    );
    if (fs.existsSync(staticPath)) {
      res.sendFile(staticPath);
      return;
    }

    res.json([]);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TestForge server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
