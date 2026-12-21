import { useState, useEffect, useRef, useMemo, ChangeEvent, DragEvent } from 'react';
import {
  FolderOpen,
  Plus,
  Upload,
  FileText,
  Trash2,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Loader2,
  Check,
  Play,
  Share2,
  BookOpen,
  Save,
  RotateCcw,
  AlertCircle,
  X,
  Globe,
} from 'lucide-react';
import {
  ProjectMeta,
  ProjectMaterial,
  MaterialCategory,
  MATERIAL_CATEGORY_LABELS,
  DifficultyLevel,
  ProjectScopeMode,
  QuizMeta,
  GeneratedQuizDraft,
  FIELD_LIMITS,
} from '../types/quiz';
import {
  createProject,
  updateProjectPattern,
  listProjectMaterials,
  saveProjectMaterial,
  fetchMaterialExtractedQuestions,
  deleteProjectMaterial,
  deleteProject,
} from '../lib/storage';
import { formatBytes, generateSafeId } from '../lib/validation';
import { fetchJsonWithRetry } from '../lib/api';

interface UploadQueueItem {
  id: string;
  fileName: string;
  sizeBytes: number;
  category: MaterialCategory;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

interface ProjectsViewProps {
  isSignedIn: boolean;
  userUid: string | null;
  projects: ProjectMeta[];
  projectsLoading: boolean;
  quizzes: QuizMeta[];
  attemptCountsByQuiz: Record<string, number>;
  onSignIn: () => void;
  onProjectsChange: (next: ProjectMeta[]) => void;
  onDraftReady: (draft: GeneratedQuizDraft) => void;
  onStartQuiz: (quizId: string) => void;
  onOpenShare: (quiz: QuizMeta) => void;
  onOpenShareProject: (project: ProjectMeta) => void;
  onDeleteQuiz: (quizId: string) => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

const CATEGORIES: MaterialCategory[] = [
  'book',
  'assignment',
  'model_paper',
  'past_paper',
  'notes',
];

export function ProjectsView({
  isSignedIn,
  userUid,
  projects,
  projectsLoading,
  quizzes,
  attemptCountsByQuiz,
  onSignIn,
  onProjectsChange,
  onDraftReady,
  onStartQuiz,
  onOpenShare,
  onOpenShareProject,
  onDeleteQuiz,
  onNotify,
}: ProjectsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'materials' | 'generate' | 'tests'>('materials');

  // Create Project modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newSingleCount, setNewSingleCount] = useState(15);
  const [newMultiCount, setNewMultiCount] = useState(5);
  const [newDuration, setNewDuration] = useState(30);
  const [creating, setCreating] = useState(false);

  // Materials inside selected project
  const [materials, setMaterials] = useState<ProjectMaterial[]>([]);
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<MaterialCategory>('book');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MaterialCategory>('all');
  const [expandedMaterialId, setExpandedMaterialId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);

  // Delete project confirmation
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  // Paper pattern & generator state for active project
  const [scopeMode, setScopeMode] = useState<ProjectScopeMode>('full_mock');
  const [portionText, setPortionText] = useState('');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [singleCount, setSingleCount] = useState(15);
  const [multiCount, setMultiCount] = useState(5);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [marksSingle, setMarksSingle] = useState(1);
  const [marksMulti, setMarksMulti] = useState(2);
  const [negativeMarking, setNegativeMarking] = useState(0);
  const [multiPartialCredit, setMultiPartialCredit] = useState(true);
  const [passingPercent, setPassingPercent] = useState(60);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('mixed');
  const [patternNotes, setPatternNotes] = useState('');
  const [testTitleHint, setTestTitleHint] = useState('');

  const [savingPattern, setSavingPattern] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  // Sync pattern form when selecting a project
  useEffect(() => {
    if (!selectedProject) return;
    setSingleCount(selectedProject.defaultSingleCount);
    setMultiCount(selectedProject.defaultMultiCount);
    setDurationMinutes(selectedProject.defaultDurationMinutes);
    setMarksSingle(selectedProject.defaultMarksSingle);
    setMarksMulti(selectedProject.defaultMarksMulti);
    setNegativeMarking(selectedProject.defaultNegativeMarking);
    setMultiPartialCredit(selectedProject.defaultMultiPartialCredit);
    setPassingPercent(selectedProject.defaultPassingPercent);
    setDifficulty(selectedProject.defaultDifficulty);
    setPatternNotes(selectedProject.patternNotes);
    setGenerateError(null);
    setTestTitleHint('');
    setPortionText('');
  }, [selectedProject?.id]);

  // Load materials when project changes
  useEffect(() => {
    if (!selectedProjectId || !userUid) {
      setMaterials([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setMaterialsLoading(true);
      try {
        const list = await listProjectMaterials(selectedProjectId, userUid);
        if (!cancelled) {
          setMaterials(list);
          setSelectedMaterialIds(list.map((m) => m.id));
        }
      } catch {
        if (!cancelled) {
          onNotify('error', 'Could not load project materials.');
        }
      } finally {
        if (!cancelled) setMaterialsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedProjectId, userUid, onNotify]);

  const allChapters = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const m of materials) {
      for (const ch of m.chapters) {
        const key = ch.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          out.push(ch);
        }
      }
    }
    return out.slice(0, 35);
  }, [materials]);

  const projectQuizzes = useMemo(
    () => quizzes.filter((q) => q.projectId === selectedProjectId),
    [quizzes, selectedProjectId]
  );

  const filteredMaterials = useMemo(() => {
    if (categoryFilter === 'all') return materials;
    return materials.filter((m) => m.category === categoryFilter);
  }, [materials, categoryFilter]);

  async function handleCreateProject() {
    if (newName.trim().length < 2) {
      onNotify('error', 'Please enter a project name (at least 2 characters).');
      return;
    }
    setCreating(true);
    try {
      const created = await createProject({
        name: newName,
        subject: newSubject || newName,
        description: newDescription,
        defaultSingleCount: newSingleCount,
        defaultMultiCount: newMultiCount,
        defaultDurationMinutes: newDuration,
      });
      onProjectsChange([created, ...projects]);
      setSelectedProjectId(created.id);
      setActiveTab('materials');
      setShowCreateModal(false);
      setNewName('');
      setNewSubject('');
      setNewDescription('');
      onNotify('success', `Project "${created.name}" created. Upload your books and papers.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not create project.');
    } finally {
      setCreating(false);
    }
  }

  async function processFilesUpload(fileList: FileList | null) {
    if (!fileList || !selectedProject) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const allowed = new Set([
      'application/pdf',
      'text/plain',
      'text/markdown',
      'text/csv',
      'application/json',
      'image/png',
      'image/jpeg',
      'image/webp',
    ]);

    for (const file of files) {
      if (!allowed.has(file.type) && !/\.(pdf|txt|md|csv|json|png|jpg|jpeg|webp)$/i.test(file.name)) {
        onNotify('error', `${file.name} is not supported. Upload PDF, TXT, MD, PNG, JPG, or WEBP.`);
        continue;
      }
      if (file.size > FIELD_LIMITS.maxUploadBytes) {
        onNotify('error', `${file.name} exceeds the 100 MB per-file limit.`);
        continue;
      }

      const materialId = generateSafeId('mat');
      const queueItem: UploadQueueItem = {
        id: materialId,
        fileName: file.name,
        sizeBytes: file.size,
        category: uploadCategory,
        status: 'uploading',
      };
      setUploadQueue((prev) => [queueItem, ...prev]);

      try {
        const formData = new FormData();
        formData.append('materialId', materialId);
        formData.append('category', uploadCategory);
        formData.append('file', file);

        const data = await fetchJsonWithRetry<{
          fileName?: string;
          mimeType?: string;
          sizeBytes?: number;
          chapters?: string[];
          summary?: string;
          keyPoints?: string[];
          extractedQuestions?: Parameters<typeof saveProjectMaterial>[0]['extractedQuestions'];
        }>(
          `/api/projects/${selectedProject.id}/materials/upload`,
          {
            method: 'POST',
            body: formData,
          },
          {
            retries: 1,
            fallbackError: 'Upload failed.',
          }
        );

        const saved = await saveProjectMaterial({
          projectId: selectedProject.id,
          materialId,
          fileName: data.fileName || file.name,
          mimeType: data.mimeType || file.type || 'application/pdf',
          category: uploadCategory,
          sizeBytes: data.sizeBytes || file.size,
          chapters: data.chapters || [],
          summary: data.summary || '',
          keyPoints: data.keyPoints || [],
          extractedQuestions: data.extractedQuestions || [],
        });

        setMaterials((prev) => [saved, ...prev]);
        setSelectedMaterialIds((prev) => Array.from(new Set([...prev, saved.id])));
        onProjectsChange(
          projects.map((p) =>
            p.id === selectedProject.id
              ? {
                  ...p,
                  materialCount: p.materialCount + 1,
                  totalSizeBytes: p.totalSizeBytes + saved.sizeBytes,
                  updatedAt: new Date(),
                }
              : p
          )
        );
        setUploadQueue((prev) =>
          prev.map((q) => (q.id === materialId ? { ...q, status: 'done' } : q))
        );
        onNotify(
          'success',
          `Indexed "${saved.fileName}" (${saved.chapters.length} chapters, ${saved.extractedMcqCount} MCQs).`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to upload file.';
        setUploadQueue((prev) =>
          prev.map((q) => (q.id === materialId ? { ...q, status: 'error', error: msg } : q))
        );
        onNotify('error', msg);
      }
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    processFilesUpload(e.dataTransfer.files);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    processFilesUpload(e.target.files);
    e.target.value = '';
  }

  async function handleDeleteMaterial(mat: ProjectMaterial) {
    if (!selectedProject) return;
    try {
      await deleteProjectMaterial(selectedProject.id, mat);
      setMaterials((prev) => prev.filter((m) => m.id !== mat.id));
      setSelectedMaterialIds((prev) => prev.filter((id) => id !== mat.id));
      onProjectsChange(
        projects.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                materialCount: Math.max(0, p.materialCount - 1),
                totalSizeBytes: Math.max(0, p.totalSizeBytes - mat.sizeBytes),
                updatedAt: new Date(),
              }
            : p
        )
      );
      onNotify('info', `Removed "${mat.fileName}" from project.`);
    } catch {
      onNotify('error', 'Could not delete material.');
    }
  }

  async function handleConfirmDeleteProject() {
    if (!selectedProject) return;
    setDeletingProject(true);
    try {
      await deleteProject(selectedProject.id, materials);
      onProjectsChange(projects.filter((p) => p.id !== selectedProject.id));
      setSelectedProjectId(null);
      setConfirmDeleteProject(false);
      onNotify('info', 'Project and saved materials deleted.');
    } catch {
      onNotify('error', 'Could not delete project.');
    } finally {
      setDeletingProject(false);
    }
  }

  async function handleSavePattern() {
    if (!selectedProject) return;
    setSavingPattern(true);
    try {
      const pattern = {
        defaultSingleCount: singleCount,
        defaultMultiCount: multiCount,
        defaultDurationMinutes: durationMinutes,
        defaultMarksSingle: marksSingle,
        defaultMarksMulti: marksMulti,
        defaultNegativeMarking: negativeMarking,
        defaultMultiPartialCredit: multiPartialCredit,
        defaultPassingPercent: passingPercent,
        defaultDifficulty: difficulty,
        patternNotes,
      };
      await updateProjectPattern(selectedProject.id, pattern);
      onProjectsChange(
        projects.map((p) =>
          p.id === selectedProject.id ? { ...p, ...pattern, updatedAt: new Date() } : p
        )
      );
      onNotify('success', 'Saved paper pattern as default for this project.');
    } catch {
      onNotify('error', 'Could not save paper pattern.');
    } finally {
      setSavingPattern(false);
    }
  }

  function toggleChapterChip(chapter: string) {
    setPortionText((prev) => {
      const parts = prev
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const exists = parts.some((p) => p.toLowerCase() === chapter.toLowerCase());
      if (exists) {
        return parts.filter((p) => p.toLowerCase() !== chapter.toLowerCase()).join(', ');
      }
      return [...parts, chapter].join(', ');
    });
  }

  function toggleMaterialSelect(matId: string) {
    setSelectedMaterialIds((prev) =>
      prev.includes(matId) ? prev.filter((id) => id !== matId) : [...prev, matId]
    );
  }

  async function handleGenerateFromProject() {
    if (!selectedProject) return;
    setGenerateError(null);

    const chosen = materials.filter((m) => selectedMaterialIds.includes(m.id));
    if (chosen.length === 0) {
      setGenerateError('Select at least one saved book, assignment, or paper to generate from.');
      return;
    }
    if (singleCount + multiCount < 1 || singleCount + multiCount > 80) {
      setGenerateError('Total MCQs (single-choice + multi-select) must be between 1 and 80.');
      return;
    }
    if (scopeMode === 'portion' && portionText.trim().length < 2) {
      setGenerateError('Enter or select at least one chapter or topic for your portion test.');
      return;
    }

    setGenerating(true);
    try {
      // Load persisted extracted MCQ banks for each chosen material in parallel
      const materialPayloads = await Promise.all(
        chosen.map(async (m) => {
          const extractedQuestions =
            m.extractedMcqCount > 0
              ? await fetchMaterialExtractedQuestions(selectedProject.id, m.id)
              : [];
          return {
            id: m.id,
            fileName: m.fileName,
            category: m.category,
            chapters: m.chapters,
            summary: m.summary,
            keyPoints: m.keyPoints,
            extractedQuestions,
          };
        })
      );

      const data = await fetchJsonWithRetry<GeneratedQuizDraft>(
        `/api/projects/${selectedProject.id}/generate-test`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectName: selectedProject.name,
            subject: selectedProject.subject,
            scopeMode,
            portionText: portionText.trim(),
            singleCount,
            multiCount,
            difficulty,
            patternNotes: patternNotes.trim(),
            titleHint: testTitleHint.trim(),
            materials: materialPayloads,
          }),
        },
        {
          retries: 1,
          fallbackError: 'Could not generate test from project.',
        }
      );

      onDraftReady({
        ...data,
        projectId: selectedProject.id,
        projectName: selectedProject.name,
        durationMinutes,
        marksPerQuestion: marksSingle,
        marksPerMulti: marksMulti,
        negativeMarking,
        multiPartialCredit,
        passingPercent,
        difficulty,
      });
      onNotify(
        'success',
        `Generated ${data.questions.length} MCQs using your saved project pattern.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Test generation failed.';
      setGenerateError(msg);
      onNotify('error', msg);
    } finally {
      setGenerating(false);
    }
  }

  // Signed-out gate
  if (!isSignedIn) {
    return (
      <div className="max-w-3xl mx-auto px-3.5 sm:px-6 lg:px-8 py-10 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center mx-auto">
            <FolderOpen className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Subject Projects &amp; Knowledge Vault
          </h1>
          <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            Sign in with Google to create unlimited subject projects, store large book PDFs,
            assignments, model papers, and past papers together, save your real exam paper
            pattern (including multi-select MCQs), and generate mock exams anytime.
          </p>
          <button
            onClick={onSignIn}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  // Inside a Selected Project Workspace
  if (selectedProject) {
    const totalMcqsIndexed = materials.reduce((sum, m) => sum + m.extractedMcqCount, 0);

    return (
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-5 sm:space-y-6">
        {/* Top bar inside Project */}
        <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4 pb-4 sm:pb-6 border-b border-slate-200">
          <div className="space-y-1.5 min-w-0">
            <button
              onClick={() => setSelectedProjectId(null)}
              className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All Projects
            </button>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              {selectedProject.name}
            </h1>
            <p className="text-xs text-slate-500 tabular-nums">
              {selectedProject.subject} · {materials.length} saved{' '}
              {materials.length === 1 ? 'file' : 'files'} ·{' '}
              {formatBytes(selectedProject.totalSizeBytes)} · {totalMcqsIndexed} indexed MCQs ·
              Pattern: {selectedProject.defaultSingleCount} single /{' '}
              {selectedProject.defaultMultiCount} multi
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenShareProject(selectedProject)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl sm:rounded-lg border transition-colors ${
                selectedProject.isShared
                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                  : 'text-[#1D4ED8] bg-[#1D4ED8]/8 border-[#1D4ED8]/20 hover:bg-[#1D4ED8]/14'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              {selectedProject.isShared ? 'Shared' : 'Share Project'}
            </button>
            <button
              onClick={() => setConfirmDeleteProject(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-slate-200 rounded-xl sm:rounded-lg hover:bg-red-50 hover:border-red-200 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Project
            </button>
          </div>
        </div>

        {/* Workspace Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl sm:rounded-lg w-full sm:w-fit overflow-x-auto">
          {(
            [
              { id: 'materials', label: `Materials (${materials.length})` },
              { id: 'generate', label: 'Paper Pattern & Generate' },
              { id: 'tests', label: `Saved Tests (${projectQuizzes.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-lg sm:rounded-md transition-colors whitespace-nowrap tabular-nums shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: MATERIALS */}
        {activeTab === 'materials' && (
          <div className="space-y-5 sm:space-y-6">
            {/* Upload panel */}
            <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Add Books, Assignments &amp; Papers
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Upload multiple large files (up to 100 MB each). Chapters, key points, and
                    single/multi-select MCQs are automatically indexed and saved to this project.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700">
                  File Category
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setUploadCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        uploadCategory === cat
                          ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {MATERIAL_CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`border border-dashed rounded-xl p-8 text-center transition-colors ${
                  isDragging
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                    : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2.5" />
                <p className="text-sm font-medium text-slate-800">
                  Drop {MATERIAL_CATEGORY_LABELS[uploadCategory]} files here, or click to select
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Select one or multiple PDFs, images, or text files · Up to 100 MB each
                </p>
              </div>

              {/* Active upload queue */}
              {uploadQueue.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">Upload &amp; Index Activity</span>
                    {uploadQueue.every((q) => q.status !== 'uploading') && (
                      <button
                        onClick={() => setUploadQueue([])}
                        className="text-xs text-slate-500 hover:text-slate-800"
                      >
                        Clear list
                      </button>
                    )}
                  </div>
                  {uploadQueue.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-xs ${
                        item.status === 'done'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : item.status === 'error'
                            ? 'bg-red-50 border-red-200 text-red-900'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.status === 'uploading' && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8] shrink-0" />
                        )}
                        {item.status === 'done' && (
                          <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        )}
                        {item.status === 'error' && (
                          <AlertCircle className="w-3.5 h-3.5 text-red-700 shrink-0" />
                        )}
                        <span className="font-medium truncate">{item.fileName}</span>
                        <span className="text-slate-500 shrink-0 tabular-nums">
                          {formatBytes(item.sizeBytes)}
                        </span>
                      </div>
                      <span className="shrink-0">
                        {item.status === 'uploading'
                          ? 'Saving & indexing...'
                          : item.status === 'done'
                            ? 'Saved & indexed'
                            : item.error || 'Failed'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Saved Materials List */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Saved Project Files
                </h2>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    onClick={() => setCategoryFilter('all')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                      categoryFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All
                  </button>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                        categoryFilter === cat
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {MATERIAL_CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>
              </div>

              {materialsLoading ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                  Loading saved materials...
                </div>
              ) : filteredMaterials.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
                  <BookOpen className="w-7 h-7 text-slate-400 mx-auto" />
                  <p className="text-sm font-medium text-slate-800">
                    {materials.length === 0
                      ? 'No files uploaded to this project yet'
                      : 'No files in this category'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Upload your textbooks, test MCQs, model papers, and past papers above.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredMaterials.map((mat) => {
                    const expanded = expandedMaterialId === mat.id;
                    return (
                      <article
                        key={mat.id}
                        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                      >
                        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <FileText className="w-5 h-5 text-[#1D4ED8] mt-0.5 shrink-0" />
                            <div className="min-w-0 space-y-1">
                              <h3 className="font-medium text-sm text-slate-900 truncate">
                                {mat.fileName}
                              </h3>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {MATERIAL_CATEGORY_LABELS[mat.category]} · {formatBytes(mat.sizeBytes)}{' '}
                                · {mat.chapters.length}{' '}
                                {mat.chapters.length === 1 ? 'chapter' : 'chapters'} ·{' '}
                                {mat.extractedMcqCount} indexed MCQs
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => setExpandedMaterialId(expanded ? null : mat.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                            >
                              {expanded ? (
                                <>
                                  Hide Index <ChevronUp className="w-3.5 h-3.5" />
                                </>
                              ) : (
                                <>
                                  View Index <ChevronDown className="w-3.5 h-3.5" />
                                </>
                              )}
                            </button>
                            <button
                              onClick={() => handleDeleteMaterial(mat)}
                              aria-label={`Delete ${mat.fileName}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {expanded && (
                          <div className="px-5 pb-5 pt-3 border-t border-slate-100 bg-slate-50/50 space-y-4">
                            {mat.summary && (
                              <div>
                                <p className="text-xs font-semibold text-slate-800 mb-1">
                                  Indexed Summary
                                </p>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  {mat.summary}
                                </p>
                              </div>
                            )}

                            {mat.chapters.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-slate-800 mb-1.5">
                                  Detected Chapters &amp; Sections
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {mat.chapters.map((ch, idx) => (
                                    <button
                                      key={`${mat.id}-ch-${idx}`}
                                      type="button"
                                      onClick={() => {
                                        setScopeMode('portion');
                                        setPortionText(ch);
                                        setActiveTab('generate');
                                      }}
                                      title="Generate a portion test from this chapter"
                                      className="px-2.5 py-1 text-[11px] font-medium text-[#1D4ED8] bg-white border border-slate-200 rounded-md hover:border-[#1D4ED8] transition-colors"
                                    >
                                      {ch}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {mat.keyPoints.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-slate-800 mb-1">
                                  High-Yield Points
                                </p>
                                <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
                                  {mat.keyPoints.slice(0, 8).map((pt, idx) => (
                                    <li key={idx}>{pt}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: PAPER PATTERN & GENERATE */}
        {activeTab === 'generate' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Scope, Chapters, Sources */}
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Test Scope &amp; Source Materials
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Generate a full-book mock matching the real paper pattern, target a specific
                  portion/chapter, or pull the most important MCQs from past papers and assignments.
                </p>
              </div>

              {/* Scope segmented tabs */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700">Generation Scope</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'full_mock', label: 'Full Book Mock' },
                      { id: 'portion', label: 'Specific Portion' },
                      { id: 'important_mcqs', label: 'Important MCQs' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setScopeMode(item.id)}
                      className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        scopeMode === item.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Portion selector when scope is portion */}
              {scopeMode === 'portion' && (
                <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <label className="block text-xs font-medium text-slate-800">
                    Chapters, Topics, or Page Range
                  </label>
                  <input
                    type="text"
                    maxLength={600}
                    value={portionText}
                    onChange={(e) => setPortionText(e.target.value)}
                    placeholder="e.g. Chapters 3–5, Deadlocks, CPU Scheduling (pages 80–145)"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />

                  {allChapters.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-slate-500">
                        Click chapters indexed from your saved books to add/remove:
                      </p>
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                        {allChapters.map((ch, i) => {
                          const active = portionText.toLowerCase().includes(ch.toLowerCase());
                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() => toggleChapterChip(ch)}
                              className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                                active
                                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                              }`}
                            >
                              {ch}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Source materials checkboxes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">
                    Include Saved Files ({selectedMaterialIds.length} of {materials.length})
                  </span>
                  {materials.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedMaterialIds(
                          selectedMaterialIds.length === materials.length
                            ? []
                            : materials.map((m) => m.id)
                        )
                      }
                      className="text-xs text-[#1D4ED8] hover:underline"
                    >
                      {selectedMaterialIds.length === materials.length ? 'Deselect all' : 'Select all'}
                    </button>
                  )}
                </div>

                {materials.length === 0 ? (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    Upload at least one book PDF, assignment, model paper, or past paper in the
                    Materials tab first.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {materials.map((mat) => {
                      const checked = selectedMaterialIds.includes(mat.id);
                      return (
                        <label
                          key={mat.id}
                          className={`flex items-center justify-between gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#1D4ED8]/5 border-[#1D4ED8]/40'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleMaterialSelect(mat.id)}
                              className="w-4 h-4 accent-[#1D4ED8] rounded shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 truncate">
                                {mat.fileName}
                              </p>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {MATERIAL_CATEGORY_LABELS[mat.category]} · {mat.extractedMcqCount}{' '}
                                MCQs · {formatBytes(mat.sizeBytes)}
                              </p>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Test Title (optional)
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.titleMax}
                  value={testTitleHint}
                  onChange={(e) => setTestTitleHint(e.target.value)}
                  placeholder={`${selectedProject.name} — ${scopeMode === 'full_mock' ? 'Full Mock Exam' : 'Practice Test'}`}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Paper Pattern Instructions (saved with project)
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.patternNotesMax}
                  value={patternNotes}
                  onChange={(e) => setPatternNotes(e.target.value)}
                  placeholder="Describe the real exam blueprint (e.g., 40% conceptual textbook MCQs, 40% past-paper repeated patterns, 20% multi-statement analytical questions)."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] resize-none"
                />
              </div>
            </section>

            {/* Right: Exact Paper Pattern Numbers */}
            <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Paper Pattern
                </h2>
                <button
                  type="button"
                  onClick={handleSavePattern}
                  disabled={savingPattern}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  {savingPattern ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save Pattern
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Single-Choice MCQs
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={70}
                    value={singleCount}
                    onChange={(e) => setSingleCount(Math.max(0, Math.min(70, Number(e.target.value))))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Multi-Select MCQs (2+)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={multiCount}
                    onChange={(e) => setMultiCount(Math.max(0, Math.min(40, Number(e.target.value))))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs tabular-nums">
                <span className="text-slate-600">Total Exam Questions</span>
                <span className="font-mono font-semibold text-slate-900">
                  {singleCount + multiCount} MCQs
                </span>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Difficulty Level
                </span>
                <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['mixed', 'easy', 'medium', 'hard'] as DifficultyLevel[]).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setDifficulty(level)}
                      className={`py-1.5 text-xs font-medium capitalize rounded-md ${
                        difficulty === level
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Pass Score (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={passingPercent}
                    onChange={(e) => setPassingPercent(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Single Marks
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    max={20}
                    step={0.5}
                    value={marksSingle}
                    onChange={(e) => setMarksSingle(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Multi Marks
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    max={20}
                    step={0.5}
                    value={marksMulti}
                    onChange={(e) => setMarksMulti(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Negative
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.25}
                    value={negativeMarking}
                    onChange={(e) => setNegativeMarking(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 text-xs text-slate-700 cursor-pointer pt-1">
                <span>Allow partial credit on multi-select questions</span>
                <input
                  type="checkbox"
                  checked={multiPartialCredit}
                  onChange={(e) => setMultiPartialCredit(e.target.checked)}
                  className="w-4 h-4 accent-[#1D4ED8] rounded"
                />
              </label>

              {generateError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{generateError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleGenerateFromProject}
                disabled={generating || materials.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating from saved materials...
                  </>
                ) : (
                  `Generate ${singleCount + multiCount}-MCQ CBT Test`
                )}
              </button>
            </aside>
          </div>
        )}

        {/* TAB 3: SAVED TESTS FOR THIS PROJECT */}
        {activeTab === 'tests' && (
          <div className="space-y-4">
            {projectQuizzes.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                <p className="font-display text-base font-semibold text-slate-900">
                  No tests generated from this project yet
                </p>
                <p className="text-xs text-slate-500">
                  Use the Paper Pattern &amp; Generate tab to create a full mock or chapter test.
                </p>
                <button
                  onClick={() => setActiveTab('generate')}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF]"
                >
                  Open Generator
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {projectQuizzes.map((quiz) => {
                  const attempts = attemptCountsByQuiz[quiz.id] ?? 0;
                  return (
                    <article
                      key={quiz.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <h3 className="font-display text-base font-semibold text-slate-900 line-clamp-2">
                          {quiz.title}
                        </h3>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {quiz.paperPatternSummary || `${quiz.questionCount} questions`} ·{' '}
                          {quiz.durationMinutes} min
                        </p>
                      </div>
                      <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                        <button
                          onClick={() => onStartQuiz(quiz.id)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF]"
                        >
                          {attempts > 0 ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                          {attempts > 0 ? 'Retry' : 'Start'}
                        </button>
                        <button
                          onClick={() => onOpenShare(quiz)}
                          aria-label={`Share ${quiz.title}`}
                          className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDeleteQuiz(quiz.id)}
                          aria-label={`Delete ${quiz.title}`}
                          className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Delete Project Confirm Modal (Bottom Sheet on mobile) */}
        {confirmDeleteProject && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setConfirmDeleteProject(false)}
          >
            <div
              className="max-w-sm w-full bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe shadow-xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sm:hidden flex justify-center -mt-2">
                <div className="w-10 h-1 rounded-full bg-slate-300" />
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Delete "{selectedProject.name}"?
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                All {materials.length} saved files and indexed chapter notes in this project will
                be removed. Already-generated CBT tests in your Library remain intact.
              </p>
              <div className="flex justify-end gap-2.5">
                <button
                  onClick={() => setConfirmDeleteProject(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDeleteProject}
                  disabled={deletingProject}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60"
                >
                  {deletingProject ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---- Projects Hub List ----
  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4 pb-4 sm:pb-6 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Subject Projects
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Save large book PDFs, assignment MCQs, model papers, and past papers inside each
            subject project and reuse them for mocks or chapter tests anytime.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {projectsLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 bg-white border border-slate-200 rounded-xl p-6 animate-pulse" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
          <FolderOpen className="w-9 h-9 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Create your first subject project
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Group all PDF textbooks, MCQ assignments, model papers, and past papers for one
              subject, save its real exam paper pattern, and generate unlimited tests.
            </p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF]"
          >
            <Plus className="w-4 h-4" />
            Create Project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {projects.map((prj) => {
            const quizCount = quizzes.filter((q) => q.projectId === prj.id).length;
            return (
              <article
                key={prj.id}
                className="bg-white border border-slate-200 rounded-xl hover:border-[#1D4ED8] transition-colors flex flex-col justify-between overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProjectId(prj.id);
                    setActiveTab('materials');
                  }}
                  className="text-left p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2 w-full">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-medium text-[#1D4ED8] truncate">{prj.subject}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {prj.isShared && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <Globe className="w-3 h-3" />
                            Shared
                          </span>
                        )}
                        <FolderOpen className="w-4 h-4 text-slate-400" />
                      </div>
                    </div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 line-clamp-2">
                      {prj.name}
                    </h2>
                    {prj.description && (
                      <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {prj.description}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                    <span>
                      {prj.materialCount} {prj.materialCount === 1 ? 'file' : 'files'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(prj.totalSizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {prj.defaultSingleCount} single / {prj.defaultMultiCount} multi
                    </span>
                    {quizCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{quizCount} tests</span>
                      </>
                    )}
                  </div>
                </button>
                <div className="px-5 sm:px-6 py-2.5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProjectId(prj.id);
                      setActiveTab('materials');
                    }}
                    className="min-h-[36px] text-xs font-semibold text-[#1D4ED8] hover:underline"
                  >
                    Open Project
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenShareProject(prj)}
                    aria-label={`Share ${prj.name}`}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Project Modal (Bottom Sheet on mobile) */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe shadow-xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center -mt-2">
              <div className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Create Subject Project
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Save books, assignments, model papers, and your paper pattern together.
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                aria-label="Close dialog"
                className="p-1 text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Project Name
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.projectNameMax}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Organic Chemistry — Semester 3"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Subject
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.subjectMax}
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="e.g. Chemistry"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Notes / Description (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.descriptionMax}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Target exam, board, or syllabus notes..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] resize-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Single MCQs
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={70}
                    value={newSingleCount}
                    onChange={(e) => setNewSingleCount(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Multi-Select (2+)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={newMultiCount}
                    onChange={(e) => setNewMultiCount(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Timer (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateProject}
                disabled={creating}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60"
              >
                {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                Create Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
