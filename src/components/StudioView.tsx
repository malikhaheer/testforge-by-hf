import { useState, useRef, ChangeEvent, DragEvent } from 'react';
import {
  Upload,
  FileText,
  X,
  Loader2,
  AlertCircle,
  BookOpen,
  FolderOpen,
  Link2,
} from 'lucide-react';
import {
  DifficultyLevel,
  GenerationMode,
  GeneratedQuizDraft,
} from '../types/quiz';
import { fetchJsonWithRetry } from '../lib/api';

const HERO_IMAGE = '/src/assets/images/hero_cbt_study_1797787231426.jpg';

const SAMPLE_MATERIAL = `Chapter 4: Operating Systems — CPU Scheduling & Deadlocks

Key Notes:
- Round Robin scheduling assigns each process a fixed time quantum in cyclic order, preventing starvation and improving response time in time-sharing systems.
- Shortest Job First (SJF) yields the minimum average waiting time among non-preemptive algorithms when burst times are known in advance.
- A deadlock requires four Coffman conditions simultaneously: Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait.
- The Banker's Algorithm avoids deadlock by checking whether granting a resource request leaves the system in a safe state.

Assignment MCQs:
1. Which condition is NOT one of the four necessary conditions for deadlock?
A) Mutual Exclusion
B) Circular Wait
C) Preemptive Scheduling
D) Hold and Wait
Answer: C

2. Which scheduling algorithm suffers from the convoy effect when a long CPU-bound process arrives before short processes?
A) Round Robin
B) First-Come, First-Served (FCFS)
C) Priority with Aging
D) Multilevel Feedback Queue
Answer: B

3. Which of the following are necessary Coffman conditions for deadlock? (Select all that apply)
A) Mutual Exclusion
B) Preemptive Scheduling
C) Hold and Wait
D) Circular Wait
Answer: A, C, D`;

interface StudioViewProps {
  onDraftReady: (draft: GeneratedQuizDraft) => void;
  onGoToProjects: () => void;
  onOpenJoin: () => void;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

export function StudioView({
  onDraftReady,
  onGoToProjects,
  onOpenJoin,
  onNotify,
}: StudioViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [rawText, setRawText] = useState('');
  const [mode, setMode] = useState<GenerationMode>('extract_and_generate');
  const [questionCount, setQuestionCount] = useState(12);
  const [multiCount, setMultiCount] = useState(2);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('mixed');
  const [titleHint, setTitleHint] = useState('');
  const [subjectHint, setSubjectHint] = useState('');

  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);

  function addFiles(fileList: FileList | null) {
    if (!fileList) return;
    const incoming = Array.from(fileList);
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

    const next = [...files];
    for (const file of incoming) {
      if (next.length >= 2) {
        onNotify('info', 'For more than 2 files or large textbooks, create a Subject Project instead.');
        break;
      }
      if (!allowed.has(file.type) && !/\.(pdf|txt|md|csv|json|png|jpg|jpeg|webp)$/i.test(file.name)) {
        onNotify('error', `${file.name} is not supported. Use PDF, TXT, MD, PNG, JPG, or WEBP.`);
        continue;
      }
      if (file.size > 20 * 1024 * 1024) {
        onNotify('error', `${file.name} exceeds 20 MB. Upload large books inside Subject Projects.`);
        continue;
      }
      const existingBytes = next.reduce((sum, f) => sum + f.size, 0);
      if (existingBytes + file.size > 24 * 1024 * 1024) {
        onNotify('error', 'Combined files exceed 24 MB for quick generation. Use a Subject Project for multiple large PDFs.');
        continue;
      }
      if (!next.some((f) => f.name === file.name && f.size === file.size)) {
        next.push(file);
      }
    }
    setFiles(next);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    addFiles(e.target.files);
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  }

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleGenerate() {
    setGenerationError(null);
    if (files.length === 0 && rawText.trim().length < 30) {
      setGenerationError(
        'Upload at least one PDF/document or paste at least 30 characters of textbook notes or assignment MCQs.'
      );
      return;
    }

    setGenerating(true);
    try {
      const formData = new FormData();
      files.forEach((f) => formData.append('files', f));
      formData.append('mode', mode);
      formData.append('questionCount', String(questionCount));
      formData.append('multiCount', String(Math.min(multiCount, questionCount)));
      formData.append('difficulty', difficulty);
      formData.append('rawText', rawText);
      formData.append('titleHint', titleHint);
      formData.append('subjectHint', subjectHint);

      const data = await fetchJsonWithRetry<GeneratedQuizDraft & { questions: GeneratedQuizDraft['questions'] }>(
        '/api/generate-quiz',
        {
          method: 'POST',
          body: formData,
        },
        {
          retries: 1,
          fallbackError: 'Could not generate quiz from the provided material.',
        }
      );

      onDraftReady({
        ...data,
        difficulty,
      });
      onNotify('success', `Prepared ${data.questions.length} MCQs. Review or launch your CBT test.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate CBT quiz.';
      setGenerationError(msg);
      onNotify('error', msg);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6 sm:space-y-10">
      {/* Split Hero Band */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center py-1 lg:py-6 space-y-4 sm:space-y-5">
          <p className="text-xs font-medium text-[#1D4ED8]">
            Book PDFs, Assignments, Model Papers &amp; Past Papers
          </p>
          <h1 className="font-display text-[1.75rem] sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-slate-900 leading-[1.15] text-balance">
            Turn study materials into shareable CBT tests.
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-[54ch]">
            Save multiple large textbooks, assignments, and past papers inside Subject Projects
            with your real exam pattern—including multi-select MCQs—or quickly generate a timed
            test below.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenJoin}
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1D4ED8] bg-[#1D4ED8]/8 border border-[#1D4ED8]/20 rounded-xl sm:rounded-lg hover:bg-[#1D4ED8]/14 transition-colors"
            >
              <Link2 className="w-4 h-4" />
              Join Test or Project
            </button>
            <button
              type="button"
              onClick={onGoToProjects}
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl sm:rounded-lg hover:bg-[#1E40AF] transition-colors"
            >
              <FolderOpen className="w-4 h-4" />
              Open Subject Projects
            </button>
            <span className="text-xs text-slate-500 w-full sm:w-auto">
              Multi-file vault · Real paper patterns · Smart retries
            </span>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative h-48 sm:h-72 lg:h-full lg:min-h-[300px] rounded-2xl sm:rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            {!heroImgFailed ? (
              <img
                src={HERO_IMAGE}
                alt="Sunlit modern university desk with open textbook and structured exam notes"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500 p-6">
                <BookOpen className="w-10 h-10 mb-3 text-slate-400" />
                <p className="font-display text-sm font-semibold text-slate-700">
                  CBT Assessment Studio
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Quick Generator Workbench */}
      <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Quick CBT Generator
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Generate a one-off test right away, including single-choice and multi-select MCQs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRawText(SAMPLE_MATERIAL);
              setTitleHint('Operating Systems — Scheduling & Deadlocks');
              setSubjectHint('Computer Science');
              setQuestionCount(8);
              setMultiCount(2);
              onNotify('info', 'Loaded a sample chapter with single-choice and multi-select MCQs.');
            }}
            className="text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 transition-colors whitespace-nowrap"
          >
            Load sample material
          </button>
        </div>

        <div className="p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">Generation Mode</span>
              <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'extract_and_generate', label: 'Extract + Generate' },
                    { id: 'extract_only', label: 'Extract MCQs Only' },
                    { id: 'generate_from_book', label: 'Generate from Book' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      mode === item.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">
                Upload PDF or Assignment Sheet (up to 2 files, 20 MB each)
              </span>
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
                className={`border border-dashed rounded-xl p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                    : 'border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2.5" />
                <p className="text-sm font-medium text-slate-800">
                  Drop your textbook PDF or MCQ scan here, or click to browse
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Need to save many large books (up to 100 MB)? Use Subject Projects.
                </p>
              </div>

              {files.length > 0 && (
                <ul className="space-y-2 pt-1">
                  {files.map((file, idx) => (
                    <li
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                        <span className="text-sm font-medium text-slate-800 truncate">
                          {file.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(idx);
                        }}
                        aria-label={`Remove ${file.name}`}
                        className="p-1 text-slate-400 hover:text-red-700 transition-colors shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="raw-material-textarea"
                  className="text-xs font-medium text-slate-700"
                >
                  Or Paste Chapter Notes / Assignment MCQs
                </label>
                {rawText && (
                  <button
                    type="button"
                    onClick={() => setRawText('')}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </button>
                )}
              </div>
              <textarea
                id="raw-material-textarea"
                rows={6}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste textbook paragraphs, lecture summaries, or single/multi-select assignment MCQs..."
                className="w-full px-3.5 py-3 text-sm text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] leading-relaxed resize-y"
              />
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Test Title (optional)
                  </label>
                  <input
                    type="text"
                    value={titleHint}
                    onChange={(e) => setTitleHint(e.target.value)}
                    placeholder="Auto-detected"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Subject (optional)
                  </label>
                  <input
                    type="text"
                    value={subjectHint}
                    onChange={(e) => setSubjectHint(e.target.value)}
                    placeholder="e.g. Biology"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Total MCQs
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Math.max(1, Math.min(60, Number(e.target.value))))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Multi-Select (2+)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={Math.min(30, questionCount)}
                    value={multiCount}
                    onChange={(e) =>
                      setMultiCount(Math.max(0, Math.min(30, Number(e.target.value))))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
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
                      className={`py-1.5 text-xs font-medium capitalize rounded-md transition-colors ${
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
            </div>

            <div className="space-y-3 pt-2">
              {generationError && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{generationError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors disabled:opacity-70"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Reading material &amp; building MCQs...
                  </>
                ) : (
                  'Generate CBT Test'
                )}
              </button>
              <p className="text-xs text-slate-500 text-center">
                Edit questions, toggle single/multi-select answers, and set timers next.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
