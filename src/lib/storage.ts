import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  limit,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  Timestamp,
  increment,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './firebase';
import {
  QuizMeta,
  QuizFull,
  McqQuestion,
  AttemptRecord,
  AttemptAnswer,
  DifficultyLevel,
  QuizSourceType,
  RetryMode,
  ProjectMeta,
  ProjectMaterial,
  MaterialCategory,
  AppAccessConfig,
  AppReleaseConfig,
  ApprovedUserRecord,
  AdminNoteRecord,
  DEFAULT_APP_ACCESS_CONFIG,
  DEFAULT_APP_RELEASE_CONFIG,
  FIELD_LIMITS,
} from '../types/quiz';
import { clampQuizConfig, generateSafeId, sanitizeQuestions } from './validation';
import { sanitizeOptionalHttpsUrl } from './appVersion';
import { resolveApiUrl } from './api';

const LOCAL_ATTEMPTS_KEY = 'testforge_guest_attempts_v1';

function toDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function mapQuizDoc(id: string, data: Record<string, unknown>): QuizMeta {
  const marksSingle = Number(data.marksPerQuestion ?? 1);
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    creatorDisplayName: String(data.creatorDisplayName ?? 'Educator'),
    title: String(data.title ?? 'Untitled Test'),
    subject: String(data.subject ?? 'General'),
    description: String(data.description ?? ''),
    sourceType: (data.sourceType as QuizSourceType) ?? 'pdf',
    sourceFileName: String(data.sourceFileName ?? ''),
    durationMinutes: Number(data.durationMinutes ?? 15),
    questionCount: Number(data.questionCount ?? 0),
    difficulty: (data.difficulty as DifficultyLevel) ?? 'mixed',
    negativeMarking: Number(data.negativeMarking ?? 0),
    marksPerQuestion: marksSingle,
    marksPerMulti: data.marksPerMulti !== undefined ? Number(data.marksPerMulti) : marksSingle * 2,
    multiPartialCredit:
      data.multiPartialCredit !== undefined ? Boolean(data.multiPartialCredit) : true,
    passingPercent: Number(data.passingPercent ?? 60),
    shuffleQuestions: Boolean(data.shuffleQuestions ?? false),
    shuffleOptions: Boolean(data.shuffleOptions ?? false),
    isShared: Boolean(data.isShared ?? false),
    projectId: data.projectId ? String(data.projectId) : undefined,
    projectName: data.projectName ? String(data.projectName) : undefined,
    paperPatternSummary: data.paperPatternSummary ? String(data.paperPatternSummary) : undefined,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapProjectDoc(id: string, data: Record<string, unknown>): ProjectMeta {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? 'Untitled Project'),
    subject: String(data.subject ?? 'General'),
    description: String(data.description ?? ''),
    defaultSingleCount: Number(data.defaultSingleCount ?? 15),
    defaultMultiCount: Number(data.defaultMultiCount ?? 5),
    defaultDurationMinutes: Number(data.defaultDurationMinutes ?? 30),
    defaultMarksSingle: Number(data.defaultMarksSingle ?? 1),
    defaultMarksMulti: Number(data.defaultMarksMulti ?? 2),
    defaultNegativeMarking: Number(data.defaultNegativeMarking ?? 0),
    defaultMultiPartialCredit: Boolean(data.defaultMultiPartialCredit ?? true),
    defaultPassingPercent: Number(data.defaultPassingPercent ?? 60),
    defaultDifficulty: (data.defaultDifficulty as DifficultyLevel) ?? 'mixed',
    patternNotes: String(data.patternNotes ?? ''),
    materialCount: Number(data.materialCount ?? 0),
    totalSizeBytes: Number(data.totalSizeBytes ?? 0),
    isShared: Boolean(data.isShared ?? false),
    ownerDisplayName: data.ownerDisplayName ? String(data.ownerDisplayName) : undefined,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapMaterialDoc(id: string, data: Record<string, unknown>): ProjectMaterial {
  return {
    id,
    projectId: String(data.projectId ?? ''),
    ownerId: String(data.ownerId ?? ''),
    fileName: String(data.fileName ?? 'Document'),
    mimeType: String(data.mimeType ?? 'application/pdf'),
    category: (data.category as MaterialCategory) ?? 'book',
    sizeBytes: Number(data.sizeBytes ?? 0),
    chapters: Array.isArray(data.chapters) ? data.chapters.map(String) : [],
    summary: String(data.summary ?? ''),
    keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints.map(String) : [],
    extractedMcqCount: Number(data.extractedMcqCount ?? 0),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapAttemptDoc(id: string, data: Record<string, unknown>): AttemptRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    quizId: String(data.quizId ?? ''),
    quizTitle: String(data.quizTitle ?? 'Untitled Test'),
    quizSubject: String(data.quizSubject ?? 'General'),
    participantName: String(data.participantName ?? 'Student'),
    attemptNumber: Number(data.attemptNumber ?? 1),
    isRetry: Boolean(data.isRetry ?? false),
    retryMode: (data.retryMode as RetryMode) ?? 'full',
    correctCount: Number(data.correctCount ?? 0),
    incorrectCount: Number(data.incorrectCount ?? 0),
    unansweredCount: Number(data.unansweredCount ?? 0),
    totalQuestions: Number(data.totalQuestions ?? 0),
    scorePercent: Number(data.scorePercent ?? 0),
    marksObtained: Number(data.marksObtained ?? 0),
    maxMarks: Number(data.maxMarks ?? 0),
    passingPercent: Number(data.passingPercent ?? 60),
    passed: Boolean(data.passed ?? false),
    timeTakenSeconds: Number(data.timeTakenSeconds ?? 0),
    durationMinutes: Number(data.durationMinutes ?? 15),
    answers: Array.isArray(data.answers) ? (data.answers as AttemptAnswer[]) : [],
    status: 'completed',
    createdAt: toDate(data.createdAt),
  };
}

export async function ensureUserProfile(uid: string, displayName: string): Promise<void> {
  const path = `users/${uid}`;
  const cleanName =
    (displayName || 'Educator').trim().slice(0, FIELD_LIMITS.displayNameMax) || 'Educator';
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---- Projects ----
export interface CreateProjectInput {
  name: string;
  subject: string;
  description: string;
  defaultSingleCount?: number;
  defaultMultiCount?: number;
  defaultDurationMinutes?: number;
  defaultMarksSingle?: number;
  defaultMarksMulti?: number;
  defaultNegativeMarking?: number;
  defaultMultiPartialCredit?: boolean;
  defaultPassingPercent?: number;
  defaultDifficulty?: DifficultyLevel;
  patternNotes?: string;
}

export async function createProject(input: CreateProjectInput): Promise<ProjectMeta> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google to create a project.');

  const projectId = generateSafeId('prj');
  const name = input.name.trim().slice(0, FIELD_LIMITS.projectNameMax);
  const subject = input.subject.trim().slice(0, FIELD_LIMITS.subjectMax) || 'General';
  const description = input.description.trim().slice(0, FIELD_LIMITS.descriptionMax);
  const patternNotes = (input.patternNotes ?? '').trim().slice(0, FIELD_LIMITS.patternNotesMax);

  if (name.length < FIELD_LIMITS.projectNameMin) {
    throw new Error('Project name must be at least 2 characters.');
  }

  const defaults = {
    defaultSingleCount: Math.min(70, Math.max(0, Math.round(input.defaultSingleCount ?? 15))),
    defaultMultiCount: Math.min(40, Math.max(0, Math.round(input.defaultMultiCount ?? 5))),
    defaultDurationMinutes: Math.min(
      FIELD_LIMITS.maxDurationMinutes,
      Math.max(1, Math.round(input.defaultDurationMinutes ?? 30))
    ),
    defaultMarksSingle: Math.min(20, Math.max(0.5, Number(input.defaultMarksSingle ?? 1))),
    defaultMarksMulti: Math.min(20, Math.max(0.5, Number(input.defaultMarksMulti ?? 2))),
    defaultNegativeMarking: Math.min(10, Math.max(0, Number(input.defaultNegativeMarking ?? 0))),
    defaultMultiPartialCredit: Boolean(input.defaultMultiPartialCredit ?? true),
    defaultPassingPercent: Math.min(100, Math.max(0, Math.round(input.defaultPassingPercent ?? 60))),
    defaultDifficulty: (input.defaultDifficulty ?? 'mixed') as DifficultyLevel,
  };

  const ownerDisplayName =
    (user.displayName || 'Educator').trim().slice(0, FIELD_LIMITS.displayNameMax) || 'Educator';

  const path = `projects/${projectId}`;
  try {
    await setDoc(doc(db, 'projects', projectId), {
      id: projectId,
      ownerId: user.uid,
      ownerDisplayName,
      name,
      subject,
      description,
      ...defaults,
      patternNotes,
      materialCount: 0,
      totalSizeBytes: 0,
      isShared: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: projectId,
      ownerId: user.uid,
      ownerDisplayName,
      name,
      subject,
      description,
      ...defaults,
      patternNotes,
      materialCount: 0,
      totalSizeBytes: 0,
      isShared: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchProject(projectId: string): Promise<ProjectMeta | null> {
  const path = `projects/${projectId}`;
  try {
    const snap = await getDoc(doc(db, 'projects', projectId));
    if (!snap.exists()) return null;
    return mapProjectDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function updateProjectSharing(
  projectId: string,
  isShared: boolean
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google to update project sharing.');
  const ownerDisplayName =
    (user.displayName || 'Educator').trim().slice(0, FIELD_LIMITS.displayNameMax) || 'Educator';
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      isShared: Boolean(isShared),
      ownerDisplayName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listSharedProjectMaterials(projectId: string): Promise<ProjectMaterial[]> {
  const path = `projects/${projectId}/materials`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapMaterialDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch {
    return [];
  }
}

export async function cloneSharedProjectToMyAccount(
  sourceProject: ProjectMeta,
  sourceMaterials: ProjectMaterial[]
): Promise<ProjectMeta> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google to save a copy to your projects.');

  const cloned = await createProject({
    name: `${sourceProject.name} (Copy)`.slice(0, FIELD_LIMITS.projectNameMax),
    subject: sourceProject.subject,
    description: sourceProject.description,
    defaultSingleCount: sourceProject.defaultSingleCount,
    defaultMultiCount: sourceProject.defaultMultiCount,
    defaultDurationMinutes: sourceProject.defaultDurationMinutes,
    defaultMarksSingle: sourceProject.defaultMarksSingle,
    defaultMarksMulti: sourceProject.defaultMarksMulti,
    defaultNegativeMarking: sourceProject.defaultNegativeMarking,
    defaultMultiPartialCredit: sourceProject.defaultMultiPartialCredit,
    defaultPassingPercent: sourceProject.defaultPassingPercent,
    defaultDifficulty: sourceProject.defaultDifficulty,
    patternNotes: sourceProject.patternNotes,
  });

  let copiedCount = 0;
  let copiedBytes = 0;

  for (const mat of sourceMaterials) {
    const newMatId = generateSafeId('mat');
    const extractedQuestions =
      mat.extractedMcqCount > 0
        ? await fetchMaterialExtractedQuestions(sourceProject.id, mat.id)
        : [];
    await saveProjectMaterial({
      projectId: cloned.id,
      materialId: newMatId,
      fileName: mat.fileName,
      mimeType: mat.mimeType,
      category: mat.category,
      sizeBytes: mat.sizeBytes,
      chapters: mat.chapters,
      summary: mat.summary,
      keyPoints: mat.keyPoints,
      extractedQuestions,
    });
    copiedCount++;
    copiedBytes += mat.sizeBytes;
  }

  return {
    ...cloned,
    materialCount: copiedCount,
    totalSizeBytes: copiedBytes,
  };
}

export async function listMyProjects(uid: string): Promise<ProjectMeta[]> {
  const path = 'projects';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapProjectDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateProjectPattern(
  projectId: string,
  pattern: {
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
  }
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      defaultSingleCount: Math.min(70, Math.max(0, Math.round(pattern.defaultSingleCount))),
      defaultMultiCount: Math.min(40, Math.max(0, Math.round(pattern.defaultMultiCount))),
      defaultDurationMinutes: Math.min(300, Math.max(1, Math.round(pattern.defaultDurationMinutes))),
      defaultMarksSingle: Math.min(20, Math.max(0.5, Number(pattern.defaultMarksSingle))),
      defaultMarksMulti: Math.min(20, Math.max(0.5, Number(pattern.defaultMarksMulti))),
      defaultNegativeMarking: Math.min(10, Math.max(0, Number(pattern.defaultNegativeMarking))),
      defaultMultiPartialCredit: Boolean(pattern.defaultMultiPartialCredit),
      defaultPassingPercent: Math.min(100, Math.max(0, Math.round(pattern.defaultPassingPercent))),
      defaultDifficulty: pattern.defaultDifficulty,
      patternNotes: pattern.patternNotes.trim().slice(0, FIELD_LIMITS.patternNotesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveProjectMaterial(input: {
  projectId: string;
  materialId: string;
  fileName: string;
  mimeType: string;
  category: MaterialCategory;
  sizeBytes: number;
  chapters: string[];
  summary: string;
  keyPoints: string[];
  extractedQuestions: McqQuestion[];
}): Promise<ProjectMaterial> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google.');

  const cleanQuestions = sanitizeQuestions(input.extractedQuestions);
  const cleanChapters = input.chapters
    .map((c) => c.trim().slice(0, FIELD_LIMITS.chapterMax))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.maxChapters);
  const cleanKeyPoints = input.keyPoints
    .map((k) => k.trim().slice(0, FIELD_LIMITS.keyPointMax))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.maxKeyPoints);
  const cleanSummary = input.summary.trim().slice(0, FIELD_LIMITS.summaryMax);
  const cleanFileName = input.fileName.trim().slice(0, FIELD_LIMITS.sourceFileNameMax);
  const cleanMime = input.mimeType.trim().slice(0, 120) || 'application/pdf';
  const sizeBytes = Math.max(0, Math.round(input.sizeBytes));

  const path = `projects/${input.projectId}/materials/${input.materialId}`;
  try {
    const batch = writeBatch(db);
    const matRef = doc(db, 'projects', input.projectId, 'materials', input.materialId);
    const prjRef = doc(db, 'projects', input.projectId);

    batch.set(matRef, {
      id: input.materialId,
      projectId: input.projectId,
      ownerId: user.uid,
      fileName: cleanFileName,
      mimeType: cleanMime,
      category: input.category,
      sizeBytes,
      chapters: cleanChapters,
      summary: cleanSummary,
      keyPoints: cleanKeyPoints,
      extractedMcqCount: cleanQuestions.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (cleanQuestions.length > 0) {
      const bankRef = doc(
        db,
        'projects',
        input.projectId,
        'materials',
        input.materialId,
        'banks',
        'extracted'
      );
      batch.set(bankRef, {
        ownerId: user.uid,
        projectId: input.projectId,
        materialId: input.materialId,
        questions: cleanQuestions,
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(prjRef, {
      materialCount: increment(1),
      totalSizeBytes: increment(sizeBytes),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      id: input.materialId,
      projectId: input.projectId,
      ownerId: user.uid,
      fileName: cleanFileName,
      mimeType: cleanMime,
      category: input.category,
      sizeBytes,
      chapters: cleanChapters,
      summary: cleanSummary,
      keyPoints: cleanKeyPoints,
      extractedMcqCount: cleanQuestions.length,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listProjectMaterials(
  projectId: string,
  uid: string
): Promise<ProjectMaterial[]> {
  const path = `projects/${projectId}/materials`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapMaterialDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMaterialExtractedQuestions(
  projectId: string,
  materialId: string
): Promise<McqQuestion[]> {
  const path = `projects/${projectId}/materials/${materialId}/banks/extracted`;
  try {
    const snap = await getDoc(
      doc(db, 'projects', projectId, 'materials', materialId, 'banks', 'extracted')
    );
    if (!snap.exists()) return [];
    const data = snap.data() as Record<string, unknown>;
    return Array.isArray(data.questions) ? sanitizeQuestions(data.questions as McqQuestion[]) : [];
  } catch {
    return [];
  }
}

export async function deleteProjectMaterial(
  projectId: string,
  material: ProjectMaterial
): Promise<void> {
  const path = `projects/${projectId}/materials/${material.id}`;
  try {
    const batch = writeBatch(db);
    if (material.extractedMcqCount > 0) {
      batch.delete(
        doc(db, 'projects', projectId, 'materials', material.id, 'banks', 'extracted')
      );
    }
    batch.delete(doc(db, 'projects', projectId, 'materials', material.id));
    batch.update(doc(db, 'projects', projectId), {
      materialCount: increment(-1),
      totalSizeBytes: increment(-Math.max(0, material.sizeBytes)),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  // Best-effort disk cache cleanup
  fetch(resolveApiUrl(`/api/projects/${projectId}/materials/${material.id}`), {
    method: 'DELETE',
  }).catch(() => undefined);
}

export async function deleteProject(projectId: string, materials: ProjectMaterial[]): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    const batch = writeBatch(db);
    for (const mat of materials) {
      if (mat.extractedMcqCount > 0) {
        batch.delete(doc(db, 'projects', projectId, 'materials', mat.id, 'banks', 'extracted'));
      }
      batch.delete(doc(db, 'projects', projectId, 'materials', mat.id));
    }
    batch.delete(doc(db, 'projects', projectId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  fetch(resolveApiUrl(`/api/projects/${projectId}`), { method: 'DELETE' }).catch(() => undefined);
}

// ---- Quizzes ----
export interface CreateQuizInput {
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
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  isShared: boolean;
  projectId?: string;
  projectName?: string;
  paperPatternSummary?: string;
  questions: McqQuestion[];
}

export async function createQuiz(input: CreateQuizInput): Promise<QuizFull> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google to save and share quizzes.');

  const quizId = generateSafeId('qz');
  const cleanQuestions = sanitizeQuestions(input.questions);
  if (cleanQuestions.length === 0) {
    throw new Error('At least one question is required to create a quiz.');
  }

  const meta = clampQuizConfig({
    ...input,
    creatorDisplayName: user.displayName || 'Educator',
  });

  if (meta.title.length < FIELD_LIMITS.titleMin) {
    throw new Error('Quiz title must be at least 2 characters.');
  }

  const quizPath = `quizzes/${quizId}`;
  const bankPath = `quizzes/${quizId}/banks/main`;

  try {
    const batch = writeBatch(db);
    const quizRef = doc(db, 'quizzes', quizId);
    const bankRef = doc(db, 'quizzes', quizId, 'banks', 'main');

    const docPayload: Record<string, unknown> = {
      id: quizId,
      ownerId: user.uid,
      creatorDisplayName: meta.creatorDisplayName,
      title: meta.title,
      subject: meta.subject,
      description: meta.description,
      sourceType: meta.sourceType,
      sourceFileName: meta.sourceFileName,
      durationMinutes: meta.durationMinutes,
      questionCount: cleanQuestions.length,
      difficulty: meta.difficulty,
      negativeMarking: meta.negativeMarking,
      marksPerQuestion: meta.marksPerQuestion,
      marksPerMulti: meta.marksPerMulti,
      multiPartialCredit: meta.multiPartialCredit,
      passingPercent: meta.passingPercent,
      shuffleQuestions: Boolean(input.shuffleQuestions),
      shuffleOptions: Boolean(input.shuffleOptions),
      isShared: Boolean(input.isShared),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (input.projectId) {
      docPayload.projectId = input.projectId.slice(0, FIELD_LIMITS.idMax);
    }
    if (input.projectName) {
      docPayload.projectName = input.projectName.trim().slice(0, FIELD_LIMITS.projectNameMax);
    }
    if (input.paperPatternSummary) {
      docPayload.paperPatternSummary = input.paperPatternSummary.trim().slice(0, 200);
    }

    batch.set(quizRef, docPayload);
    batch.set(bankRef, {
      ownerId: user.uid,
      quizId,
      questions: cleanQuestions,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      id: quizId,
      ownerId: user.uid,
      ...meta,
      questionCount: cleanQuestions.length,
      shuffleQuestions: Boolean(input.shuffleQuestions),
      shuffleOptions: Boolean(input.shuffleOptions),
      isShared: Boolean(input.isShared),
      projectId: input.projectId,
      projectName: input.projectName,
      paperPatternSummary: input.paperPatternSummary,
      questions: cleanQuestions,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${quizPath} + ${bankPath}`);
  }
}

export async function listMyQuizzes(uid: string): Promise<QuizMeta[]> {
  const path = 'quizzes';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapQuizDoc(d.id, d.data() as Record<string, unknown>));
    return items.sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchQuizFull(quizId: string): Promise<QuizFull | null> {
  const quizPath = `quizzes/${quizId}`;
  const bankPath = `quizzes/${quizId}/banks/main`;
  try {
    const quizSnap = await getDoc(doc(db, 'quizzes', quizId));
    if (!quizSnap.exists()) return null;

    const bankSnap = await getDoc(doc(db, 'quizzes', quizId, 'banks', 'main'));
    const meta = mapQuizDoc(quizSnap.id, quizSnap.data() as Record<string, unknown>);
    const bankData = bankSnap.exists() ? (bankSnap.data() as Record<string, unknown>) : null;
    const questions =
      bankData && Array.isArray(bankData.questions)
        ? sanitizeQuestions(bankData.questions as McqQuestion[])
        : [];

    return { ...meta, questions };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${quizPath} / ${bankPath}`);
  }
}

export async function updateQuizSharing(quizId: string, isShared: boolean): Promise<void> {
  const path = `quizzes/${quizId}`;
  try {
    await updateDoc(doc(db, 'quizzes', quizId), {
      isShared: Boolean(isShared),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuiz(quizId: string): Promise<void> {
  const path = `quizzes/${quizId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'quizzes', quizId, 'banks', 'main'));
    batch.delete(doc(db, 'quizzes', quizId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Attempts ----
export interface SaveAttemptInput {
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
}

export function loadLocalGuestAttempts(): AttemptRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ATTEMPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      createdAt: item.createdAt ? new Date(item.createdAt) : null,
    }));
  } catch {
    return [];
  }
}

function saveLocalGuestAttempt(record: AttemptRecord): void {
  try {
    const existing = loadLocalGuestAttempts();
    const next = [record, ...existing].slice(0, 50);
    localStorage.setItem(
      LOCAL_ATTEMPTS_KEY,
      JSON.stringify(
        next.map((a) => ({
          ...a,
          createdAt: a.createdAt ? a.createdAt.toISOString() : new Date().toISOString(),
        }))
      )
    );
  } catch {
    // ignore storage quota errors
  }
}

export async function saveAttemptRecord(input: SaveAttemptInput): Promise<AttemptRecord> {
  const user = auth.currentUser;
  const attemptId = generateSafeId('at');
  const cleanAnswers = input.answers.slice(0, FIELD_LIMITS.maxQuestions).map((a) => {
    const selList = Array.isArray(a.selectedIndices)
      ? Array.from(new Set(a.selectedIndices.filter((n) => Number.isInteger(n) && n >= 0 && n <= 3))).sort(
          (x, y) => x - y
        )
      : a.selectedIndex >= 0
        ? [a.selectedIndex]
        : [];
    const corList = Array.isArray(a.correctIndices) && a.correctIndices.length > 0
      ? Array.from(new Set(a.correctIndices.filter((n) => Number.isInteger(n) && n >= 0 && n <= 3))).sort(
          (x, y) => x - y
        )
      : [a.correctIndex >= 0 && a.correctIndex <= 3 ? a.correctIndex : 0];

    return {
      questionId: String(a.questionId).slice(0, FIELD_LIMITS.idMax),
      selectedIndex: selList.length > 0 ? selList[0] : -1,
      selectedIndices: selList,
      correctIndex: corList[0],
      correctIndices: corList,
      isCorrect: Boolean(a.isCorrect),
      flagged: Boolean(a.flagged),
      scoreEarned: Number((a.scoreEarned ?? 0).toFixed(2)),
    };
  });

  const payloadBase = {
    id: attemptId,
    quizId: input.quizId,
    quizTitle: input.quizTitle.trim().slice(0, FIELD_LIMITS.titleMax) || 'Untitled Test',
    quizSubject: input.quizSubject.trim().slice(0, FIELD_LIMITS.subjectMax) || 'General',
    participantName: input.participantName.trim().slice(0, FIELD_LIMITS.displayNameMax) || 'Student',
    attemptNumber: Math.max(1, Math.round(input.attemptNumber)),
    isRetry: Boolean(input.isRetry),
    retryMode: input.retryMode,
    correctCount: Math.max(0, Math.round(input.correctCount)),
    incorrectCount: Math.max(0, Math.round(input.incorrectCount)),
    unansweredCount: Math.max(0, Math.round(input.unansweredCount)),
    totalQuestions: Math.max(1, Math.round(input.totalQuestions)),
    scorePercent: Math.min(100, Math.max(-100, Number(input.scorePercent.toFixed(1)))),
    marksObtained: Number(input.marksObtained.toFixed(2)),
    maxMarks: Number(input.maxMarks.toFixed(2)),
    passingPercent: Math.min(100, Math.max(0, Math.round(input.passingPercent))),
    passed: Boolean(input.passed),
    timeTakenSeconds: Math.max(0, Math.round(input.timeTakenSeconds)),
    durationMinutes: Math.max(1, Math.round(input.durationMinutes)),
    answers: cleanAnswers,
    status: 'completed' as const,
  };

  if (!user) {
    const guestRecord: AttemptRecord = {
      ...payloadBase,
      ownerId: 'guest',
      createdAt: new Date(),
    };
    saveLocalGuestAttempt(guestRecord);
    return guestRecord;
  }

  const path = `attempts/${attemptId}`;
  try {
    await setDoc(doc(db, 'attempts', attemptId), {
      ...payloadBase,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
    });
    return {
      ...payloadBase,
      ownerId: user.uid,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listMyAttempts(uid: string): Promise<AttemptRecord[]> {
  const path = 'attempts';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapAttemptDoc(d.id, d.data() as Record<string, unknown>));
    return items.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteAttempt(attemptId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    try {
      const next = loadLocalGuestAttempts().filter((a) => a.id !== attemptId);
      localStorage.setItem(
        LOCAL_ATTEMPTS_KEY,
        JSON.stringify(
          next.map((a) => ({
            ...a,
            createdAt: a.createdAt ? a.createdAt.toISOString() : new Date().toISOString(),
          }))
        )
      );
    } catch {
      // ignore
    }
    return;
  }
  const path = `attempts/${attemptId}`;
  try {
    await deleteDoc(doc(db, 'attempts', attemptId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Access Approval & Developer Contact Settings ----
const EMAIL_KEY_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function normalizeEmailKey(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const norm = normalizeEmailKey(email);
  return norm.length >= 5 && norm.length <= 160 && EMAIL_KEY_REGEX.test(norm);
}

export async function fetchAppAccessConfig(): Promise<AppAccessConfig> {
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'access'));
    if (!snap.exists()) return DEFAULT_APP_ACCESS_CONFIG;
    const data = snap.data() as Record<string, unknown>;
    return {
      developerName:
        String(data.developerName ?? DEFAULT_APP_ACCESS_CONFIG.developerName).trim() || 'Hf',
      contactEmail:
        String(data.contactEmail ?? DEFAULT_APP_ACCESS_CONFIG.contactEmail).trim() ||
        DEFAULT_APP_ACCESS_CONFIG.contactEmail,
      whatsappNumber: String(data.whatsappNumber ?? '').trim(),
      updatedAt: toDate(data.updatedAt),
    };
  } catch {
    return DEFAULT_APP_ACCESS_CONFIG;
  }
}

export async function saveAppAccessConfig(input: {
  developerName: string;
  contactEmail: string;
  whatsappNumber: string;
}): Promise<AppAccessConfig> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as the developer first.');

  const developerName = input.developerName.trim().slice(0, 80) || 'Hf';
  const contactEmail = normalizeEmailKey(input.contactEmail);
  const whatsappNumber = input.whatsappNumber.replace(/[^\d+\-\s]/g, '').trim().slice(0, 25);

  if (!isValidEmailAddress(contactEmail)) {
    throw new Error('Please enter a valid contact email address.');
  }

  const path = 'appConfig/access';
  try {
    await setDoc(doc(db, 'appConfig', 'access'), {
      developerName,
      contactEmail,
      whatsappNumber,
      updatedAt: serverTimestamp(),
    });
    return {
      developerName,
      contactEmail,
      whatsappNumber,
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function checkUserApproval(email: string): Promise<boolean> {
  const key = normalizeEmailKey(email);
  if (!isValidEmailAddress(key)) return false;
  try {
    const snap = await getDoc(doc(db, 'approvedUsers', key));
    if (!snap.exists()) return false;
    const data = snap.data() as Record<string, unknown>;
    return data.status === 'approved';
  } catch {
    return false;
  }
}

function mapApprovedUserDoc(id: string, data: Record<string, unknown>): ApprovedUserRecord {
  return {
    email: String(data.email ?? id),
    fullName: String(data.fullName ?? 'User'),
    phone: String(data.phone ?? ''),
    status: data.status === 'revoked' ? 'revoked' : 'approved',
    notes: String(data.notes ?? ''),
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function listApprovedUsers(): Promise<ApprovedUserRecord[]> {
  const path = 'approvedUsers';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapApprovedUserDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertApprovedUser(input: {
  email: string;
  fullName: string;
  phone?: string;
  notes?: string;
  status?: 'approved' | 'revoked';
}): Promise<ApprovedUserRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as the developer first.');

  const emailKey = normalizeEmailKey(input.email);
  if (!isValidEmailAddress(emailKey)) {
    throw new Error('Please enter a valid Google email address.');
  }
  const fullName = input.fullName.trim().slice(0, 100);
  if (fullName.length < 1) {
    throw new Error('Please enter the user’s full name.');
  }
  const phone = (input.phone ?? '').trim().slice(0, 30);
  const notes = (input.notes ?? '').trim().slice(0, 240);
  const status = input.status === 'revoked' ? 'revoked' : 'approved';

  const path = `approvedUsers/${emailKey}`;
  try {
    const ref = doc(db, 'approvedUsers', emailKey);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        fullName,
        phone,
        status,
        notes,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      const existingData = existingSnap.data() as Record<string, unknown>;
      return {
        email: emailKey,
        fullName,
        phone,
        status,
        notes,
        updatedBy: user.uid,
        createdAt: toDate(existingData.createdAt) ?? new Date(),
        updatedAt: new Date(),
      };
    }

    await setDoc(ref, {
      email: emailKey,
      fullName,
      phone,
      status,
      notes,
      updatedBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      email: emailKey,
      fullName,
      phone,
      status,
      notes,
      updatedBy: user.uid,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateApprovedUserStatus(
  record: ApprovedUserRecord,
  status: 'approved' | 'revoked'
): Promise<ApprovedUserRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as the developer first.');

  const path = `approvedUsers/${record.email}`;
  try {
    await updateDoc(doc(db, 'approvedUsers', record.email), {
      fullName: record.fullName,
      phone: record.phone,
      status,
      notes: record.notes,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    return { ...record, status, updatedBy: user.uid, updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteApprovedUser(emailKey: string): Promise<void> {
  const key = normalizeEmailKey(emailKey);
  const path = `approvedUsers/${key}`;
  try {
    await deleteDoc(doc(db, 'approvedUsers', key));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToUserApproval(
  email: string,
  onUpdate: (approved: boolean) => void
): Unsubscribe {
  const key = normalizeEmailKey(email);
  if (!isValidEmailAddress(key)) {
    onUpdate(false);
    return () => undefined;
  }
  return onSnapshot(
    doc(db, 'approvedUsers', key),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(false);
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      onUpdate(data.status === 'approved');
    },
    () => {
      // Silently fail back to unapproved if permission denied or offline
      onUpdate(false);
    }
  );
}

// ---- App Release & Mandatory Update Config (/appConfig/release) ----
function mapAppReleaseDoc(data: Record<string, unknown>): AppReleaseConfig {
  const versionCodeNum = Number(data.versionCode);
  return {
    versionCode:
      Number.isInteger(versionCodeNum) && versionCodeNum >= 1 ? versionCodeNum : 1,
    versionName: String(data.versionName ?? '1.0.1').trim().slice(0, 40) || '1.0.1',
    apkUrl: String(data.apkUrl ?? '').trim().slice(0, 600),
    releaseNotes: String(data.releaseNotes ?? '').trim().slice(0, 1000),
    requireUpdate: Boolean(data.requireUpdate),
    updatedBy: String(data.updatedBy ?? ''),
    updatedAt: toDate(data.updatedAt),
  };
}

export function subscribeToAppReleaseConfig(
  onUpdate: (release: AppReleaseConfig, existsInDb: boolean) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'appConfig', 'release'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_APP_RELEASE_CONFIG, false);
        return;
      }
      onUpdate(mapAppReleaseDoc(snap.data() as Record<string, unknown>), true);
    },
    () => {
      // Keep previous release state on transient error
    }
  );
}

export async function saveAppReleaseConfig(input: {
  versionCode: number;
  versionName: string;
  apkUrl?: string;
  releaseNotes?: string;
  requireUpdate: boolean;
}): Promise<AppReleaseConfig> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as the developer first.');

  const versionCode = Math.max(1, Math.min(1000000, Math.round(Number(input.versionCode) || 1)));
  const versionName = input.versionName.trim().slice(0, 40) || `1.0.${versionCode}`;
  const apkUrl = sanitizeOptionalHttpsUrl(input.apkUrl);
  const releaseNotes = (input.releaseNotes ?? '').trim().slice(0, 1000);
  const requireUpdate = Boolean(input.requireUpdate);

  const path = 'appConfig/release';
  try {
    await setDoc(doc(db, 'appConfig', 'release'), {
      versionCode,
      versionName,
      apkUrl,
      releaseNotes,
      requireUpdate,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    return {
      versionCode,
      versionName,
      apkUrl,
      releaseNotes,
      requireUpdate,
      updatedBy: user.uid,
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---- Admin Broadcast Notes / Announcements ----
function mapAdminNoteDoc(id: string, data: Record<string, unknown>): AdminNoteRecord {
  const apkUrl = typeof data.apkUrl === 'string' ? data.apkUrl.trim() : '';
  const versionName = typeof data.versionName === 'string' ? data.versionName.trim() : '';
  return {
    id: String(data.id ?? id),
    title: String(data.title ?? 'Announcement'),
    message: String(data.message ?? ''),
    authorId: String(data.authorId ?? ''),
    authorName: String(data.authorName ?? 'Hf'),
    isPublic: Boolean(data.isPublic ?? true),
    ...(apkUrl ? { apkUrl } : {}),
    ...(versionName ? { versionName } : {}),
    createdAt: toDate(data.createdAt),
  };
}

export function subscribeToAdminNotes(
  onUpdate: (notes: AdminNoteRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'announcements'), where('isPublic', '==', true), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapAdminNoteDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      onUpdate(items);
    },
    () => {
      // Keep current notes list on transient error
    }
  );
}

export async function createAdminNote(input: {
  title: string;
  message: string;
  authorName?: string;
  apkUrl?: string;
  versionName?: string;
}): Promise<AdminNoteRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as the developer first.');

  const title = input.title.trim().slice(0, 120);
  const message = input.message.trim().slice(0, 1500);
  if (title.length < 1) throw new Error('Please enter a note title.');
  if (message.length < 1) throw new Error('Please enter a message for users.');

  const apkUrl = sanitizeOptionalHttpsUrl(input.apkUrl);
  const versionName = (input.versionName ?? '').trim().slice(0, 40);

  const authorName =
    (input.authorName || user.displayName || 'Hf').trim().slice(0, 80) || 'Hf';
  const noteId = generateSafeId('note');
  const path = `announcements/${noteId}`;

  const payload: Record<string, unknown> = {
    id: noteId,
    title,
    message,
    authorId: user.uid,
    authorName,
    isPublic: true,
    createdAt: serverTimestamp(),
  };
  if (apkUrl) payload.apkUrl = apkUrl;
  if (versionName) payload.versionName = versionName;

  try {
    await setDoc(doc(db, 'announcements', noteId), payload);
    return {
      id: noteId,
      title,
      message,
      authorId: user.uid,
      authorName,
      isPublic: true,
      ...(apkUrl ? { apkUrl } : {}),
      ...(versionName ? { versionName } : {}),
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAdminNote(noteId: string): Promise<void> {
  const path = `announcements/${noteId}`;
  try {
    await deleteDoc(doc(db, 'announcements', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


