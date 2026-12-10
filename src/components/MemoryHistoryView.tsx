import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Database,
  Download,
  History,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiUrl } from '../lib/apiClient';
import { computeLtmPolicyTable, retrieveStmChunks } from '../lib/memoryEngine';
import { formatLanguageDisplayName } from '../lib/staticAnalyzers';
import type {
  HistoricalFindingRecord,
  HistoricalSessionRecord,
  LtmExperience,
  StmChunk,
  StmRetrievalLog,
} from '../types/evotest';

interface SqliteHistoryOverview {
  dbPath: string;
  stats: {
    totalProjects: number;
    totalSessions: number;
    totalFindings: number;
    totalPatchDecisions: number;
    selfTestRuns: number;
  };
  sessions: HistoricalSessionRecord[];
  selfTestSessions: HistoricalSessionRecord[];
  recentFindings: HistoricalFindingRecord[];
}

interface MemoryHistoryViewProps {
  stmChunks: StmChunk[];
  stmRetrievals: StmRetrievalLog[];
  ltmExperiences: LtmExperience[];
  cloudUserEmail: string | null;
  memoryBackendLabel?: string;
}

export function MemoryHistoryView({
  stmChunks,
  stmRetrievals,
  ltmExperiences,
  cloudUserEmail,
  memoryBackendLabel,
}: MemoryHistoryViewProps) {
  const [activeTab, setActiveTab] = useState<'stm' | 'ltm' | 'sqlite'>('stm');
  const [stmQuery, setStmQuery] = useState('');
  const [historyOverview, setHistoryOverview] = useState<SqliteHistoryOverview | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyFeedback, setHistoryFeedback] = useState<string | null>(null);
  const [historyQuery, setHistoryQuery] = useState('');
  const [searchResults, setSearchResults] = useState<HistoricalFindingRecord[] | null>(null);
  const [retentionDays, setRetentionDays] = useState(90);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const loadHistoryOverview = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await fetch(apiUrl('/api/history/overview'));
      if (!res.ok) {
        throw new Error(`History API unavailable (${res.status})`);
      }
      const data = (await res.json()) as SqliteHistoryOverview;
      setHistoryOverview(data);
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : 'Unable to load persistent SQLite history.'
      );
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistoryOverview();
  }, [loadHistoryOverview]);

  const handleHistorySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setHistoryError(null);
    if (!historyQuery.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await fetch(
        apiUrl(`/api/history/search?q=${encodeURIComponent(historyQuery.trim())}`)
      );
      const data = (await res.json()) as { results?: HistoricalFindingRecord[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Search failed.');
      setSearchResults(data.results || []);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Historical search failed.');
    }
  };

  const handleDeleteHistoricalSession = async (sessionId: string) => {
    setHistoryError(null);
    setHistoryFeedback(null);
    try {
      const res = await fetch(apiUrl(`/api/history/sessions/${encodeURIComponent(sessionId)}`), {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: 'Failed to delete session.' }));
        throw new Error(data.error || 'Failed to delete session.');
      }
      setHistoryFeedback(`Deleted session ${sessionId} from persistent history.`);
      await loadHistoryOverview();
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handlePruneRetention = async () => {
    setHistoryError(null);
    setHistoryFeedback(null);
    try {
      const res = await fetch(apiUrl('/api/history/retention'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ days: retentionDays }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Retention prune failed.');
      setHistoryFeedback(
        `Retention policy applied (${retentionDays} days): ${data.removedSessions ?? 0} old session(s) removed.`
      );
      await loadHistoryOverview();
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Retention prune failed.');
    }
  };

  const handleExportBackup = async () => {
    setHistoryError(null);
    try {
      const res = await fetch(apiUrl('/api/history/backup'));
      if (!res.ok) throw new Error('Failed to export historical memory backup.');
      const payload = await res.json();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `evotest-history-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setHistoryFeedback('Exported persistent SQLite history backup (.json).');
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Backup export failed.');
    }
  };

  const handleRestoreBackupFile = async (file: File) => {
    setHistoryError(null);
    setHistoryFeedback(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch(apiUrl('/api/history/restore'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Backup restore failed.');
      setHistoryFeedback(
        `Restored ${data.projectsRestored ?? 0} project(s), ${data.sessionsRestored ?? 0} session(s), and ${data.findingsRestored ?? 0} finding(s).`
      );
      await loadHistoryOverview();
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Invalid backup JSON file.');
    }
  };

  const liveStmResults = useMemo(() => {
    if (!stmQuery.trim()) return [];
    return retrieveStmChunks(stmChunks, stmQuery, 5);
  }, [stmChunks, stmQuery]);

  const policyTable = useMemo(
    () => computeLtmPolicyTable(ltmExperiences),
    [ltmExperiences]
  );

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#09090b] dark:text-[#FAFAFA]">
            Dual-Memory LS-CM Architecture
          </h2>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
            Short-Term Memory (RAG) stays strictly scoped to the active session. Long-Term Memory
            (RL) learns from developer patch approvals and syncs across devices.
          </p>
        </div>

        <div className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/10 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('stm')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'stm'
                ? 'bg-[#09090b] text-white dark:bg-white dark:text-[#09090b] shadow-xs'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA]'
            }`}
          >
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">STM · {stmChunks.length}</span>
            <span className="sm:hidden">STM</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ltm')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'ltm'
                ? 'bg-[#09090b] text-white dark:bg-white dark:text-[#09090b] shadow-xs'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA]'
            }`}
          >
            <Brain className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">LTM (RL · {ltmExperiences.length})</span>
            <span className="sm:hidden">LTM</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('sqlite');
              loadHistoryOverview();
            }}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'sqlite'
                ? 'bg-[#09090b] text-white dark:bg-white dark:text-[#09090b] shadow-xs'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA]'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">
              Persistent History ({historyOverview?.stats.totalSessions ?? 0})
            </span>
            <span className="sm:hidden">History</span>
          </button>
        </div>
      </div>

      {activeTab === 'stm' ? (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                  Interactive STM RAG Query Inspector
                </h3>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  Test TF-IDF cosine retrieval against the current session&apos;s indexed code chunks.
                </p>
              </div>
              <span className="text-xs font-mono text-[#52525B] dark:text-[#A1A1AA] tabular-nums">
                {stmChunks.length} session chunks
              </span>
            </div>

            <div className="relative max-w-xl">
              <Search className="w-3.5 h-3.5 text-[#52525B] dark:text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={stmQuery}
                onChange={(e) => setStmQuery(e.target.value)}
                placeholder="Query session STM (e.g. sql query customer_email, readFileSync, jwt verify)..."
                aria-label="Query Short-Term Memory chunks"
                className="w-full pl-8 pr-3 py-2 text-xs bg-[#FAF9F6] dark:bg-[#09090b] border border-black/10 dark:border-white/15 rounded-lg text-[#09090b] dark:text-[#FAFAFA] placeholder:text-[#52525B] dark:placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 focus:ring-[#09090b] dark:focus:ring-white"
              />
            </div>

            {stmQuery.trim() && (
              <div className="divide-y divide-black/[0.08] dark:divide-white/10 border border-black/[0.08] dark:border-white/10 rounded-lg">
                {liveStmResults.length === 0 ? (
                  <div className="p-4 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    No indexed chunks matched that query.
                  </div>
                ) : (
                  liveStmResults.map(({ chunk, score }) => (
                    <div key={chunk.id} className="p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-[#09090b] dark:text-[#FAFAFA]">
                          {chunk.filePath} · L{chunk.startLine}-L{chunk.endLine}
                        </span>
                        <span className="text-[#09090b] dark:text-[#FAFAFA] font-semibold tabular-nums">
                          similarity {score.toFixed(3)}
                        </span>
                      </div>
                      <pre className="p-2.5 bg-[#FAF9F6] dark:bg-[#09090b] border border-black/[0.06] dark:border-white/[0.08] rounded-lg text-[11px] font-mono text-[#09090b] dark:text-[#FAFAFA] overflow-x-auto max-h-28">
                        {chunk.content}
                      </pre>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/10">
              <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                Indexed Session Code Chunks
              </h3>
            </div>
            {stmChunks.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#52525B] dark:text-[#A1A1AA]">
                Short-Term Memory is empty for this fresh session. Import or load a project to
                populate the session RAG index.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] dark:border-white/10 text-[#52525B] dark:text-[#A1A1AA] bg-black/[0.02] dark:bg-white/[0.02]">
                      <th className="py-2.5 px-5 font-medium">Chunk ID</th>
                      <th className="py-2.5 px-4 font-medium">File Path</th>
                      <th className="py-2.5 px-4 font-medium">Language</th>
                      <th className="py-2.5 px-4 font-medium text-right">Line Range</th>
                      <th className="py-2.5 px-5 font-medium text-right">Indexed Tokens</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08] font-mono">
                    {stmChunks.map((chunk) => (
                      <tr key={chunk.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                        <td className="py-2.5 px-5 text-[#52525B] dark:text-[#A1A1AA]">
                          {chunk.id}
                        </td>
                        <td className="py-2.5 px-4 text-[#09090b] dark:text-[#FAFAFA]">
                          {chunk.filePath}
                        </td>
                        <td className="py-2.5 px-4 font-sans text-[#52525B] dark:text-[#A1A1AA]">
                          {formatLanguageDisplayName(chunk.language)}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
                          L{chunk.startLine}–L{chunk.endLine}
                        </td>
                        <td className="py-2.5 px-5 text-right tabular-nums text-[#09090b] dark:text-[#FAFAFA]">
                          {chunk.tokenCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {stmRetrievals.length > 0 && (
            <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/10">
                <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                  Agent Retrieval Trace ({stmRetrievals.length})
                </h3>
              </div>
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08] text-xs">
                {stmRetrievals.map((log) => (
                  <div key={log.id} className="px-5 py-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold capitalize text-[#09090b] dark:text-[#FAFAFA]">
                        {log.agent} agent
                      </span>
                      <span className="font-mono text-[#52525B] dark:text-[#A1A1AA] tabular-nums">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                      Top matches:{' '}
                      {log.results
                        .map((r) => `${r.filePath}:L${r.startLine}-${r.endLine} (${r.score.toFixed(2)})`)
                        .join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : activeTab === 'ltm' ? (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/10 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                  Learned Reinforcement Learning Policy (Q-Table)
                </h3>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
                  Updated incrementally (α = 0.35) whenever you approve, reject, or roll back a
                  proposed patch.
                </p>
              </div>
              <span className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                {memoryBackendLabel && memoryBackendLabel !== 'EvoTest Cloud'
                  ? `Synced · ${memoryBackendLabel}`
                  : cloudUserEmail
                    ? 'Cloud-synced across devices'
                    : 'Local session only'}
              </span>
            </div>

            {policyTable.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#52525B] dark:text-[#A1A1AA]">
                No RL policy updates recorded yet. Approve, reject, or roll back a patch to train
                the Long-Term Memory strategy weights.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] dark:border-white/10 text-[#52525B] dark:text-[#A1A1AA] bg-black/[0.02] dark:bg-white/[0.02]">
                      <th className="py-2.5 px-5 font-medium">Agent</th>
                      <th className="py-2.5 px-4 font-medium">Language</th>
                      <th className="py-2.5 px-4 font-medium">Verification Strategy</th>
                      <th className="py-2.5 px-4 font-medium text-right">Q-Value</th>
                      <th className="py-2.5 px-4 font-medium text-right">Trials</th>
                      <th className="py-2.5 px-4 font-medium text-right">Pass Rate</th>
                      <th className="py-2.5 px-5 font-medium text-right">Last Reward</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {policyTable.map((row) => (
                      <tr key={row.key} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                        <td className="py-2.5 px-5 capitalize font-medium text-[#09090b] dark:text-[#FAFAFA]">
                          {row.agent === 'green' ? 'Green Computing' : row.agent === 'qa' ? 'Functional QA' : 'Security'}
                        </td>
                        <td className="py-2.5 px-4 text-[#52525B] dark:text-[#A1A1AA]">
                          {formatLanguageDisplayName(row.language)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#09090b] dark:text-[#FAFAFA]">
                          {row.strategy}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                            row.qValue >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {row.qValue >= 0 ? `+${row.qValue.toFixed(3)}` : row.qValue.toFixed(3)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#09090b] dark:text-[#FAFAFA]">
                          {row.trials}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#09090b] dark:text-[#FAFAFA]">
                          {row.successRate.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
                          {row.lastReward >= 0 ? `+${row.lastReward.toFixed(1)}` : row.lastReward.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/10">
              <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                RL Experience Ledger ({ltmExperiences.length})
              </h3>
            </div>
            {ltmExperiences.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#52525B] dark:text-[#A1A1AA]">
                No historical RL experiences stored yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] dark:border-white/10 text-[#52525B] dark:text-[#A1A1AA] bg-black/[0.02] dark:bg-white/[0.02]">
                      <th className="py-2.5 px-5 font-medium">State Signature</th>
                      <th className="py-2.5 px-4 font-medium">Outcome</th>
                      <th className="py-2.5 px-4 font-medium text-right">Reward</th>
                      <th className="py-2.5 px-4 font-medium text-right">Q Update</th>
                      <th className="py-2.5 px-5 font-medium">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {ltmExperiences.map((exp) => (
                      <tr key={exp.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                        <td className="py-2.5 px-5 font-mono text-[#09090b] dark:text-[#FAFAFA]">
                          {exp.stateSignature}
                        </td>
                        <td className="py-2.5 px-4 capitalize text-[#09090b] dark:text-[#FAFAFA] whitespace-nowrap">
                          {exp.outcome.replace('_', ' ')}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            exp.reward >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {exp.reward >= 0 ? `+${exp.reward.toFixed(1)}` : exp.reward.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                          {exp.qValueBefore.toFixed(2)} → {exp.qValueAfter.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-5 text-[#52525B] dark:text-[#A1A1AA] max-w-md truncate">
                          {exp.summary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                  Persistent SQLite Historical Testing Memory
                </h3>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
                  Survives restarts at zero cost. Tracks projects, runs, findings, regressions, and
                  patch history (EvoTest self-tests are stored separately).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={loadHistoryOverview}
                  disabled={historyLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white dark:bg-[#0A0A0A] border border-black/10 dark:border-white/15 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {historyLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white dark:bg-[#0A0A0A] border border-black/10 dark:border-white/15 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Backup JSON
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white dark:bg-[#0A0A0A] border border-black/10 dark:border-white/15 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Restore JSON
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json"
                  className="sr-only"
                  aria-label="Restore historical memory JSON backup"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleRestoreBackupFile(f);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>

            {historyError && (
              <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/25 rounded-lg">
                {historyError}
              </div>
            )}
            {historyFeedback && (
              <div className="p-3 text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg">
                {historyFeedback}
              </div>
            )}

            {historyOverview && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: 'Tracked Projects', value: historyOverview.stats.totalProjects },
                  { label: 'User Sessions', value: historyOverview.stats.totalSessions },
                  { label: 'Stored Findings', value: historyOverview.stats.totalFindings },
                  { label: 'Patch Decisions', value: historyOverview.stats.totalPatchDecisions },
                  { label: 'Self-Test Runs', value: historyOverview.stats.selfTestRuns },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-3 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10"
                  >
                    <div className="font-mono text-lg font-bold tabular-nums text-[#09090b] dark:text-[#FAFAFA]">
                      {stat.value}
                    </div>
                    <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/[0.08] dark:border-white/10">
              <form onSubmit={handleHistorySearch} className="flex items-center gap-2 flex-1 min-w-[240px]">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-3.5 h-3.5 text-[#52525B] dark:text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={historyQuery}
                    onChange={(e) => {
                      setHistoryQuery(e.target.value);
                      if (!e.target.value.trim()) setSearchResults(null);
                    }}
                    placeholder="Search past findings by title, file, or issue code..."
                    aria-label="Search historical findings"
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAF9F6] dark:bg-[#09090b] border border-black/10 dark:border-white/15 rounded-lg text-[#09090b] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#09090b] dark:focus:ring-white"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
                >
                  Search
                </button>
              </form>

              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="retention-days" className="text-[#52525B] dark:text-[#A1A1AA]">
                  Retention:
                </label>
                <select
                  id="retention-days"
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(Number(e.target.value))}
                  className="px-2 py-1 text-xs bg-white dark:bg-[#0A0A0A] border border-black/10 dark:border-white/15 rounded-lg text-[#09090b] dark:text-[#FAFAFA]"
                >
                  <option value={30}>30 days</option>
                  <option value={90}>90 days</option>
                  <option value={180}>180 days</option>
                  <option value={365}>365 days</option>
                </select>
                <button
                  type="button"
                  onClick={handlePruneRetention}
                  className="px-2.5 py-1 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white dark:bg-[#0A0A0A] border border-black/10 dark:border-white/15 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Prune Old
                </button>
              </div>
            </div>

            {searchResults !== null && (
              <div className="border border-black/[0.08] dark:border-white/10 rounded-lg overflow-hidden">
                <div className="px-4 py-2 bg-black/[0.02] dark:bg-white/[0.03] border-b border-black/[0.08] dark:border-white/10 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                    Search Matches ({searchResults.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryQuery('');
                      setSearchResults(null);
                    }}
                    className="text-[#52525B] dark:text-[#A1A1AA] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                {searchResults.length === 0 ? (
                  <div className="p-4 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    No historical findings matched &ldquo;{historyQuery}&rdquo;.
                  </div>
                ) : (
                  <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08] max-h-64 overflow-y-auto">
                    {searchResults.map((f) => (
                      <div key={f.id} className="px-4 py-2.5 text-xs flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-medium text-[#09090b] dark:text-[#FAFAFA] truncate">
                            <span className="font-mono text-[#52525B] dark:text-[#A1A1AA] mr-2">
                              {f.issueCode}
                            </span>
                            {f.title}
                          </div>
                          <div className="font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                            {f.filePath}:L{f.startLine} · {f.agent} · {f.historicalStatus} · patch:{' '}
                            {f.patchStatus}
                          </div>
                        </div>
                        <span className="font-mono text-[11px] uppercase text-[#52525B] dark:text-[#A1A1AA] shrink-0">
                          {f.severity}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/10 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                Recorded Testing Sessions ({historyOverview?.sessions.length ?? 0})
              </h3>
              <span className="text-[11px] font-mono text-[#52525B] dark:text-[#A1A1AA]">
                User projects only
              </span>
            </div>
            {!historyOverview || historyOverview.sessions.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#52525B] dark:text-[#A1A1AA]">
                No testing runs have been persisted to SQLite yet. Run a codebase or Website URL
                verification to begin tracking historical trends.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] dark:border-white/10 text-[#52525B] dark:text-[#A1A1AA] bg-black/[0.02] dark:bg-white/[0.02]">
                      <th className="py-2.5 px-5 font-medium">Project / Target</th>
                      <th className="py-2.5 px-4 font-medium">Method</th>
                      <th className="py-2.5 px-4 font-medium">Engine</th>
                      <th className="py-2.5 px-4 font-medium text-right">Findings</th>
                      <th className="py-2.5 px-4 font-medium text-right">Recorded</th>
                      <th className="py-2.5 px-5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {historyOverview.sessions.map((s) => (
                      <tr key={s.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                        <td className="py-2.5 px-5">
                          <div className="font-medium text-[#09090b] dark:text-[#FAFAFA]">
                            {s.projectName}
                          </div>
                          <div className="font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA] truncate max-w-xs">
                            {s.targetUrl || s.projectKey}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 capitalize text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                          {s.sourceType}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                          {s.modelUsed}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#09090b] dark:text-[#FAFAFA] whitespace-nowrap">
                          {s.findingsCount}{' '}
                          <span className="text-[#52525B] dark:text-[#A1A1AA]">
                            ({s.criticalCount}C/{s.highCount}H)
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                          {new Date(s.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleDeleteHistoricalSession(s.id)}
                            aria-label={`Delete historical session ${s.projectName}`}
                            className="inline-flex items-center text-zinc-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
