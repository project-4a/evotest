import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  GitMerge,
  Leaf,
  Loader2,
  Play,
  Shield,
  XCircle,
} from 'lucide-react';
import type {
  AgentProgress,
  AgentType,
  ConflictResolution,
  ProjectMetadata,
  StmRetrievalLog,
  SupportedModel,
} from '../types/evotest';

interface TestingRunsViewProps {
  project: ProjectMetadata | null;
  enabledAgents: Record<AgentType, boolean>;
  onToggleAgent: (agent: AgentType) => void;
  selectedModel: SupportedModel;
  onChangeModel: (model: SupportedModel) => void;
  isRunning: boolean;
  runError: string | null;
  agentStates: Record<AgentType | 'orchestrator', AgentProgress>;
  stmRetrievals: StmRetrievalLog[];
  conflicts: ConflictResolution[];
  onStartRun: () => void;
  onGoToProjects: () => void;
  onGoToFindings: () => void;
}

function StatusLabel({ status }: { status: AgentProgress['status'] }) {
  switch (status) {
    case 'running':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA]">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Running
        </span>
      );
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Completed
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400">
          <XCircle className="w-3.5 h-3.5" />
          Failed
        </span>
      );
    case 'skipped':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400 dark:text-zinc-500">
          Skipped
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
          <Clock className="w-3.5 h-3.5" />
          Waiting
        </span>
      );
  }
}

export function TestingRunsView({
  project,
  enabledAgents,
  onToggleAgent,
  selectedModel,
  onChangeModel,
  isRunning,
  runError,
  agentStates,
  stmRetrievals,
  conflicts,
  onStartRun,
  onGoToProjects,
  onGoToFindings,
}: TestingRunsViewProps) {
  if (!project) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-10">
        <div className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-8 text-center">
          <h2 className="font-display text-lg font-semibold text-[#09090b] dark:text-[#FAFAFA]">
            No Active Project Loaded
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A1AA] max-w-md mx-auto">
            Import a ZIP archive, connect a public GitHub repository, or load the sample service to
            configure and execute a multi-agent verification run.
          </p>
          <button
            type="button"
            onClick={onGoToProjects}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
          >
            Go to Projects
          </button>
        </div>
      </div>
    );
  }

  const anyAgentEnabled = enabledAgents.security || enabledAgents.green || enabledAgents.qa;
  const runComplete = agentStates.orchestrator.status === 'completed';

  const agentConfigCards: {
    id: AgentType;
    name: string;
    scope: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'security',
      name: 'Security Agent',
      scope: 'SQL/command injection, secrets, weak crypto, path traversal, XSS',
      icon: Shield,
    },
    {
      id: 'green',
      name: 'Green Computing Agent',
      scope: 'N+1 DB queries, O(n²) loops, blocking I/O, wasted CPU/energy',
      icon: Leaf,
    },
    {
      id: 'qa',
      name: 'Functional QA Agent',
      scope: 'Boundary bugs, null safety, unhandled async throws, edge cases',
      icon: CheckCircle2,
    },
  ];

  const orderedRows: (AgentType | 'orchestrator')[] = ['security', 'green', 'qa', 'orchestrator'];

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-black/[0.08] dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#09090b] dark:text-[#FAFAFA]">
              Run Configuration · {project.name}
            </h2>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
              Select specialised verification agents to execute in parallel over the session STM
              index.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="run-model-select" className="sr-only">
              Verification Model
            </label>
            <select
              id="run-model-select"
              value={selectedModel}
              onChange={(e) => onChangeModel(e.target.value as SupportedModel)}
              disabled={isRunning}
              className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0A0A0A] border border-black/15 dark:border-white/15 rounded-lg text-[#09090b] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#09090b] dark:focus:ring-white"
            >
              <option value="gemini-4-hydrogen">Gemini 4 Flash (Free Tier · Recommended)</option>
              <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Free Tier · Fastest)</option>
            </select>

            <button
              type="button"
              onClick={onStartRun}
              disabled={isRunning || !anyAgentEnabled}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Executing Agents...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Start Testing Run
                </>
              )}
            </button>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          {agentConfigCards.map((card) => {
            const Icon = card.icon;
            const checked = enabledAgents[card.id];
            return (
              <label
                key={card.id}
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                  checked
                    ? 'border-[#09090b]/40 dark:border-white/30 bg-black/[0.03] dark:bg-white/[0.05]'
                    : 'border-black/[0.08] dark:border-white/10 bg-white dark:bg-[#0A0A0A] opacity-65'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={isRunning}
                  onChange={() => onToggleAgent(card.id)}
                  className="mt-1 h-4 w-4 rounded border-zinc-400 accent-[#09090b] dark:accent-white"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                    <Icon className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA]" />
                    {card.name}
                  </div>
                  <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                    {card.scope}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      {runError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/25 rounded-xl"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{runError}</span>
        </div>
      )}

      {/* Live Multi-Agent Execution Workspace */}
      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-black/[0.08] dark:border-white/10 flex items-center justify-between gap-4">
          <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
            Live Multi-Agent Pipeline
          </h3>
          {runComplete && (
            <button
              type="button"
              onClick={onGoToFindings}
              className="text-xs font-semibold text-[#09090b] dark:text-[#FAFAFA] underline underline-offset-4 hover:opacity-75 whitespace-nowrap cursor-pointer"
            >
              Review Consolidated Findings
            </button>
          )}
        </div>

        <div className="divide-y divide-black/[0.08] dark:divide-white/10">
          {orderedRows.map((key) => {
            const state = agentStates[key];
            return (
              <div
                key={key}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                      {state.label}
                    </span>
                    <StatusLabel status={state.status} />
                  </div>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] break-words">
                    {state.message}
                  </p>
                  {state.strategyUsed && (
                    <div className="text-[11px] font-mono text-[#52525B] dark:text-[#A1A1AA]">
                      RL Strategy: {state.strategyUsed}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="font-mono text-sm font-semibold tabular-nums text-[#09090b] dark:text-[#FAFAFA]">
                      {state.findingsCount}
                    </div>
                    <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                      {key === 'orchestrator' ? 'consolidated' : 'candidates'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {conflicts.length > 0 && (
        <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-black/[0.08] dark:border-white/10 flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
              Central Orchestrator Conflict Resolutions ({conflicts.length})
            </h3>
          </div>
          <div className="divide-y divide-black/[0.08] dark:divide-white/10">
            {conflicts.map((conflict) => (
              <div key={conflict.id} className="px-6 py-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[#52525B] dark:text-zinc-300">
                    {conflict.filePath} · {conflict.lineRange}
                  </span>
                  <span className="font-medium text-amber-700 dark:text-amber-400">
                    Priority enforced: {conflict.winningPriority.toUpperCase()}
                  </span>
                </div>
                <p className="text-sm text-[#09090b] dark:text-[#FAFAFA]">{conflict.summary}</p>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">{conflict.resolution}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {stmRetrievals.length > 0 && (
        <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
          <div className="px-6 py-3.5 border-b border-black/[0.08] dark:border-white/10">
            <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
              Session Short-Term Memory (STM · RAG) Context Retrievals
            </h3>
          </div>
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {stmRetrievals.map((log) => (
              <div key={log.id} className="px-6 py-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold capitalize text-[#09090b] dark:text-[#FAFAFA]">
                    {log.agent} agent query
                  </span>
                  <span className="font-mono text-[#52525B] dark:text-[#A1A1AA] tabular-nums">
                    {log.results.length} chunks retrieved
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  {log.results.slice(0, 4).map((r) => (
                    <span key={r.chunkId}>
                      {r.filePath}:L{r.startLine}-{r.endLine} ({r.score.toFixed(2)})
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
