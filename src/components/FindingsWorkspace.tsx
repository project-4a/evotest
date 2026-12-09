import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  Download,
  FileCode2,
  GitCompare,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { BugReportFormat } from '../lib/bugReport';
import type { AgentType, Finding, PatchStatus, ProjectFile, Severity } from '../types/evotest';

interface FindingsWorkspaceProps {
  scopeAgent: AgentType | 'all';
  findings: Finding[];
  files: ProjectFile[];
  selectedFindingId: string | null;
  onSelectFinding: (findingId: string | null) => void;
  onOpenPatchReview: (finding: Finding) => void;
  onRollbackPatch: (finding: Finding) => void;
  onDownloadBugReport: (format?: BugReportFormat) => void;
  onGoToRuns: () => void;
}

const SEVERITY_COLORS: Record<Severity, string> = {
  critical: 'text-red-700 dark:text-red-400 font-semibold',
  high: 'text-orange-700 dark:text-orange-400 font-semibold',
  medium: 'text-amber-700 dark:text-amber-400 font-medium',
  low: 'text-blue-700 dark:text-blue-400 font-medium',
  info: 'text-slate-500 dark:text-slate-400',
};

const PATCH_STATUS_STYLE: Record<PatchStatus, string> = {
  proposed: 'text-slate-600 dark:text-slate-400',
  approved: 'text-blue-700 dark:text-blue-400 font-medium',
  applied: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  rejected: 'text-red-700 dark:text-red-400',
  rolled_back: 'text-amber-700 dark:text-amber-400',
};

function agentLabel(agent: AgentType): string {
  if (agent === 'security') return 'Security';
  if (agent === 'green') return 'Green Computing';
  return 'Functional QA';
}

export function FindingsWorkspace({
  scopeAgent,
  findings,
  files,
  selectedFindingId,
  onSelectFinding,
  onOpenPatchReview,
  onRollbackPatch,
  onDownloadBugReport,
  onGoToRuns,
}: FindingsWorkspaceProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<Severity | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<PatchStatus | 'all'>('all');
  const [inspectedFilePath, setInspectedFilePath] = useState<string | null>(null);

  const filteredFindings = useMemo(() => {
    return findings.filter((f) => {
      if (scopeAgent !== 'all' && f.agent !== scopeAgent) return false;
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
      if (statusFilter !== 'all' && f.patchStatus !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          f.title.toLowerCase().includes(q) ||
          f.filePath.toLowerCase().includes(q) ||
          f.issueCode.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [findings, scopeAgent, severityFilter, statusFilter, searchQuery]);

  const selectedFinding = useMemo(
    () => findings.find((f) => f.id === selectedFindingId) ?? null,
    [findings, selectedFindingId]
  );

  const activeFilePath = inspectedFilePath || selectedFinding?.filePath || files[0]?.path || null;
  const activeFile = useMemo(
    () => files.find((f) => f.path === activeFilePath) ?? null,
    [files, activeFilePath]
  );

  const findingsByFile = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of filteredFindings) {
      map.set(f.filePath, (map.get(f.filePath) ?? 0) + 1);
    }
    return map;
  }, [filteredFindings]);

  if (findings.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-10">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center">
          <Code2 className="w-7 h-7 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No Verification Findings Yet
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Run the multi-agent verification pipeline to inspect security vulnerabilities, green
            computing bottlenecks, and functional QA defects directly alongside source code.
          </p>
          <button
            type="button"
            onClick={onGoToRuns}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
          >
            Go to Testing Runs
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden">
      {/* Filter Toolbar */}
      <div className="px-6 py-3 bg-white dark:bg-[#0F1420] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by ID, file, or title..."
              aria-label="Filter findings"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as Severity | 'all')}
            className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="info">Info</option>
          </select>

          <select
            aria-label="Filter by patch status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PatchStatus | 'all')}
            className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Patch States</option>
            <option value="proposed">Proposed</option>
            <option value="applied">Applied</option>
            <option value="rejected">Rejected</option>
            <option value="rolled_back">Rolled Back</option>
          </select>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          <span>
            {filteredFindings.length} of {findings.length} shown
          </span>
          <button
            type="button"
            onClick={() => onDownloadBugReport('markdown')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-sans text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download Bug Report
          </button>
          {selectedFinding && (
            <button
              type="button"
              onClick={() => {
                onSelectFinding(null);
                setInspectedFilePath(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 font-sans text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Findings
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Either Table List OR 3-Panel Code Inspection Split View */}
      {!selectedFinding ? (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                    <th className="py-2.5 px-4 font-medium">ID</th>
                    <th className="py-2.5 px-4 font-medium">Issue Title</th>
                    <th className="py-2.5 px-4 font-medium">Agent</th>
                    <th className="py-2.5 px-4 font-medium">Severity</th>
                    <th className="py-2.5 px-4 font-medium">File & Line</th>
                    <th className="py-2.5 px-4 font-medium">Verification</th>
                    <th className="py-2.5 px-4 font-medium">Patch Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredFindings.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                        No findings match the active filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredFindings.map((finding) => (
                      <tr
                        key={finding.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {finding.issueCode}
                        </td>
                        <td className="py-3 px-4 max-w-md">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectFinding(finding.id);
                              setInspectedFilePath(finding.filePath);
                            }}
                            className="text-left font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                          >
                            {finding.title}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {agentLabel(finding.agent)}
                        </td>
                        <td className={`py-3 px-4 text-xs capitalize whitespace-nowrap ${SEVERITY_COLORS[finding.severity]}`}>
                          {finding.severity}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {finding.filePath}:{finding.startLine}
                        </td>
                        <td className="py-3 px-4 text-xs capitalize text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {finding.verificationStatus.replace('_', ' ')}
                        </td>
                        <td className={`py-3 px-4 text-xs capitalize whitespace-nowrap ${PATCH_STATUS_STYLE[finding.patchStatus]}`}>
                          {finding.patchStatus.replace('_', ' ')}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectFinding(finding.id);
                              setInspectedFilePath(finding.filePath);
                            }}
                            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Inspect Code
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* 3-Panel Code Inspection Interface */
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden bg-white dark:bg-[#0F1420]">
          {/* Left Panel: File Explorer */}
          <div className="hidden lg:flex lg:col-span-3 xl:col-span-2 flex-col border-r border-slate-200 dark:border-slate-800 min-h-0">
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Project Files
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {files.map((file) => {
                const count = findingsByFile.get(file.path) ?? 0;
                const isSelected = activeFile?.path === file.path;
                const isModified = file.content !== file.originalContent;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setInspectedFilePath(file.path)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs font-mono rounded transition-colors ${
                      isSelected
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0 truncate">
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-60" />
                      <span className="truncate">{file.path}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-[11px]">
                      {isModified ? 'M ' : ''}
                      {count > 0 ? count : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center Panel: Line-Numbered Source Code Viewer */}
          <div className="lg:col-span-5 xl:col-span-6 flex flex-col border-r border-slate-200 dark:border-slate-800 min-h-0">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/50 shrink-0">
              <div className="font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
                {activeFile?.path || selectedFinding.filePath}
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {activeFile && activeFile.content !== activeFile.originalContent
                  ? 'Working copy patched'
                  : 'Original source'}
                {' · '}
                L{selectedFinding.startLine}–L{selectedFinding.endLine}
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[#FAFBFC] dark:bg-[#0B0F17]">
              {activeFile ? (
                <pre className="py-3 text-xs font-mono leading-6">
                  {activeFile.content.split('\n').map((line, index) => {
                    const lineNumber = index + 1;
                    const isHighlighted =
                      activeFile.path === selectedFinding.filePath &&
                      lineNumber >= selectedFinding.startLine &&
                      lineNumber <= selectedFinding.endLine;
                    return (
                      <div
                        key={lineNumber}
                        className={`flex px-3 ${
                          isHighlighted
                            ? selectedFinding.patchStatus === 'applied'
                              ? 'bg-emerald-500/12 dark:bg-emerald-500/15'
                              : 'bg-red-500/10 dark:bg-red-500/15'
                            : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/30'
                        }`}
                      >
                        <span className="w-10 pr-3 text-right select-none text-slate-400 dark:text-slate-600 tabular-nums shrink-0">
                          {lineNumber}
                        </span>
                        <code className="text-slate-800 dark:text-slate-200 whitespace-pre">
                          {line || ' '}
                        </code>
                      </div>
                    );
                  })}
                </pre>
              ) : (
                <div className="p-6 text-xs text-slate-500">File content unavailable.</div>
              )}
            </div>
          </div>

          {/* Right Panel: Structured Finding Details & Patch Control */}
          <div className="lg:col-span-4 xl:col-span-4 flex flex-col min-h-0 bg-white dark:bg-[#111827]">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  {selectedFinding.issueCode} · {agentLabel(selectedFinding.agent)}
                </span>
                <span className={`capitalize ${SEVERITY_COLORS[selectedFinding.severity]}`}>
                  {selectedFinding.severity}
                </span>
              </div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                {selectedFinding.title}
              </h3>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {selectedFinding.filePath}:L{selectedFinding.startLine}-L{selectedFinding.endLine}
                {' · '}
                <span className={`capitalize font-sans ${PATCH_STATUS_STYLE[selectedFinding.patchStatus]}`}>
                  {selectedFinding.patchStatus.replace('_', ' ')}
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              <div>
                <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Description
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  {selectedFinding.description}
                </p>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Evidence</h4>
                <pre className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded font-mono text-[11px] text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap">
                  {selectedFinding.evidence}
                </pre>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Impact</h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  {selectedFinding.impact}
                </p>
              </div>

              {selectedFinding.resourceImpact && (
                <div>
                  <h4 className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                    Estimated Resource & Energy Impact
                  </h4>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {selectedFinding.resourceImpact}
                  </p>
                </div>
              )}

              {selectedFinding.reproductionSteps && (
                <div className="space-y-1.5">
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100">
                    Reproduction & Contract Verification
                  </h4>
                  <p className="text-slate-600 dark:text-slate-400">{selectedFinding.reproductionSteps}</p>
                  {selectedFinding.expectedResult && (
                    <p className="text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">Expected: </span>
                      {selectedFinding.expectedResult}
                    </p>
                  )}
                  {selectedFinding.actualResult && (
                    <p className="text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">Actual: </span>
                      {selectedFinding.actualResult}
                    </p>
                  )}
                </div>
              )}

              <div>
                <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Recommendation
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  {selectedFinding.recommendation}
                </p>
              </div>

              {selectedFinding.orchestratorNotes && (
                <div className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded">
                  <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Central Orchestrator Note
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">
                    {selectedFinding.orchestratorNotes}
                  </p>
                </div>
              )}

              {selectedFinding.validationNotes && (
                <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 rounded">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300 mb-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Automated Re-Test Result
                  </div>
                  <p className="text-emerald-700 dark:text-emerald-400 leading-relaxed">
                    {selectedFinding.validationNotes}
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0">
              {selectedFinding.patchStatus === 'applied' ? (
                <button
                  type="button"
                  onClick={() => onRollbackPatch(selectedFinding)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/40 border border-amber-300 dark:border-amber-800 rounded-md transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Rollback Applied Patch
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenPatchReview(selectedFinding)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  Review Proposed Patch
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
