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
          <h2 className="font-display text-lg font-semibold text-[#09090b] dark:text-[#FAFAFA]">
            Dual-Memory LS-CM Architecture
          </h2>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
            Short-Term Memory (RAG) stays strictly scoped to the active session. Long-Term Memory
            (RL) learns from developer patch approvals and syncs across devices.
          </p>
        </div>

        <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/10 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('stm')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'stm'
                ? 'bg-[#09090b] text-white dark:bg-white dark:text-[#09090b] shadow-xs'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA]'
            }`}
          >
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Short-Term Memory (STM · {stmChunks.length})</span>
            <span className="sm:hidden">STM · {stmChunks.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ltm')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'ltm'
                ? 'bg-[#09090b] text-white dark:bg-white dark:text-[#09090b] shadow-xs'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA]'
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
      ) : (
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
      )}
    </div>
  );
}
