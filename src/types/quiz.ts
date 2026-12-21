export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'mixed';
export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type QuestionOrigin = 'extracted' | 'generated';
export type QuestionType = 'single' | 'multi';
export type QuizSourceType = 'pdf' | 'text' | 'mixed';
export type GenerationMode = 'extract_and_generate' | 'extract_only' | 'generate_from_book';
export type RetryMode = 'full' | 'incorrect_only';
export type AttemptStatus = 'completed';

export type MaterialCategory =
  | 'book'
  | 'assignment'
  | 'model_paper'
  | 'past_paper'
  | 'notes';

export type ProjectScopeMode = 'full_mock' | 'portion' | 'important_mcqs';

export interface McqQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string] | string[];
  questionType?: QuestionType; // defaults to 'single'
  correctIndex: number; // always first correct option index for legacy compatibility
  correctIndices?: number[]; // sorted distinct indices (1 item for single, 2-4 for multi)
  explanation: string;
  topic: string;
  difficulty: QuestionDifficulty;
  origin: QuestionOrigin;
}

export interface QuizMeta {
  id: string;
  ownerId: string;
  creatorDisplayName: string;
  title: string;
  subject: string;
  description: string;
  sourceType: QuizSourceType;
  sourceFileName: string;
  durationMinutes: number;
  questionCount: number;
  difficulty: DifficultyLevel;
  negativeMarking: number;
  marksPerQuestion: number;
  marksPerMulti?: number;
  multiPartialCredit?: boolean;
  passingPercent: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  isShared: boolean;
  projectId?: string;
  projectName?: string;
  paperPatternSummary?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface QuizFull extends QuizMeta {
  questions: McqQuestion[];
}

export interface QuizBankDoc {
  ownerId: string;
  quizId: string;
  questions: McqQuestion[];
  updatedAt: Date | null;
}

export interface ProjectMeta {
  id: string;
  ownerId: string;
  name: string;
  subject: string;
  description: string;
  defaultSingleCount: number;
  defaultMultiCount: number;
  defaultDurationMinutes: number;
  defaultMarksSingle: number;
  defaultMarksMulti: number;
  defaultNegativeMarking: number;
  defaultMultiPartialCredit: boolean;
  defaultPassingPercent: number;
  defaultDifficulty: DifficultyLevel;
  patternNotes: string;
  materialCount: number;
  totalSizeBytes: number;
  isShared?: boolean;
  ownerDisplayName?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ProjectMaterial {
  id: string;
  projectId: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  category: MaterialCategory;
  sizeBytes: number;
  chapters: string[];
  summary: string;
  keyPoints: string[];
  extractedMcqCount: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface AttemptAnswer {
  questionId: string;
  selectedIndex: number; // -1 if unanswered
  selectedIndices?: number[]; // sorted unique indices selected by user
  correctIndex: number;
  correctIndices?: number[];
  isCorrect: boolean;
  flagged: boolean;
  scoreEarned?: number;
}

export interface AttemptRecord {
  id: string;
  ownerId: string;
  quizId: string;
  quizTitle: string;
  quizSubject: string;
  participantName: string;
  attemptNumber: number;
  isRetry: boolean;
  retryMode: RetryMode;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  totalQuestions: number;
  scorePercent: number;
  marksObtained: number;
  maxMarks: number;
  passingPercent: number;
  passed: boolean;
  timeTakenSeconds: number;
  durationMinutes: number;
  answers: AttemptAnswer[];
  status: AttemptStatus;
  createdAt: Date | null;
}

export interface GeneratedQuizDraft {
  title: string;
  subject: string;
  description: string;
  sourceType: QuizSourceType;
  sourceFileName: string;
  questions: McqQuestion[];
  projectId?: string;
  projectName?: string;
  paperPatternSummary?: string;
  durationMinutes?: number;
  marksPerQuestion?: number;
  marksPerMulti?: number;
  negativeMarking?: number;
  multiPartialCredit?: boolean;
  passingPercent?: number;
  difficulty?: DifficultyLevel;
}

export type AppView =
  | 'studio'
  | 'projects'
  | 'library'
  | 'records'
  | 'approvals'
  | 'settings'
  | 'exam'
  | 'results';

export const ADMIN_EMAIL = 'mh1751777@gmail.com';

export interface AppAccessConfig {
  developerName: string;
  contactEmail: string;
  whatsappNumber: string;
  updatedAt: Date | null;
}

export const DEFAULT_APP_ACCESS_CONFIG: AppAccessConfig = {
  developerName: 'Hf',
  contactEmail: ADMIN_EMAIL,
  whatsappNumber: '',
  updatedAt: null,
};

export interface ApprovedUserRecord {
  email: string;
  fullName: string;
  phone: string;
  status: 'approved' | 'revoked';
  notes: string;
  updatedBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface AdminNoteRecord {
  id: string;
  title: string;
  message: string;
  authorId: string;
  authorName: string;
  isPublic: boolean;
  apkUrl?: string;
  versionName?: string;
  createdAt: Date | null;
}

export interface AppReleaseConfig {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  releaseNotes: string;
  requireUpdate: boolean;
  updatedBy: string;
  updatedAt: Date | null;
}

export const DEFAULT_APP_RELEASE_CONFIG: AppReleaseConfig = {
  versionCode: 1,
  versionName: '1.0.1',
  apkUrl: '',
  releaseNotes: '',
  requireUpdate: false,
  updatedBy: '',
  updatedAt: null,
};

export interface ActiveExamSession {
  quiz: QuizFull;
  questions: McqQuestion[];
  isRetry: boolean;
  retryMode: RetryMode;
  attemptNumber: number;
  participantName: string;
  durationSeconds: number;
  startedAtMs: number;
}

export const FIELD_LIMITS = {
  idMin: 6,
  idMax: 64,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  uidMax: 128,
  displayNameMax: 80,
  titleMin: 2,
  titleMax: 140,
  projectNameMin: 2,
  projectNameMax: 120,
  subjectMin: 1,
  subjectMax: 80,
  descriptionMax: 500,
  patternNotesMax: 600,
  sourceFileNameMax: 180,
  summaryMax: 4000,
  maxChapters: 40,
  chapterMax: 120,
  maxKeyPoints: 25,
  keyPointMax: 240,
  maxQuestions: 80,
  minDurationMinutes: 1,
  maxDurationMinutes: 300,
  maxMarksPerQuestion: 20,
  maxNegativeMarking: 10,
  minPassingPercent: 0,
  maxPassingPercent: 100,
  promptMax: 1200,
  optionMax: 400,
  explanationMax: 900,
  topicMax: 80,
  maxUploadBytes: 100 * 1024 * 1024, // 100 MB per file
} as const;

export const MATERIAL_CATEGORY_LABELS: Record<MaterialCategory, string> = {
  book: 'Book PDF',
  assignment: 'Assignment MCQs',
  model_paper: 'Model Paper',
  past_paper: 'Past Paper',
  notes: 'Notes & Slides',
};
