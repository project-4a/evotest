import { computeLanguageBreakdown } from './staticAnalyzers';
import type {
  AgentType,
  ConflictResolution,
  Finding,
  HistoricalComparisonSummary,
  ProjectFile,
  ProjectMetadata,
} from '../types/evotest';

export type BugReportFormat = 'markdown' | 'html' | 'csv' | 'json' | 'pdf';

export interface BugReportInput {
  sessionId?: string;
  project: ProjectMetadata | null;
  files: ProjectFile[];
  findings: Finding[];
  conflicts: ConflictResolution[];
  analysisSummary: string;
  historicalComparison?: HistoricalComparisonSummary | null;
}

function agentDisplayName(agent: AgentType): string {
  if (agent === 'security') return 'Security';
  if (agent === 'green') return 'Green Computing';
  return 'Functional QA';
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(value: string): string {
  // Defend against spreadsheet formula execution when opened in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

function sanitizeFileSlug(name?: string): string {
  const slug = (name || 'evotest-session')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || 'evotest-session';
}

function historicalLabel(status?: string): string {
  if (status === 'regression') return 'Regression (previously fixed)';
  if (status === 'recurring') return 'Recurring';
  if (status === 'similar_historical') return 'Similar historical';
  if (status === 'new') return 'New';
  return 'New';
}

export function buildBugReportMarkdown(input: BugReportInput): string {
  const { sessionId, project, files, findings, conflicts, analysisSummary, historicalComparison } = input;
  const languages = computeLanguageBreakdown(files);
  const generatedAt = new Date().toISOString();

  const critical = findings.filter((f) => f.severity === 'critical').length;
  const high = findings.filter((f) => f.severity === 'high').length;
  const medium = findings.filter((f) => f.severity === 'medium').length;
  const low = findings.filter((f) => f.severity === 'low' || f.severity === 'info').length;
  const applied = findings.filter((f) => f.patchStatus === 'applied').length;

  const lines: string[] = [
    `# Bug Report — ${project?.name || 'Active Verification Session'}`,
    '',
    `- **Generated:** ${generatedAt}`,
    ...(sessionId ? [`- **Session ID:** \`${sessionId}\``] : []),
    ...(project?.targetUrl ? [`- **Target URL:** ${project.targetUrl}`] : []),
    `- **Branch:** ${project?.branch || 'local'}`,
    `- **Files Scanned:** ${project?.fileCount ?? files.length} (${project?.totalLines ?? files.reduce((s, f) => s + f.lineCount, 0)} lines)`,
    `- **Total Bugs Identified:** ${findings.length} (${critical} Critical, ${high} High, ${medium} Medium, ${low} Low/Info)`,
    `- **Patches Applied:** ${applied} of ${findings.length}`,
    '',
  ];

  if (analysisSummary) {
    lines.push('## Executive Assessment', '', analysisSummary, '');
  }

  if (historicalComparison && historicalComparison.previousSessionId) {
    lines.push(
      '## Historical Comparison',
      '',
      `- **Compared Against Prior Session:** \`${historicalComparison.previousSessionId}\` (${historicalComparison.previousSessionDate || 'previous run'})`,
      `- **New Issues:** ${historicalComparison.newCount}`,
      `- **Recurring Issues:** ${historicalComparison.recurringCount}`,
      `- **Regressions (Previously Fixed):** ${historicalComparison.regressionCount}`,
      `- **Similar Historical Issues:** ${historicalComparison.similarCount}`,
      `- **Resolved Since Last Run:** ${historicalComparison.resolvedCount}`,
      ''
    );
    if (historicalComparison.resolvedTitles.length > 0) {
      lines.push(
        '### Resolved Since Previous Run',
        ...historicalComparison.resolvedTitles.map((t) => `- ${t}`),
        ''
      );
    }
  }

  if (languages.length > 0) {
    lines.push(
      '## Project Language Composition',
      '',
      '| Language | Share | Lines | Files |',
      '| --- | ---: | ---: | ---: |',
      ...languages.map((l) => `| ${l.name} | ${l.percentage.toFixed(1)}% | ${l.lines} | ${l.files} |`),
      ''
    );
  }

  lines.push(
    '## Summary Table',
    '',
    '| Bug ID | Severity | Agent | History | Location | Title | Status |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...findings.map(
      (f) =>
        `| ${f.issueCode} | ${f.severity.toUpperCase()} | ${agentDisplayName(f.agent)} | ${historicalLabel(f.historicalStatus)} | \`${f.filePath}:${f.startLine}\` | ${f.title.replace(/\|/g, '/')} | ${f.patchStatus.replace('_', ' ')} |`
    ),
    ''
  );

  lines.push('## Detailed Bug Reports', '');

  for (const f of findings) {
    lines.push(
      `### ${f.issueCode}: ${f.title}`,
      '',
      `- **Severity:** ${f.severity.toUpperCase()}`,
      `- **Category / Agent:** ${agentDisplayName(f.agent)}`,
      `- **Historical Status:** ${historicalLabel(f.historicalStatus)}`,
      `- **Location:** \`${f.filePath}\` (Lines ${f.startLine}–${f.endLine})`,
      `- **Verification Status:** ${f.verificationStatus.replace('_', ' ')}`,
      `- **Patch Status:** ${f.patchStatus.replace('_', ' ')}`,
      '',
      '#### Description',
      f.description,
      '',
      '#### Impact',
      f.impact,
      ''
    );

    if (f.historicalNote) {
      lines.push('#### Historical Context', f.historicalNote, '');
    }

    if (f.previousFixSnippet) {
      lines.push('#### Previous Fix Reference', '```', f.previousFixSnippet, '```', '');
    }

    if (f.evidence) {
      lines.push('#### Evidence', '```', f.evidence, '```', '');
    }

    if (f.reproductionSteps || f.expectedResult || f.actualResult) {
      lines.push('#### Reproduction & Contract Details');
      if (f.reproductionSteps) lines.push(`- **Steps:** ${f.reproductionSteps}`);
      if (f.expectedResult) lines.push(`- **Expected:** ${f.expectedResult}`);
      if (f.actualResult) lines.push(`- **Actual:** ${f.actualResult}`);
      lines.push('');
    }

    if (f.resourceImpact) {
      lines.push('#### Resource & Energy Impact', f.resourceImpact, '');
    }

    lines.push('#### Recommendation', f.recommendation, '');

    if (f.originalSnippet || f.proposedCode) {
      lines.push(
        '#### Proposed Fix',
        '```diff',
        ...f.originalSnippet.split('\n').map((l) => `- ${l}`),
        ...(f.editedCode ?? f.proposedCode).split('\n').map((l) => `+ ${l}`),
        '```',
        ''
      );
    }

    if (f.validationNotes) {
      lines.push(`> **Validation Notes:** ${f.validationNotes}`, '');
    }
    if (f.orchestratorNotes) {
      lines.push(`> **Orchestrator Note:** ${f.orchestratorNotes}`, '');
    }
  }

  if (conflicts.length > 0) {
    lines.push('## Inter-Agent Conflicts Resolved', '');
    for (const c of conflicts) {
      lines.push(
        `- **${c.filePath} (${c.lineRange})**: ${c.summary} — *Resolution:* ${c.resolution}`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function buildBugReportCsv(input: BugReportInput): string {
  const headers = [
    'Bug ID',
    'Title',
    'Severity',
    'Agent',
    'Historical Status',
    'File Path',
    'Start Line',
    'End Line',
    'Verification Status',
    'Patch Status',
    'Description',
    'Impact',
    'Reproduction Steps',
    'Recommendation',
  ];

  const rows = input.findings.map((f) => [
    f.issueCode,
    f.title,
    f.severity.toUpperCase(),
    agentDisplayName(f.agent),
    historicalLabel(f.historicalStatus),
    f.filePath,
    String(f.startLine),
    String(f.endLine),
    f.verificationStatus,
    f.patchStatus,
    f.description,
    f.impact,
    f.reproductionSteps || '',
    f.recommendation,
  ]);

  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');
}

export function buildBugReportJson(input: BugReportInput): string {
  const { sessionId, project, files, findings, conflicts, analysisSummary, historicalComparison } = input;
  const languageBreakdown = computeLanguageBreakdown(files);

  const report = {
    reportType: 'EvoTest Bug Report',
    sessionId: sessionId || null,
    generatedAt: new Date().toISOString(),
    project,
    languageBreakdown,
    analysisSummary,
    historicalComparison: historicalComparison || null,
    totals: {
      bugs: findings.length,
      critical: findings.filter((f) => f.severity === 'critical').length,
      high: findings.filter((f) => f.severity === 'high').length,
      medium: findings.filter((f) => f.severity === 'medium').length,
      low: findings.filter((f) => f.severity === 'low' || f.severity === 'info').length,
      appliedPatches: findings.filter((f) => f.patchStatus === 'applied').length,
      rejectedPatches: findings.filter((f) => f.patchStatus === 'rejected').length,
      conflictsResolved: conflicts.length,
    },
    conflicts,
    bugs: findings,
  };

  return JSON.stringify(report, null, 2);
}

export function buildBugReportHtml(input: BugReportInput): string {
  const { sessionId, project, files, findings, conflicts, analysisSummary, historicalComparison } = input;
  const languages = computeLanguageBreakdown(files);
  const generatedAt = new Date().toLocaleString();
  const projectName = escapeHtml(project?.name || 'Active Verification Session');

  const sevColor = (sev: string) => {
    if (sev === 'critical') return '#B91C1C';
    if (sev === 'high') return '#C2410C';
    if (sev === 'medium') return '#B45309';
    return '#1D4ED8';
  };

  const historySection =
    historicalComparison && historicalComparison.previousSessionId
      ? `<section class="card">
          <h2>Historical Comparison</h2>
          <p class="muted mono">Compared against prior session ${escapeHtml(historicalComparison.previousSessionId)} (${escapeHtml(historicalComparison.previousSessionDate || 'previous run')})</p>
          <div class="stat-grid">
            <div><div class="stat-val">${historicalComparison.newCount}</div><div class="muted">New</div></div>
            <div><div class="stat-val">${historicalComparison.recurringCount}</div><div class="muted">Recurring</div></div>
            <div><div class="stat-val">${historicalComparison.regressionCount}</div><div class="muted">Regressions</div></div>
            <div><div class="stat-val">${historicalComparison.similarCount}</div><div class="muted">Similar</div></div>
            <div><div class="stat-val">${historicalComparison.resolvedCount}</div><div class="muted">Resolved</div></div>
          </div>
          ${
            historicalComparison.resolvedTitles.length > 0
              ? `<p><strong>Resolved since last run:</strong> ${historicalComparison.resolvedTitles.map(escapeHtml).join(', ')}</p>`
              : ''
          }
        </section>`
      : '';

  const langSection =
    languages.length > 0
      ? `<section class="card">
          <h2>Language Composition</h2>
          <div class="lang-bar">
            ${languages
              .map(
                (l) =>
                  `<div style="width:${Math.max(l.percentage, 1)}%;background:${escapeHtml(l.color)}" title="${escapeHtml(l.name)}: ${l.percentage.toFixed(1)}%"></div>`
              )
              .join('')}
          </div>
          <table>
            <thead><tr><th>Language</th><th class="num">Share</th><th class="num">Lines</th><th class="num">Files</th></tr></thead>
            <tbody>
              ${languages
                .map(
                  (l) =>
                    `<tr><td><span class="swatch" style="background:${escapeHtml(l.color)}"></span>${escapeHtml(l.name)}</td><td class="num mono">${l.percentage.toFixed(1)}%</td><td class="num mono">${l.lines}</td><td class="num mono">${l.files}</td></tr>`
                )
                .join('')}
            </tbody>
          </table>
        </section>`
      : '';

  const bugCards = findings
    .map(
      (f) => `<article class="bug">
        <div class="bug-head">
          <div>
            <span class="mono muted">${escapeHtml(f.issueCode)} · ${escapeHtml(agentDisplayName(f.agent))} · ${escapeHtml(historicalLabel(f.historicalStatus))}</span>
            <h3>${escapeHtml(f.title)}</h3>
          </div>
          <span class="sev" style="color:${sevColor(f.severity)}">${escapeHtml(f.severity.toUpperCase())}</span>
        </div>
        <p class="mono meta">${escapeHtml(f.filePath)} (L${f.startLine}–L${f.endLine}) · Patch: ${escapeHtml(f.patchStatus.replace('_', ' '))}</p>
        ${f.historicalNote ? `<p><strong>Historical Context:</strong> ${escapeHtml(f.historicalNote)}</p>` : ''}
        <p><strong>Description:</strong> ${escapeHtml(f.description)}</p>
        <p><strong>Impact:</strong> ${escapeHtml(f.impact)}</p>
        ${f.reproductionSteps ? `<p><strong>Reproduction:</strong> ${escapeHtml(f.reproductionSteps)}</p>` : ''}
        ${f.expectedResult ? `<p><strong>Expected:</strong> ${escapeHtml(f.expectedResult)}</p>` : ''}
        ${f.actualResult ? `<p><strong>Actual:</strong> ${escapeHtml(f.actualResult)}</p>` : ''}
        <p><strong>Recommendation:</strong> ${escapeHtml(f.recommendation)}</p>
        ${
          f.evidence
            ? `<pre class="code">${escapeHtml(f.evidence)}</pre>`
            : ''
        }
        ${
          f.proposedCode
            ? `<div class="diff-label">Proposed Patch</div><pre class="code">${escapeHtml(f.editedCode ?? f.proposedCode)}</pre>`
            : ''
        }
      </article>`
    )
    .join('\n');

  const conflictSection =
    conflicts.length > 0
      ? `<section class="card">
          <h2>Inter-Agent Conflicts Resolved</h2>
          <ul>${conflicts
            .map(
              (c) =>
                `<li><strong>${escapeHtml(c.filePath)} (${escapeHtml(c.lineRange)}):</strong> ${escapeHtml(c.summary)} — <em>${escapeHtml(c.resolution)}</em></li>`
            )
            .join('')}</ul>
        </section>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Bug Report — ${projectName}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0F172A; background: #F8FAFC; margin: 0; padding: 32px 20px; line-height: 1.55; }
    .wrap { max-width: 960px; margin: 0 auto; }
    header { border-bottom: 1px solid #E2E8F0; padding-bottom: 16px; margin-bottom: 24px; }
    h1 { font-size: 22px; margin: 0 0 6px; }
    h2 { font-size: 15px; margin: 0 0 12px; color: #0F172A; }
    h3 { font-size: 15px; margin: 4px 0 0; }
    .muted { color: #64748B; font-size: 12px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .card, .bug { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 8px; padding: 20px; margin-bottom: 16px; }
    .stat-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin: 12px 0; }
    .stat-val { font-size: 18px; font-weight: 700; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .lang-bar { display: flex; height: 10px; border-radius: 999px; overflow: hidden; gap: 2px; margin-bottom: 14px; background: #E2E8F0; }
    .swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 8px; vertical-align: middle; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #F1F5F9; }
    th { color: #64748B; font-weight: 600; font-size: 12px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .bug-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .sev { font-size: 12px; font-weight: 700; white-space: nowrap; }
    .meta { font-size: 12px; color: #475569; margin: 8px 0 12px; }
    p { margin: 8px 0; font-size: 13px; }
    .code { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 6px; padding: 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; overflow-x: auto; white-space: pre-wrap; }
    .diff-label { font-size: 12px; font-weight: 600; color: #334155; margin-top: 10px; }
    @media print { body { background: #FFFFFF; padding: 0; } .card, .bug { break-inside: avoid; } }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>EvoTest Bug Report — ${projectName}</h1>
      <div class="muted mono">Generated ${escapeHtml(generatedAt)}${sessionId ? ` · Session ${escapeHtml(sessionId)}` : ''} · ${findings.length} bugs · ${project?.fileCount ?? files.length} files · Branch: ${escapeHtml(project?.branch || 'local')}</div>
    </header>
    ${analysisSummary ? `<section class="card"><h2>Executive Assessment</h2><p>${escapeHtml(analysisSummary)}</p></section>` : ''}
    ${historySection}
    ${langSection}
    <section>
      <h2>Detailed Bugs (${findings.length})</h2>
      ${bugCards || '<div class="card">No bugs recorded in this verification session.</div>'}
    </section>
    ${conflictSection}
  </div>
</body>
</html>`;
}

function printReportViaHiddenIframe(html: string): void {
  if (typeof document === 'undefined') return;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    iframe.remove();
  };

  iframe.onload = () => {
    try {
      const win = iframe.contentWindow;
      if (win) {
        win.addEventListener('afterprint', cleanup, { once: true });
        win.focus();
        win.print();
      }
    } finally {
      window.setTimeout(cleanup, 60_000);
    }
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}

export function downloadBugReport(format: BugReportFormat, input: BugReportInput): string {
  const slug = sanitizeFileSlug(input.project?.name);

  if (format === 'pdf') {
    const html = buildBugReportHtml(input);
    printReportViaHiddenIframe(html);
    return `${slug}-bug-report.pdf`;
  }

  let content: string;
  let filename: string;
  let mimeType: string;

  switch (format) {
    case 'markdown':
      content = buildBugReportMarkdown(input);
      filename = `${slug}-bug-report.md`;
      mimeType = 'text/markdown;charset=utf-8';
      break;
    case 'html':
      content = buildBugReportHtml(input);
      filename = `${slug}-bug-report.html`;
      mimeType = 'text/html;charset=utf-8';
      break;
    case 'csv':
      content = buildBugReportCsv(input);
      filename = `${slug}-bug-report.csv`;
      mimeType = 'text/csv;charset=utf-8';
      break;
    case 'json':
      content = buildBugReportJson(input);
      filename = `${slug}-bug-report.json`;
      mimeType = 'application/json;charset=utf-8';
      break;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return filename;
}
