import React, { useMemo, useState } from 'react';
import { Brain, Database, Search } from 'lucide-react';
import { computeLtmPolicyTable, retrieveStmChunks } from '../lib/memoryEngine';
import { formatLanguageDisplayName } from '../lib/staticAnalyzers';
import type { LtmExperience, StmChunk, StmRetrievalLog } from '../types/evotest';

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
  const [activeTab, setActiveTab] = useState<'stm' | 'ltm'>('stm');
  const [stmQuery, setStmQuery] = useState('');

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
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Dual-Memory LS-CM Architecture
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Short-Term Memory (RAG) stays strictly scoped to the active session. Long-Term Memory
            (RL) learns from developer patch approvals and syncs across devices.
          </p>
        </div>

        <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-md">
          <button
            type="button"
            onClick={() => setActiveTab('stm')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === 'stm'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Short-Term Memory (STM · {stmChunks.length})</span>
            <span className="sm:hidden">STM · {stmChunks.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ltm')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === 'ltm'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Brain className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Long-Term Memory (LTM · {ltmExperiences.length})</span>
            <span className="sm:hidden">LTM · {ltmExperiences.length}</span>
          </button>
        </div>
      </div>

      {activeTab === 'stm' ? (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Interactive STM RAG Query Inspector
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Test TF-IDF cosine retrieval against the current session&apos;s indexed code chunks.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {stmChunks.length} session chunks
              </span>
            </div>

            <div className="relative max-w-xl">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={stmQuery}
                onChange={(e) => setStmQuery(e.target.value)}
                placeholder="Query session STM (e.g. sql query customer_email, readFileSync, jwt verify)..."
                aria-label="Query Short-Term Memory chunks"
                className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {stmQuery.trim() && (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                {liveStmResults.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
                    No indexed chunks matched that query.
                  </div>
                ) : (
                  liveStmResults.map(({ chunk, score }) => (
                    <div key={chunk.id} className="p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-slate-900 dark:text-slate-100">
                          {chunk.filePath} · L{chunk.startLine}-L{chunk.endLine}
                        </span>
                        <span className="text-blue-600 dark:text-blue-400 tabular-nums">
                          similarity {score.toFixed(3)}
                        </span>
                      </div>
                      <pre className="p-2.5 bg-slate-50 dark:bg-slate-900 rounded text-[11px] font-mono text-slate-700 dark:text-slate-300 overflow-x-auto max-h-28">
                        {chunk.content}
                      </pre>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Indexed Session Code Chunks
              </h3>
            </div>
            {stmChunks.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Short-Term Memory is empty for this fresh session. Import or load a project to
                populate the session RAG index.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-5 font-medium">Chunk ID</th>
                      <th className="py-2.5 px-4 font-medium">File Path</th>
                      <th className="py-2.5 px-4 font-medium">Language</th>
                      <th className="py-2.5 px-4 font-medium text-right">Line Range</th>
                      <th className="py-2.5 px-5 font-medium text-right">Indexed Tokens</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono">
                    {stmChunks.map((chunk) => (
                      <tr key={chunk.id}>
                        <td className="py-2.5 px-5 text-slate-500 dark:text-slate-400">
                          {chunk.id}
                        </td>
                        <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100">
                          {chunk.filePath}
                        </td>
                        <td className="py-2.5 px-4 font-sans text-slate-600 dark:text-slate-400">
                          {formatLanguageDisplayName(chunk.language)}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-slate-600 dark:text-slate-400">
                          L{chunk.startLine}–L{chunk.endLine}
                        </td>
                        <td className="py-2.5 px-5 text-right tabular-nums text-slate-900 dark:text-slate-100">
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
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Agent Retrieval Trace ({stmRetrievals.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {stmRetrievals.map((log) => (
                  <div key={log.id} className="px-5 py-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold capitalize text-slate-900 dark:text-slate-100">
                        {log.agent} agent
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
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
      ) : (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Learned Reinforcement Learning Policy (Q-Table)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Updated incrementally (α = 0.35) whenever you approve, reject, or roll back a
                  proposed patch.
                </p>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {memoryBackendLabel && memoryBackendLabel !== 'EvoTest Cloud'
                  ? `Synced · ${memoryBackendLabel}`
                  : cloudUserEmail
                    ? 'Cloud-synced across devices'
                    : 'Local session only'}
              </span>
            </div>

            {policyTable.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No RL policy updates recorded yet. Approve, reject, or roll back a patch to train
                the Long-Term Memory strategy weights.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-5 font-medium">Agent</th>
                      <th className="py-2.5 px-4 font-medium">Language</th>
                      <th className="py-2.5 px-4 font-medium">Verification Strategy</th>
                      <th className="py-2.5 px-4 font-medium text-right">Q-Value</th>
                      <th className="py-2.5 px-4 font-medium text-right">Trials</th>
                      <th className="py-2.5 px-4 font-medium text-right">Pass Rate</th>
                      <th className="py-2.5 px-5 font-medium text-right">Last Reward</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {policyTable.map((row) => (
                      <tr key={row.key}>
                        <td className="py-2.5 px-5 capitalize font-medium text-slate-900 dark:text-slate-100">
                          {row.agent === 'green' ? 'Green Computing' : row.agent === 'qa' ? 'Functional QA' : 'Security'}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                          {formatLanguageDisplayName(row.language)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-800 dark:text-slate-200">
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
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.trials}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.successRate.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {row.lastReward >= 0 ? `+${row.lastReward.toFixed(1)}` : row.lastReward.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                RL Experience Ledger ({ltmExperiences.length})
              </h3>
            </div>
            {ltmExperiences.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No historical RL experiences stored yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-5 font-medium">State Signature</th>
                      <th className="py-2.5 px-4 font-medium">Outcome</th>
                      <th className="py-2.5 px-4 font-medium text-right">Reward</th>
                      <th className="py-2.5 px-4 font-medium text-right">Q Update</th>
                      <th className="py-2.5 px-5 font-medium">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {ltmExperiences.map((exp) => (
                      <tr key={exp.id}>
                        <td className="py-2.5 px-5 font-mono text-slate-800 dark:text-slate-200">
                          {exp.stateSignature}
                        </td>
                        <td className="py-2.5 px-4 capitalize text-slate-700 dark:text-slate-300 whitespace-nowrap">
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
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {exp.qValueBefore.toFixed(2)} → {exp.qValueAfter.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-5 text-slate-600 dark:text-slate-400 max-w-md truncate">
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
      )}
    </div>
  );
}
