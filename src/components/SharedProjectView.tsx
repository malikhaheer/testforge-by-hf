import { useState, useMemo } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  FileText,
  FolderPlus,
  Loader2,
  Share2,
  AlertCircle,
  Globe,
} from 'lucide-react';
import {
  ProjectMeta,
  ProjectMaterial,
  MATERIAL_CATEGORY_LABELS,
  DifficultyLevel,
  ProjectScopeMode,
  GeneratedQuizDraft,
} from '../types/quiz';
import { fetchMaterialExtractedQuestions } from '../lib/storage';
import { buildProjectShareUrl, formatBytes } from '../lib/validation';
import { fetchJsonWithRetry } from '../lib/api';

interface SharedProjectViewProps {
  project: ProjectMeta;
  materials: ProjectMaterial[];
  isSignedIn: boolean;
  isOwner: boolean;
  cloning: boolean;
  onBack: () => void;
  onOpenInMyProjects: () => void;
  onCloneProject: () => void;
  onSignIn: () => void;
  onDraftReady: (draft: GeneratedQuizDraft) => void;
  onOpenShareModal: () => void;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

export function SharedProjectView({
  project,
  materials,
  isSignedIn,
  isOwner,
  cloning,
  onBack,
  onOpenInMyProjects,
  onCloneProject,
  onSignIn,
  onDraftReady,
  onOpenShareModal,
  onNotify,
}: SharedProjectViewProps) {
  const [activeTab, setActiveTab] = useState<'materials' | 'generate'>('materials');
  const [expandedMaterialId, setExpandedMaterialId] = useState<string | null>(
    materials[0]?.id ?? null
  );
  const [copiedLink, setCopiedLink] = useState(false);

  // Generator state initialized from saved project pattern
  const [scopeMode, setScopeMode] = useState<ProjectScopeMode>('full_mock');
  const [portionText, setPortionText] = useState('');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>(() =>
    materials.map((m) => m.id)
  );
  const [singleCount, setSingleCount] = useState(project.defaultSingleCount);
  const [multiCount, setMultiCount] = useState(project.defaultMultiCount);
  const [durationMinutes, setDurationMinutes] = useState(project.defaultDurationMinutes);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(project.defaultDifficulty);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const totalMcqsIndexed = useMemo(
    () => materials.reduce((sum, m) => sum + m.extractedMcqCount, 0),
    [materials]
  );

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

  function toggleMaterialSelect(matId: string) {
    setSelectedMaterialIds((prev) =>
      prev.includes(matId) ? prev.filter((id) => id !== matId) : [...prev, matId]
    );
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

  async function handleCopyShareLink() {
    if (isOwner) {
      onOpenShareModal();
      return;
    }
    try {
      await navigator.clipboard.writeText(buildProjectShareUrl(project.id));
      setCopiedLink(true);
      onNotify('success', 'Project link copied to clipboard.');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotify('error', 'Could not copy link automatically.');
    }
  }

  async function handleGenerateTest() {
    setGenerateError(null);
    const chosen = materials.filter((m) => selectedMaterialIds.includes(m.id));
    if (chosen.length === 0) {
      setGenerateError('Select at least one indexed file to generate a CBT test from.');
      return;
    }
    if (singleCount + multiCount < 1 || singleCount + multiCount > 80) {
      setGenerateError('Total MCQs must be between 1 and 80.');
      return;
    }
    if (scopeMode === 'portion' && portionText.trim().length < 2) {
      setGenerateError('Enter or select at least one chapter or topic for your portion test.');
      return;
    }

    setGenerating(true);
    try {
      const materialPayloads = await Promise.all(
        chosen.map(async (m) => {
          const extractedQuestions =
            m.extractedMcqCount > 0
              ? await fetchMaterialExtractedQuestions(project.id, m.id)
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
        `/api/projects/${project.id}/generate-test`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectName: project.name,
            subject: project.subject,
            scopeMode,
            portionText: portionText.trim(),
            singleCount,
            multiCount,
            difficulty,
            patternNotes: project.patternNotes.trim(),
            titleHint: '',
            materials: materialPayloads,
          }),
        },
        {
          retries: 1,
          fallbackError: 'Could not generate test from this shared project.',
        }
      );

      onDraftReady({
        ...data,
        projectId: isOwner ? project.id : undefined,
        projectName: project.name,
        durationMinutes,
        marksPerQuestion: project.defaultMarksSingle,
        marksPerMulti: project.defaultMarksMulti,
        negativeMarking: project.defaultNegativeMarking,
        multiPartialCredit: project.defaultMultiPartialCredit,
        passingPercent: project.defaultPassingPercent,
        difficulty,
      });
      onNotify(
        'success',
        `Generated ${data.questions.length} MCQs from "${project.name}".`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Test generation failed.';
      setGenerateError(msg);
      onNotify('error', msg);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
              <Globe className="w-3.5 h-3.5" />
              Shared Project
            </span>
            {project.ownerDisplayName && (
              <>
                <span aria-hidden="true">·</span>
                <span>by {project.ownerDisplayName}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono">{project.id}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            {project.name}
          </h1>
          {project.description && (
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              {project.description}
            </p>
          )}
          <p className="text-xs text-slate-500 tabular-nums pt-0.5">
            {project.subject} · {materials.length} saved{' '}
            {materials.length === 1 ? 'file' : 'files'} ·{' '}
            {formatBytes(project.totalSizeBytes)} · {totalMcqsIndexed} indexed MCQs · Pattern:{' '}
            {project.defaultSingleCount} single / {project.defaultMultiCount} multi ·{' '}
            {project.defaultDurationMinutes} min
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
          >
            {copiedLink ? (
              <>
                <Check className="w-4 h-4 text-emerald-700" />
                Copied
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4" />
                {isOwner ? 'Manage Sharing' : 'Copy Link'}
              </>
            )}
          </button>

          {isOwner ? (
            <button
              type="button"
              onClick={onOpenInMyProjects}
              className="flex-1 sm:flex-none min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
            >
              Open in My Projects
            </button>
          ) : isSignedIn ? (
            <button
              type="button"
              onClick={onCloneProject}
              disabled={cloning}
              className="flex-1 sm:flex-none min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
            >
              {cloning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving copy...
                </>
              ) : (
                <>
                  <FolderPlus className="w-4 h-4" />
                  Save Copy to My Projects
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="flex-1 sm:flex-none min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
            >
              <FolderPlus className="w-4 h-4" />
              Sign in to Save Copy
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('materials')}
          className={`flex-1 sm:flex-none min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap tabular-nums ${
            activeTab === 'materials'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Materials ({materials.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('generate')}
          className={`flex-1 sm:flex-none min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'generate'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Generate CBT Test
        </button>
      </div>

      {activeTab === 'materials' ? (
        <div className="space-y-4">
          {project.patternNotes && (
            <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-1.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Paper Pattern Notes
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                {project.patternNotes}
              </p>
            </section>
          )}

          {materials.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <BookOpen className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-800">
                No indexed materials in this shared project yet.
              </p>
              <p className="text-xs text-slate-500">
                Ask the owner to upload books, assignments, or past papers.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {materials.map((mat) => {
                const expanded = expandedMaterialId === mat.id;
                return (
                  <article
                    key={mat.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                  >
                    <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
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

                      <button
                        type="button"
                        onClick={() => setExpandedMaterialId(expanded ? null : mat.id)}
                        className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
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
                    </div>

                    {expanded && (
                      <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-slate-100 bg-slate-50/60 space-y-4">
                        {mat.summary && (
                          <div>
                            <p className="text-xs font-semibold text-slate-800 mb-1">
                              Indexed Summary
                            </p>
                            <p className="text-xs text-slate-600 leading-relaxed">{mat.summary}</p>
                          </div>
                        )}

                        {mat.chapters.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-slate-800 mb-1.5">
                              Chapters (tap to generate a portion test)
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
                                  className="min-h-[32px] px-2.5 py-1 text-[11px] font-medium text-[#1D4ED8] bg-white border border-slate-200 rounded-md hover:border-[#1D4ED8] transition-colors"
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
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Generate a Practice CBT Test
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Create a timed test directly from this shared project’s indexed books, notes, and
                MCQ banks.
              </p>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">Scope</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'full_mock', label: 'Full Mock' },
                    { id: 'portion', label: 'Specific Portion' },
                    { id: 'important_mcqs', label: 'Important MCQs' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setScopeMode(item.id)}
                    className={`min-h-[38px] py-2 px-3 text-xs font-medium rounded-md transition-colors ${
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

            {scopeMode === 'portion' && (
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <label className="block text-xs font-medium text-slate-800">
                  Chapters or Topics
                </label>
                <input
                  type="text"
                  maxLength={600}
                  value={portionText}
                  onChange={(e) => setPortionText(e.target.value)}
                  placeholder="e.g. Chapter 2, Thermodynamics"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
                {allChapters.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {allChapters.map((ch, i) => {
                      const active = portionText.toLowerCase().includes(ch.toLowerCase());
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => toggleChapterChip(ch)}
                          className={`min-h-[32px] px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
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
                )}
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700">
                  Include Materials ({selectedMaterialIds.length}/{materials.length})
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
                    {selectedMaterialIds.length === materials.length
                      ? 'Deselect all'
                      : 'Select all'}
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {materials.map((mat) => {
                  const checked = selectedMaterialIds.includes(mat.id);
                  return (
                    <label
                      key={mat.id}
                      className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#1D4ED8]/5 border-[#1D4ED8]/40'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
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
                          {MATERIAL_CATEGORY_LABELS[mat.category]} · {mat.extractedMcqCount} MCQs
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </section>

          <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Test Settings
            </h2>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Single-Choice
                </label>
                <input
                  type="number"
                  min={0}
                  max={70}
                  value={singleCount}
                  onChange={(e) => setSingleCount(Math.max(0, Math.min(70, Number(e.target.value))))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Multi-Select (2+)
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={multiCount}
                  onChange={(e) => setMultiCount(Math.max(0, Math.min(40, Number(e.target.value))))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Duration (min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Math.max(1, Math.min(300, Number(e.target.value))))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg capitalize"
                >
                  <option value="mixed">Mixed</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            </div>

            <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 tabular-nums space-y-1">
              <div className="flex justify-between">
                <span>Marks (Single / Multi)</span>
                <span className="font-mono font-medium text-slate-900">
                  +{project.defaultMarksSingle} / +{project.defaultMarksMulti}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Negative marking</span>
                <span className="font-mono font-medium text-slate-900">
                  {project.defaultNegativeMarking > 0 ? `−${project.defaultNegativeMarking}` : 'None'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Passing score</span>
                <span className="font-mono font-medium text-slate-900">
                  {project.defaultPassingPercent}%
                </span>
              </div>
            </div>

            {generateError && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{generateError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerateTest}
              disabled={generating || materials.length === 0}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating CBT Test...
                </>
              ) : (
                `Generate ${singleCount + multiCount}-MCQ Test`
              )}
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
