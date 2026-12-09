import React from 'react';
import { Bug, Download, FileCode2, FileSpreadsheet, FileText } from 'lucide-react';
import { LanguageBreakdown } from './LanguageBreakdown';
import type { BugReportFormat } from '../lib/bugReport';
import type {
  ConflictResolution,
  Finding,
  ProjectFile,
  ProjectMetadata,
  Severity,
} from '../types/evotest';

interface ReportsViewProps {
  project: ProjectMetadata | null;
  files: ProjectFile[];
  findings: Finding[];
  conflicts: ConflictResolution[];
  analysisSummary: string;
  onDownloadBugReport: (format: BugReportFormat) => void;
}

const SEVERITY_TEXT: Record<Severity, string> = {
  critical: 'text-red-700 dark:text-red-400 font-semibold',
  high: 'text-orange-700 dark:text-orange-400 font-semibold',
  medium: 'text-amber-700 dark:text-amber-400 font-medium',
  low: 'text-blue-700 dark:text-blue-400 font-medium',
  info: 'text-slate-600 dark:text-slate-400',
};

export function ReportsView({
  project,
  files,
  findings,
  conflicts,
  analysisSummary,
  onDownloadBugReport,
}: ReportsViewProps) {
  if (!project || findings.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-10">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center">
          <FileText className="w-7 h-7 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No Bug Report Available Yet
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Complete a multi-agent testing run on an imported project to generate and download a
            structured bug report in Markdown, HTML, CSV, or JSON format.
          </p>
        </div>
      </div>
    );
  }

  const severities = ['critical', 'high', 'medium', 'low', 'info'] as const;
  const agents = [
    { id: 'security' as const, label: 'Security Agent' },
    { id: 'green' as const, label: 'Green Computing Agent' },
    { id: 'qa' as const, label: 'Functional QA Agent' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Bug Report · {project.name}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {findings.length} verified bugs ·{' '}
            {findings.filter((f) => f.patchStatus === 'applied').length} patches applied ·{' '}
            {conflicts.length} conflicts resolved
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onDownloadBugReport('markdown')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download Bug Report (.md)
          </button>
          <button
            type="button"
            onClick={() => onDownloadBugReport('html')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            HTML (.html)
          </button>
          <button
            type="button"
            onClick={() => onDownloadBugReport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV (.csv)
          </button>
          <button
            type="button"
            onClick={() => onDownloadBugReport('json')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            JSON (.json)
          </button>
        </div>
      </div>

      {analysisSummary && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            Executive Verification Summary
          </h3>
          <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
            {analysisSummary}
          </p>
        </section>
      )}

      {files.length > 0 && <LanguageBreakdown files={files} />}

      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Agent & Severity Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5 font-medium">Verification Agent</th>
                {severities.map((sev) => (
                  <th key={sev} className="py-2.5 px-4 font-medium text-right capitalize">
                    {sev}
                  </th>
                ))}
                <th className="py-2.5 px-5 font-medium text-right">Applied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {agents.map((agent) => {
                const agentFindings = findings.filter((f) => f.agent === agent.id);
                const applied = agentFindings.filter((f) => f.patchStatus === 'applied').length;
                return (
                  <tr key={agent.id}>
                    <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                      {agent.label}
                    </td>
                    {severities.map((sev) => {
                      const count = agentFindings.filter((f) => f.severity === sev).length;
                      return (
                        <td
                          key={sev}
                          className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300"
                        >
                          {count}
                        </td>
                      );
                    })}
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                      {applied}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Bug className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Detailed Bug Entries ({findings.length})
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Included verbatim in downloaded reports
          </span>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {findings.map((f) => (
            <article key={f.id} className="p-5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-mono text-slate-500 dark:text-slate-400">{f.issueCode}</span>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {f.title}
                  </h4>
                </div>
                <span className={`capitalize ${SEVERITY_TEXT[f.severity]}`}>
                  {f.severity}
                </span>
              </div>

              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {f.filePath}:L{f.startLine}–L{f.endLine} ·{' '}
                <span className="font-sans capitalize">
                  {f.agent === 'green' ? 'Green Computing' : f.agent === 'qa' ? 'Functional QA' : 'Security'}
                </span>{' '}
                · <span className="font-sans capitalize">{f.patchStatus.replace('_', ' ')}</span>
              </div>

              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {f.description}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Impact: </span>
                  <span className="text-slate-600 dark:text-slate-400">{f.impact}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Recommendation:{' '}
                  </span>
                  <span className="text-slate-600 dark:text-slate-400">{f.recommendation}</span>
                </div>
              </div>

              {f.reproductionSteps && (
                <div className="text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Reproduction:{' '}
                  </span>
                  {f.reproductionSteps}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Patch Decision Audit Log
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5 font-medium">ID</th>
                <th className="py-2.5 px-4 font-medium">Issue</th>
                <th className="py-2.5 px-4 font-medium">File</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-5 font-medium">Validation Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {findings.map((f) => (
                <tr key={f.id}>
                  <td className="py-2.5 px-5 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {f.issueCode}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                    {f.title}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {f.filePath}:{f.startLine}
                  </td>
                  <td className="py-2.5 px-4 capitalize text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {f.patchStatus.replace('_', ' ')}
                  </td>
                  <td className="py-2.5 px-5 text-slate-500 dark:text-slate-400">
                    {f.validationNotes || 'Awaiting developer decision'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
