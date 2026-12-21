import { useState, useMemo } from 'react';
import {
  Search,
  RotateCcw,
  Trash2,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { AttemptRecord } from '../types/quiz';
import { formatDurationHuman } from '../lib/validation';

interface RecordsViewProps {
  isSignedIn: boolean;
  loading: boolean;
  attempts: AttemptRecord[];
  onSignIn: () => void;
  onRetryQuiz: (quizId: string, mode: 'full' | 'incorrect_only', attempt: AttemptRecord) => void;
  onDeleteAttempt: (attemptId: string) => Promise<void>;
  onGoToStudio: () => void;
}

export function RecordsView({
  isSignedIn,
  loading,
  attempts,
  onSignIn,
  onRetryQuiz,
  onDeleteAttempt,
  onGoToStudio,
}: RecordsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'passed' | 'review' | 'retries'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const stats = useMemo(() => {
    if (attempts.length === 0) {
      return { total: 0, avg: 0, best: 0, passRate: 0 };
    }
    const total = attempts.length;
    const sum = attempts.reduce((acc, a) => acc + a.scorePercent, 0);
    const best = Math.max(...attempts.map((a) => a.scorePercent));
    const passed = attempts.filter((a) => a.passed).length;
    return {
      total,
      avg: Number((sum / total).toFixed(1)),
      best: Number(best.toFixed(1)),
      passRate: Math.round((passed / total) * 100),
    };
  }, [attempts]);

  const chartData = useMemo(() => {
    return [...attempts]
      .reverse()
      .slice(-15)
      .map((a, idx) => ({
        label: `#${idx + 1}`,
        score: a.scorePercent,
        title: a.quizTitle,
        date: a.createdAt ? a.createdAt.toLocaleDateString() : '',
      }));
  }, [attempts]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attempts.filter((a) => {
      if (statusFilter === 'passed' && !a.passed) return false;
      if (statusFilter === 'review' && a.passed) return false;
      if (statusFilter === 'retries' && !a.isRetry) return false;
      if (!q) return true;
      return (
        a.quizTitle.toLowerCase().includes(q) ||
        a.quizSubject.toLowerCase().includes(q) ||
        a.participantName.toLowerCase().includes(q)
      );
    });
  }, [attempts, searchQuery, statusFilter]);

  async function handleDelete(attemptId: string) {
    setDeletingId(attemptId);
    try {
      await onDeleteAttempt(attemptId);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4 pb-4 sm:pb-6 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Attempt Records
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isSignedIn
              ? 'Synced history of every completed CBT quiz and retry.'
              : 'Showing attempts saved in this browser. Sign in to sync records across devices.'}
          </p>
        </div>
        {!isSignedIn && (
          <button
            onClick={onSignIn}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
          >
            Sign in to sync
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Attempts', value: String(stats.total) },
          { label: 'Average Score', value: `${stats.avg}%` },
          { label: 'Best Score', value: `${stats.best}%` },
          { label: 'Pass Rate', value: `${stats.passRate}%` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-slate-200 rounded-xl p-5"
          >
            <p className="text-xs text-slate-500">{kpi.label}</p>
            <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </section>

      {/* Score Trend Chart */}
      {chartData.length >= 2 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Score Trend
            </h2>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E2E8F0',
                    fontSize: 12,
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                  }}
                  formatter={(value: unknown) => [`${value}%`, 'Score']}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  fill="url(#scoreFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="relative flex-1 w-full sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by test title, subject, or name..."
            className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl sm:rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'passed', label: 'Passed' },
              { id: 'review', label: 'Needs Review' },
              { id: 'retries', label: 'Retries' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Records Table */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Loading attempt records...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            {attempts.length === 0 ? 'No attempt records yet' : 'No records match your filter'}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {attempts.length === 0
              ? 'Take a CBT test or open a shared link to start tracking your scores, time, and retry progress.'
              : 'Clear your search query or choose another filter tab.'}
          </p>
          {attempts.length === 0 && (
            <button
              onClick={onGoToStudio}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors"
            >
              Create a CBT Test
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Test</th>
                  <th className="py-3 px-4">Attempt</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Result</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((a) => {
                  const missed = a.incorrectCount + a.unansweredCount;
                  const canRetry = !a.quizId.startsWith('draft_');

                  return (
                    <tr key={a.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-4 max-w-[260px]">
                        <p className="font-medium text-slate-900 truncate">{a.quizTitle}</p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {a.quizSubject} · {a.participantName}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600 tabular-nums">
                        #{a.attemptNumber}
                        {a.isRetry && (
                          <span className="text-slate-400">
                            {a.retryMode === 'incorrect_only' ? ' · Missed' : ' · Retry'}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        <span className="font-mono font-semibold text-slate-900">
                          {a.scorePercent}%
                        </span>
                        <span className="text-xs font-mono text-slate-500 ml-1.5">
                          ({a.correctCount}/{a.totalQuestions})
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium ${
                            a.passed ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {a.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5" />
                          )}
                          {a.passed ? 'Passed' : 'Needs Review'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-600 tabular-nums">
                        {formatDurationHuman(a.timeTakenSeconds)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-500 tabular-nums">
                        {a.createdAt ? a.createdAt.toLocaleDateString() : '—'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canRetry && (
                            <button
                              onClick={() => onRetryQuiz(a.quizId, 'full', a)}
                              title="Retry full test"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#1D4ED8]/5 hover:bg-[#1D4ED8]/10 rounded-md transition-colors"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Retry
                            </button>
                          )}
                          {canRetry && missed > 0 && (
                            <button
                              onClick={() => onRetryQuiz(a.quizId, 'incorrect_only', a)}
                              title={`Retry ${missed} missed questions`}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                            >
                              Missed ({missed})
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(a.id)}
                            disabled={deletingId === a.id}
                            aria-label="Delete attempt record"
                            className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
