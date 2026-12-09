import React from 'react';
import {
  ArrowRight,
  Cloud,
  Download,
  FolderGit2,
  Play,
  Shield,
  Leaf,
  CheckCircle2,
  Upload,
} from 'lucide-react';
import { LanguageBreakdown } from './LanguageBreakdown';
import type { BugReportFormat } from '../lib/bugReport';
import type {
  CloudSessionSummary,
  ConflictResolution,
  Finding,
  ProjectFile,
  ProjectMetadata,
  WorkspaceSection,
} from '../types/evotest';

interface OverviewViewProps {
  project: ProjectMetadata | null;
  files: ProjectFile[];
  findings: Finding[];
  conflicts: ConflictResolution[];
  analysisSummary: string;
  cloudSessions: CloudSessionSummary[];
  cloudUserEmail: string | null;
  onNavigate: (section: WorkspaceSection) => void;
  onLoadSampleProject: () => void;
  onResumeCloudSession: (sessionId: string) => void;
  onSelectFinding: (finding: Finding) => void;
  onDownloadBugReport: (format?: BugReportFormat) => void;
  onSignIn: () => void;
}

const SEVERITY_TEXT_CLASS: Record<string, string> = {
  critical: 'text-red-700 dark:text-red-400 font-semibold',
  high: 'text-orange-700 dark:text-orange-400 font-semibold',
  medium: 'text-amber-700 dark:text-amber-400 font-medium',
  low: 'text-zinc-700 dark:text-zinc-300 font-medium',
  info: 'text-[#52525B] dark:text-[#A1A1AA]',
};

export function OverviewView({
  project,
  files,
  findings,
  conflicts,
  analysisSummary,
  cloudSessions,
  cloudUserEmail,
  onNavigate,
  onLoadSampleProject,
  onResumeCloudSession,
  onSelectFinding,
  onDownloadBugReport,
  onSignIn,
}: OverviewViewProps) {
  if (!project) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-10 space-y-8">
        <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-2xl p-8">
          <p className="text-xs font-mono uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA] mb-2">
            Fresh Verification Session
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#09090b] dark:text-[#FAFAFA] max-w-2xl [text-wrap:balance]">
            Multi-agent software verification for security, efficiency, and functional reliability.
          </h2>
          <p className="mt-3 text-sm text-[#52525B] dark:text-[#A1A1AA] max-w-2xl leading-relaxed">
            Each session starts with a clean Short-Term Memory index scoped to your active repository.
            Upload a ZIP archive, import a public GitHub repository, or load the sample billing service
            to run the Security, Green Computing, and Functional QA agents with Central Orchestrator
            conflict resolution.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Import Project
            </button>
            <button
              type="button"
              onClick={onLoadSampleProject}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#09090b] dark:text-[#FAFAFA] bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/[0.07] dark:hover:bg-white/10 border border-black/[0.1] dark:border-white/15 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <FolderGit2 className="w-4 h-4" />
              Load Sample Service
            </button>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5">
            <div className="flex items-center gap-2 text-[#09090b] dark:text-[#FAFAFA] font-semibold text-sm mb-2">
              <Shield className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA]" />
              Security Agent
            </div>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
              Detects SQL injection, path traversal, hardcoded credentials, weak password hashing,
              and unsafe HTML sinks with line-level evidence and safe replacement patches.
            </p>
          </div>
          <div className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5">
            <div className="flex items-center gap-2 text-[#09090b] dark:text-[#FAFAFA] font-semibold text-sm mb-2">
              <Leaf className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA]" />
              Green Computing Agent
            </div>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
              Identifies N+1 database queries, O(n²) loops, blocking synchronous disk I/O, and
              resource waste without compromising security or correctness.
            </p>
          </div>
          <div className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5">
            <div className="flex items-center gap-2 text-[#09090b] dark:text-[#FAFAFA] font-semibold text-sm mb-2">
              <CheckCircle2 className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA]" />
              Functional QA Agent
            </div>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
              Flags off-by-one boundary faults, division-by-zero risks, unhandled async exceptions,
              and broken API contracts with concrete reproduction steps.
            </p>
          </div>
        </section>

        <LanguageBreakdown files={files} />

        <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-black/[0.08] dark:border-white/10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA]" />
              <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                Cross-Device Cloud Sync
              </h3>
            </div>
            {!cloudUserEmail && (
              <button
                type="button"
                onClick={onSignIn}
                className="text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] underline underline-offset-4 hover:opacity-75 whitespace-nowrap cursor-pointer"
              >
                Sign in with Google
              </button>
            )}
          </div>

          {!cloudUserEmail ? (
            <div className="px-5 py-6 text-sm text-[#52525B] dark:text-[#A1A1AA]">
              Sign in with Google to sync your testing sessions, approved patches, and Long-Term
              Memory RL policies across all your devices. Your current session always starts clean.
            </div>
          ) : cloudSessions.length === 0 ? (
            <div className="px-5 py-6 text-sm text-[#52525B] dark:text-[#A1A1AA]">
              Signed in as <span className="font-medium text-[#09090b] dark:text-[#FAFAFA]">{cloudUserEmail}</span>.
              No cloud sessions saved yet — run a verification pass and it will automatically sync
              across your devices.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-black/[0.08] dark:border-white/10 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    <th className="py-2.5 px-5 font-medium">Project</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Findings</th>
                    <th className="py-2.5 px-4 font-medium text-right">Applied</th>
                    <th className="py-2.5 px-4 font-medium">Updated</th>
                    <th className="py-2.5 px-5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                  {cloudSessions.slice(0, 5).map((s) => (
                    <tr
                      key={s.id}
                      className="hover:bg-black/[0.02] dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <td className="py-3 px-5">
                        <div className="font-medium text-[#09090b] dark:text-[#FAFAFA]">
                          {s.projectName}
                        </div>
                        <div className="text-xs text-[#52525B] dark:text-[#A1A1AA] font-mono">
                          {s.branch} · {s.fileCount} files
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-[#52525B] dark:text-zinc-300">
                        {s.status}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#09090b] dark:text-[#FAFAFA]">
                        {s.findingsCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {s.appliedPatchesCount}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
                        {new Date(s.updatedAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => onResumeCloudSession(s.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Open
                          <ArrowRight className="w-3.5 h-3.5" />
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
    );
  }

  const criticalAndHigh = findings.filter(
    (f) => f.severity === 'critical' || f.severity === 'high'
  ).length;
  const appliedCount = findings.filter((f) => f.patchStatus === 'applied').length;
  const secCount = findings.filter((f) => f.agent === 'security').length;
  const greenCount = findings.filter((f) => f.agent === 'green').length;
  const qaCount = findings.filter((f) => f.agent === 'qa').length;

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-black/[0.08] dark:border-white/10">
        <div>
          <h2 className="font-display text-xl font-bold text-[#09090b] dark:text-[#FAFAFA]">
            {project.name}
          </h2>
          <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
            <span>{project.languages.join(', ')}</span>
            {project.frameworks.length > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{project.frameworks.join(', ')}</span>
              </>
            )}
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">{project.fileCount} files</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">{project.totalLines} lines</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {findings.length > 0 && (
            <button
              type="button"
              onClick={() => onDownloadBugReport('markdown')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white dark:bg-[#111113] hover:bg-black/[0.04] dark:hover:bg-white/10 border border-black/[0.1] dark:border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Bug Report
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('runs')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Configure & Run Agents
          </button>
        </div>
      </div>

      {/* Single-elevation metric grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-black/[0.08] dark:divide-white/10">
        <div className="p-5">
          <div className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">Total Findings</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#09090b] dark:text-[#FAFAFA]">
            {findings.length}
          </div>
          <div className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA] font-mono tabular-nums">
            {secCount} sec · {greenCount} green · {qaCount} qa
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">Critical & High</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-red-700 dark:text-red-400">
            {criticalAndHigh}
          </div>
          <div className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
            Requires developer review
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">Applied Patches</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {appliedCount}
          </div>
          <div className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA] font-mono tabular-nums">
            of {findings.length} proposals
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
            Conflicts Resolved
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#09090b] dark:text-[#FAFAFA]">
            {conflicts.length}
          </div>
          <div className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
            Central Orchestrator
          </div>
        </div>
      </section>

      <LanguageBreakdown files={files} />

      {analysisSummary && (
        <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5">
          <h3 className="text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA] mb-2">
            Central Orchestrator Assessment
          </h3>
          <p className="text-sm text-[#09090b] dark:text-[#FAFAFA] leading-relaxed">
            {analysisSummary}
          </p>
        </section>
      )}

      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/10 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
            Priority Findings
          </h3>
          {findings.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('findings')}
              className="text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] underline underline-offset-4 hover:opacity-75 whitespace-nowrap cursor-pointer"
            >
              Inspect all {findings.length} findings
            </button>
          )}
        </div>

        {findings.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
              Project is loaded and indexed in Short-Term Memory. Start a verification run to
              dispatch the Security, Green Computing, and Functional QA agents.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('runs')}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Open Testing Runs
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-black/[0.08] dark:border-white/10 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  <th className="py-2.5 px-5 font-medium">ID</th>
                  <th className="py-2.5 px-4 font-medium">Issue</th>
                  <th className="py-2.5 px-4 font-medium">Agent</th>
                  <th className="py-2.5 px-4 font-medium">Severity</th>
                  <th className="py-2.5 px-4 font-medium">Location</th>
                  <th className="py-2.5 px-5 font-medium text-right">Patch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {findings.slice(0, 6).map((finding) => (
                  <tr
                    key={finding.id}
                    className="hover:bg-black/[0.02] dark:hover:bg-white/[0.04] transition-colors"
                  >
                    <td className="py-3 px-5 font-mono text-xs text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                      {finding.issueCode}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onSelectFinding(finding)}
                        className="text-left font-medium text-[#09090b] dark:text-[#FAFAFA] hover:underline underline-offset-4 transition-colors cursor-pointer"
                      >
                        {finding.title}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#52525B] dark:text-[#A1A1AA] capitalize whitespace-nowrap">
                      {finding.agent === 'green' ? 'Green Computing' : finding.agent === 'qa' ? 'Functional QA' : 'Security'}
                    </td>
                    <td className={`py-3 px-4 text-xs capitalize whitespace-nowrap ${SEVERITY_TEXT_CLASS[finding.severity]}`}>
                      {finding.severity}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                      {finding.filePath}:{finding.startLine}
                    </td>
                    <td className="py-3 px-5 text-right text-xs capitalize text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                      {finding.patchStatus.replace('_', ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
