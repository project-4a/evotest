import React from 'react';
import { Bug, Download, FileCode2, FileSpreadsheet, FileText, Globe, History, Printer } from 'lucide-react';
import { LanguageBreakdown } from './LanguageBreakdown';
import type { BugReportFormat } from '../lib/bugReport';
import type {
  ConflictResolution,
  Finding,
  HistoricalComparisonSummary,
  ProjectFile,
  ProjectMetadata,
  Severity,
  UrlScanTelemetry,
} from '../types/evotest';

interface ReportsViewProps {
  project: ProjectMetadata | null;
  files: ProjectFile[];
  findings: Finding[];
  conflicts: ConflictResolution[];
  analysisSummary: string;
  historicalComparison?: HistoricalComparisonSummary | null;
  urlTelemetry?: UrlScanTelemetry | null;
  onDownloadBugReport: (format: BugReportFormat) => void;
}

const SEVERITY_TEXT: Record<Severity, string> = {
  critical: 'text-red-700 dark:text-red-400 font-semibold',
  high: 'text-orange-700 dark:text-orange-400 font-semibold',
  medium: 'text-amber-700 dark:text-amber-400 font-medium',
  low: 'text-[#09090b] dark:text-[#FAFAFA] font-medium',
  info: 'text-[#52525B] dark:text-[#A1A1AA]',
};

export function ReportsView({
  project,
  files,
  findings,
  conflicts,
  analysisSummary,
  historicalComparison,
  urlTelemetry,
  onDownloadBugReport,
}: ReportsViewProps) {
  if (!project || findings.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-10">
        <div className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-8 text-center">
          <FileText className="w-7 h-7 text-[#52525B] dark:text-[#A1A1AA] mx-auto mb-3" />
          <h2 className="font-display text-base font-semibold text-[#09090b] dark:text-[#FAFAFA]">
            No Bug Report Available Yet
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A1AA] max-w-md mx-auto">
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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-black/[0.08] dark:border-white/10">
        <div>
          <h2 className="font-display text-xl font-bold text-[#09090b] dark:text-[#FAFAFA]">
            Bug Report · {project.name}
          </h2>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-1 font-mono tabular-nums">
            {findings.length} verified bugs ·{' '}
            {findings.filter((f) => f.patchStatus === 'applied').length} patches applied ·{' '}
            {conflicts.length} conflicts resolved
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onDownloadBugReport('markdown')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download Bug Report (.md)
          </button>
          <button
            type="button"
            onClick={() => onDownloadBugReport('html')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white dark:bg-[#111113] border border-black/10 dark:border-white/15 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            HTML (.html)
          </button>
          <button
            type="button"
            onClick={() => onDownloadBugReport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white dark:bg-[#111113] border border-black/10 dark:border-white/15 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV (.csv)
          </button>
          <button
            type="button"
            onClick={() => onDownloadBugReport('json')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white dark:bg-[#111113] border border-black/10 dark:border-white/15 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            JSON (.json)
          </button>
          <button
            type="button"
            onClick={() => onDownloadBugReport('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white dark:bg-[#111113] border border-black/10 dark:border-white/15 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF (Print)
          </button>
        </div>
      </div>

      {analysisSummary && (
        <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5">
          <h3 className="text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA] mb-2">
            Executive Verification Summary
          </h3>
          <p className="text-sm text-[#09090b] dark:text-[#FAFAFA] leading-relaxed">
            {analysisSummary}
          </p>
        </section>
      )}

      {historicalComparison && historicalComparison.previousSessionId && (
        <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA] flex items-center gap-2">
              <History className="w-4 h-4 text-[#52525B] dark:text-[#A1A1AA]" />
              Historical Comparison (vs. Previous Run)
            </h3>
            <span className="font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
              Prior session: {historicalComparison.previousSessionId}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'New', value: historicalComparison.newCount, tone: '' },
              { label: 'Recurring', value: historicalComparison.recurringCount, tone: 'text-amber-700 dark:text-amber-300' },
              { label: 'Regressions', value: historicalComparison.regressionCount, tone: 'text-red-700 dark:text-red-400' },
              { label: 'Similar', value: historicalComparison.similarCount, tone: '' },
              { label: 'Resolved', value: historicalComparison.resolvedCount, tone: 'text-emerald-700 dark:text-emerald-400' },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10"
              >
                <div className={`font-mono text-lg font-bold tabular-nums ${item.tone || 'text-[#09090b] dark:text-[#FAFAFA]'}`}>
                  {item.value}
                </div>
                <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">{item.label}</div>
              </div>
            ))}
          </div>
          {historicalComparison.resolvedTitles.length > 0 && (
            <div className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              <span className="font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                Resolved since previous run:{' '}
              </span>
              {historicalComparison.resolvedTitles.join(' · ')}
            </div>
          )}
        </section>
      )}

      {urlTelemetry && (
        <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA] flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#52525B] dark:text-[#A1A1AA]" />
              Live Website URL Telemetry
            </h3>
            <span className="font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
              {urlTelemetry.finalUrl}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
              <div className="font-mono font-semibold text-[#09090b] dark:text-[#FAFAFA]">HTTP {urlTelemetry.status}</div>
              <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Status</div>
            </div>
            <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
              <div className="font-mono font-semibold text-[#09090b] dark:text-[#FAFAFA]">{urlTelemetry.durationMs} ms</div>
              <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Response Time</div>
            </div>
            <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
              <div className="font-mono font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                {(urlTelemetry.bytesRead / 1024).toFixed(1)} KB
              </div>
              <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">HTML Payload</div>
            </div>
            <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
              <div className="font-mono font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                {urlTelemetry.httpsEnforced ? 'HTTPS' : 'HTTP'}
              </div>
              <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Transport</div>
            </div>
            <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
              <div className="font-mono font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                {urlTelemetry.compression || 'none'}
              </div>
              <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Compression</div>
            </div>
          </div>
        </section>
      )}

      {files.length > 0 && <LanguageBreakdown files={files} />}

      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/10">
          <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
            Agent & Severity Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/10 text-[#52525B] dark:text-[#A1A1AA] bg-black/[0.02] dark:bg-white/[0.02]">
                <th className="py-2.5 px-5 font-medium">Verification Agent</th>
                {severities.map((sev) => (
                  <th key={sev} className="py-2.5 px-4 font-medium text-right capitalize">
                    {sev}
                  </th>
                ))}
                <th className="py-2.5 px-5 font-medium text-right">Applied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {agents.map((agent) => {
                const agentFindings = findings.filter((f) => f.agent === agent.id);
                const applied = agentFindings.filter((f) => f.patchStatus === 'applied').length;
                return (
                  <tr key={agent.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                    <td className="py-3 px-5 font-medium text-[#09090b] dark:text-[#FAFAFA]">
                      {agent.label}
                    </td>
                    {severities.map((sev) => {
                      const count = agentFindings.filter((f) => f.severity === sev).length;
                      return (
                        <td
                          key={sev}
                          className="py-3 px-4 text-right font-mono tabular-nums text-[#09090b] dark:text-[#FAFAFA]"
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

      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Bug className="w-4 h-4 text-[#52525B] dark:text-[#A1A1AA]" />
            <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
              Detailed Bug Entries ({findings.length})
            </h3>
          </div>
          <span className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
            Included verbatim in downloaded reports
          </span>
        </div>

        <div className="divide-y divide-black/[0.08] dark:divide-white/10">
          {findings.map((f) => (
            <article key={f.id} className="p-5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-mono text-[#52525B] dark:text-[#A1A1AA]">{f.issueCode}</span>
                  <h4 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                    {f.title}
                  </h4>
                </div>
                <span className={`capitalize ${SEVERITY_TEXT[f.severity]}`}>
                  {f.severity}
                </span>
              </div>

              <div className="font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                {f.filePath}:L{f.startLine}–L{f.endLine} ·{' '}
                <span className="font-sans capitalize">
                  {f.agent === 'green' ? 'Green Computing' : f.agent === 'qa' ? 'Functional QA' : 'Security'}
                </span>{' '}
                · <span className="font-sans capitalize">{f.patchStatus.replace('_', ' ')}</span>
                {f.historicalStatus && (
                  <>
                    {' '}
                    ·{' '}
                    <span className="font-sans capitalize">
                      History: {f.historicalStatus.replace('_', ' ')}
                    </span>
                  </>
                )}
              </div>

              {f.historicalNote && (
                <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10 rounded-lg px-3 py-2">
                  <span className="font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                    Historical Note:{' '}
                  </span>
                  {f.historicalNote}
                </div>
              )}

              <p className="text-[#09090b] dark:text-[#FAFAFA] leading-relaxed">
                {f.description}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div>
                  <span className="font-semibold text-[#09090b] dark:text-[#FAFAFA]">Impact: </span>
                  <span className="text-[#52525B] dark:text-[#A1A1AA]">{f.impact}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                    Recommendation:{' '}
                  </span>
                  <span className="text-[#52525B] dark:text-[#A1A1AA]">{f.recommendation}</span>
                </div>
              </div>

              {f.reproductionSteps && (
                <div className="text-[#52525B] dark:text-[#A1A1AA]">
                  <span className="font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                    Reproduction:{' '}
                  </span>
                  {f.reproductionSteps}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/10">
          <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
            Patch Decision Audit Log
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/10 text-[#52525B] dark:text-[#A1A1AA] bg-black/[0.02] dark:bg-white/[0.02]">
                <th className="py-2.5 px-5 font-medium">ID</th>
                <th className="py-2.5 px-4 font-medium">Issue</th>
                <th className="py-2.5 px-4 font-medium">File</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-5 font-medium">Validation Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {findings.map((f) => (
                <tr key={f.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                  <td className="py-2.5 px-5 font-mono text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                    {f.issueCode}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-[#09090b] dark:text-[#FAFAFA]">
                    {f.title}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                    {f.filePath}:{f.startLine}
                  </td>
                  <td className="py-2.5 px-4 capitalize text-[#09090b] dark:text-[#FAFAFA] whitespace-nowrap">
                    {f.patchStatus.replace('_', ' ')}
                  </td>
                  <td className="py-2.5 px-5 text-[#52525B] dark:text-[#A1A1AA]">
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
