import {
  FIELD_LIMITS,
  McqQuestion,
  DifficultyLevel,
  QuizSourceType,
  QuestionType,
} from '../types/quiz';

export function generateSafeId(prefix = 'tf'): string {
  const rand = new Uint8Array(6);
  crypto.getRandomValues(rand);
  const hex = Array.from(rand)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${Date.now().toString(36)}_${hex}`;
}

export function isValidId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= FIELD_LIMITS.idMin &&
    id.length <= FIELD_LIMITS.idMax &&
    FIELD_LIMITS.idPattern.test(id)
  );
}

export function buildShareUrl(quizId: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('quiz', quizId);
  return url.toString();
}

export function readSharedQuizIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('quiz');
  if (!raw) return null;
  const trimmed = raw.trim();
  return isValidId(trimmed) ? trimmed : null;
}

export function clearSharedQuizParamFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.has('quiz')) {
    url.searchParams.delete('quiz');
    window.history.replaceState({}, '', url.pathname + url.search);
  }
}

export function extractQuizIdFromInput(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // If user pasted a full URL containing ?quiz=...
  if (trimmed.includes('http://') || trimmed.includes('https://') || trimmed.includes('?quiz=')) {
    try {
      const normalized = trimmed.startsWith('http') ? trimmed : `https://example.com/${trimmed.replace(/^\/+/, '')}`;
      const parsed = new URL(normalized);
      const param = parsed.searchParams.get('quiz');
      if (param && isValidId(param.trim())) {
        return param.trim();
      }
    } catch {
      // fall through to regex match
    }
    const match = trimmed.match(/[?&]quiz=([a-zA-Z0-9_-]{6,64})/);
    if (match?.[1]) return match[1];
  }

  return isValidId(trimmed) ? trimmed : null;
}

export function buildProjectShareUrl(projectId: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('project', projectId);
  return url.toString();
}

export function readSharedProjectIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('project');
  if (!raw) return null;
  const trimmed = raw.trim();
  return isValidId(trimmed) ? trimmed : null;
}

export function clearSharedProjectParamFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.has('project')) {
    url.searchParams.delete('project');
    window.history.replaceState({}, '', url.pathname + url.search);
  }
}

export function extractShareTargetFromInput(
  rawInput: string
): { kind: 'quiz' | 'project'; id: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (trimmed.includes('project=') || trimmed.startsWith('prj_')) {
    if (trimmed.includes('http://') || trimmed.includes('https://') || trimmed.includes('?project=')) {
      const match = trimmed.match(/[?&]project=([a-zA-Z0-9_-]{6,64})/);
      if (match?.[1] && isValidId(match[1])) {
        return { kind: 'project', id: match[1] };
      }
    }
    if (isValidId(trimmed)) {
      return { kind: 'project', id: trimmed };
    }
  }

  const quizId = extractQuizIdFromInput(trimmed);
  if (quizId) {
    return { kind: 'quiz', id: quizId };
  }

  return null;
}

export interface PendingApprovalLinkData {
  email: string;
  fullName: string;
  phone: string;
}

export function buildApproveUserUrl(input: {
  email: string;
  fullName: string;
  phone?: string;
}): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('approve', input.email.trim().toLowerCase());
  if (input.fullName.trim()) {
    url.searchParams.set('name', input.fullName.trim().slice(0, 100));
  }
  if (input.phone && input.phone.trim()) {
    url.searchParams.set('phone', input.phone.trim().slice(0, 30));
  }
  return url.toString();
}

export function readPendingApprovalFromUrl(): PendingApprovalLinkData | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const rawEmail = params.get('approve');
  if (!rawEmail) return null;
  const email = rawEmail.trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) || email.length > 160) {
    return null;
  }
  const fullName = (params.get('name') ?? '').trim().slice(0, 100) || email.split('@')[0];
  const phone = (params.get('phone') ?? '').trim().slice(0, 30);
  return { email, fullName, phone };
}

export function clearApproveParamsFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  let changed = false;
  for (const key of ['approve', 'name', 'phone']) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  if (changed) {
    window.history.replaceState({}, '', url.pathname + url.search);
  }
}

export function getCorrectIndices(q: Pick<McqQuestion, 'correctIndex' | 'correctIndices'>): number[] {
  if (Array.isArray(q.correctIndices) && q.correctIndices.length > 0) {
    const clean = Array.from(
      new Set(q.correctIndices.filter((i) => Number.isInteger(i) && i >= 0 && i <= 3))
    ).sort((a, b) => a - b);
    if (clean.length > 0) return clean;
  }
  const fallback =
    Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 3
      ? q.correctIndex
      : 0;
  return [fallback];
}

export function isMultiSelectQuestion(q: Pick<McqQuestion, 'questionType' | 'correctIndex' | 'correctIndices'>): boolean {
  if (q.questionType === 'multi') return true;
  return getCorrectIndices(q).length > 1;
}

export function setsEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  return sa.every((v, idx) => v === sb[idx]);
}

export function gradeQuestionResponse(params: {
  question: McqQuestion;
  selectedIndices: number[];
  marksSingle: number;
  marksMulti: number;
  negativeMarking: number;
  multiPartialCredit: boolean;
}): { isCorrect: boolean; isUnanswered: boolean; scoreEarned: number; maxMarks: number } {
  const { question, marksSingle, marksMulti, negativeMarking, multiPartialCredit } = params;
  const correct = getCorrectIndices(question);
  const isMulti = isMultiSelectQuestion(question);
  const maxMarks = isMulti ? marksMulti : marksSingle;
  const selected = Array.from(
    new Set(params.selectedIndices.filter((i) => Number.isInteger(i) && i >= 0 && i <= 3))
  ).sort((a, b) => a - b);

  if (selected.length === 0) {
    return { isCorrect: false, isUnanswered: true, scoreEarned: 0, maxMarks };
  }

  if (!isMulti) {
    const ok = selected.length === 1 && selected[0] === correct[0];
    return {
      isCorrect: ok,
      isUnanswered: false,
      scoreEarned: ok ? maxMarks : -negativeMarking,
      maxMarks,
    };
  }

  // Multi-select grading
  if (setsEqual(selected, correct)) {
    return { isCorrect: true, isUnanswered: false, scoreEarned: maxMarks, maxMarks };
  }

  if (!multiPartialCredit) {
    return { isCorrect: false, isUnanswered: false, scoreEarned: -negativeMarking, maxMarks };
  }

  // Proportional partial credit: reward correct selections, deduct wrong selections, floor at 0
  let hits = 0;
  let wrongPicks = 0;
  for (const s of selected) {
    if (correct.includes(s)) hits++;
    else wrongPicks++;
  }
  const perCorrect = maxMarks / Math.max(1, correct.length);
  const earned = Math.max(0, Number(((hits - wrongPicks) * perCorrect).toFixed(2)));
  return { isCorrect: false, isUnanswered: false, scoreEarned: earned, maxMarks };
}

export function sanitizeQuestions(raw: McqQuestion[]): McqQuestion[] {
  return raw.slice(0, FIELD_LIMITS.maxQuestions).map((q, idx) => {
    const cleanId = isValidId(q.id) ? q.id : `q_${idx + 1}_${Date.now().toString(36)}`;
    const cleanOpts = [0, 1, 2, 3].map(
      (i) =>
        String(q.options[i] ?? `Option ${String.fromCharCode(65 + i)}`)
          .trim()
          .slice(0, FIELD_LIMITS.optionMax) || `Option ${String.fromCharCode(65 + i)}`
    );

    const correctList = getCorrectIndices(q);
    const qType: QuestionType =
      q.questionType === 'multi' || correctList.length > 1 ? 'multi' : 'single';

    const finalCorrectIndices =
      qType === 'multi' && correctList.length >= 2
        ? correctList
        : [correctList[0] ?? 0];

    const difficulty =
      q.difficulty === 'easy' || q.difficulty === 'medium' || q.difficulty === 'hard'
        ? q.difficulty
        : 'medium';
    const origin = q.origin === 'extracted' || q.origin === 'generated' ? q.origin : 'generated';

    return {
      id: cleanId,
      prompt: String(q.prompt || '').trim().slice(0, FIELD_LIMITS.promptMax) || `Question ${idx + 1}`,
      options: cleanOpts,
      questionType: qType,
      correctIndex: finalCorrectIndices[0],
      correctIndices: finalCorrectIndices,
      explanation: String(q.explanation || '').trim().slice(0, FIELD_LIMITS.explanationMax),
      topic: String(q.topic || 'General').trim().slice(0, FIELD_LIMITS.topicMax) || 'General',
      difficulty,
      origin,
    };
  });
}

export function clampQuizConfig(input: {
  title: string;
  subject: string;
  description: string;
  sourceType: QuizSourceType;
  sourceFileName: string;
  durationMinutes: number;
  difficulty: DifficultyLevel;
  negativeMarking: number;
  marksPerQuestion: number;
  marksPerMulti?: number;
  multiPartialCredit?: boolean;
  passingPercent: number;
  creatorDisplayName: string;
}) {
  const title = input.title.trim().slice(0, FIELD_LIMITS.titleMax);
  const subject = input.subject.trim().slice(0, FIELD_LIMITS.subjectMax) || 'General';
  const description = input.description.trim().slice(0, FIELD_LIMITS.descriptionMax);
  const sourceFileName =
    input.sourceFileName.trim().slice(0, FIELD_LIMITS.sourceFileNameMax) || 'Uploaded material';
  const creatorDisplayName =
    input.creatorDisplayName.trim().slice(0, FIELD_LIMITS.displayNameMax) || 'Educator';

  const durationMinutes = Math.min(
    FIELD_LIMITS.maxDurationMinutes,
    Math.max(FIELD_LIMITS.minDurationMinutes, Math.round(Number(input.durationMinutes) || 15))
  );
  const marksPerQuestion = Math.min(
    FIELD_LIMITS.maxMarksPerQuestion,
    Math.max(0.5, Number(input.marksPerQuestion) || 1)
  );
  const marksPerMulti = Math.min(
    FIELD_LIMITS.maxMarksPerQuestion,
    Math.max(0.5, Number(input.marksPerMulti) || marksPerQuestion * 2)
  );
  const negativeMarking = Math.min(
    FIELD_LIMITS.maxNegativeMarking,
    Math.max(0, Number(input.negativeMarking) || 0)
  );
  const passingPercent = Math.min(
    FIELD_LIMITS.maxPassingPercent,
    Math.max(FIELD_LIMITS.minPassingPercent, Math.round(Number(input.passingPercent) || 60))
  );

  return {
    title,
    subject,
    description,
    sourceType: input.sourceType,
    sourceFileName,
    durationMinutes,
    difficulty: input.difficulty,
    marksPerQuestion,
    marksPerMulti,
    multiPartialCredit: Boolean(input.multiPartialCredit ?? true),
    negativeMarking,
    passingPercent,
    creatorDisplayName,
  };
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function prepareExamQuestions(
  questions: McqQuestion[],
  shuffleQuestions: boolean,
  shuffleOptions: boolean
): McqQuestion[] {
  const ordered = shuffleQuestions ? shuffleArray(questions) : [...questions];
  if (!shuffleOptions) return ordered;

  return ordered.map((q) => {
    const correctSet = new Set(getCorrectIndices(q));
    const tagged = q.options.map((text, idx) => ({
      text,
      isCorrect: correctSet.has(idx),
    }));
    const mixed = shuffleArray(tagged);
    const nextCorrectIndices = mixed
      .map((m, i) => (m.isCorrect ? i : -1))
      .filter((i) => i >= 0);

    return {
      ...q,
      options: mixed.map((m) => m.text),
      correctIndex: nextCorrectIndices[0] ?? 0,
      correctIndices: nextCorrectIndices,
    };
  });
}

export function formatDurationClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationHuman(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  if (clamped < 60) return `${clamped}s`;
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
