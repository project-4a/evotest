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
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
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
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
          Skipped
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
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
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            No Active Project Loaded
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Import a ZIP archive, connect a public GitHub repository, or load the sample service to
            configure and execute a multi-agent verification run.
          </p>
          <button
            type="button"
            onClick={onGoToProjects}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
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
    accent: string;
  }[] = [
    {
      id: 'security',
      name: 'Security Agent',
      scope: 'SQL/command injection, secrets, weak crypto, path traversal, XSS',
      icon: Shield,
      accent: 'text-red-600 dark:text-red-400',
    },
    {
      id: 'green',
      name: 'Green Computing Agent',
      scope: 'N+1 DB queries, O(n²) loops, blocking I/O, wasted CPU/energy',
      icon: Leaf,
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      id: 'qa',
      name: 'Functional QA Agent',
      scope: 'Boundary bugs, null safety, unhandled async throws, edge cases',
      icon: CheckCircle2,
      accent: 'text-blue-600 dark:text-blue-400',
    },
  ];

  const orderedRows: (AgentType | 'orchestrator')[] = ['security', 'green', 'qa', 'orchestrator'];

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Run Configuration · {project.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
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
              className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="gemini-4-hydrogen">Gemini 4 Flash (Recommended)</option>
              <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Fastest)</option>
            </select>

            <button
              type="button"
              onClick={onStartRun}
              disabled={isRunning || !anyAgentEnabled}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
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
                className={`flex items-start gap-3 p-4 rounded-md border cursor-pointer transition-colors ${
                  checked
                    ? 'border-blue-500/60 bg-blue-50/40 dark:bg-blue-500/5'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 opacity-75'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={isRunning}
                  onChange={() => onToggleAgent(card.id)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <Icon className={`w-4 h-4 ${card.accent}`} />
                    {card.name}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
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
          className="flex items-start gap-2.5 p-4 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{runError}</span>
        </div>
      )}

      {/* Live Multi-Agent Execution Workspace */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Live Multi-Agent Pipeline
          </h3>
          {runComplete && (
            <button
              type="button"
              onClick={onGoToFindings}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Review Consolidated Findings
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {orderedRows.map((key) => {
            const state = agentStates[key];
            return (
              <div
                key={key}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {state.label}
                    </span>
                    <StatusLabel status={state.status} />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                    {state.message}
                  </p>
                  {state.strategyUsed && (
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      RL Strategy: {state.strategyUsed}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {state.findingsCount}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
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
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Central Orchestrator Conflict Resolutions ({conflicts.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {conflicts.map((conflict) => (
              <div key={conflict.id} className="px-6 py-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {conflict.filePath} · {conflict.lineRange}
                  </span>
                  <span className="font-medium text-amber-700 dark:text-amber-400">
                    Priority enforced: {conflict.winningPriority.toUpperCase()}
                  </span>
                </div>
                <p className="text-sm text-slate-900 dark:text-slate-100">{conflict.summary}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400">{conflict.resolution}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {stmRetrievals.length > 0 && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Session Short-Term Memory (STM · RAG) Context Retrievals
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {stmRetrievals.map((log) => (
              <div key={log.id} className="px-6 py-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold capitalize text-slate-900 dark:text-slate-100">
                    {log.agent} agent query
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    {log.results.length} chunks retrieved
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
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
