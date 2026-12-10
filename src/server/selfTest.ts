import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeProjectStructure,
  detectLanguageFromPath,
  orchestrateFindings,
  runStaticAgentScan,
} from '../lib/staticAnalyzers.ts';
import { getHistoricalMemoryDb } from './historyDb.ts';
import { isPrivateOrReservedIp, redactSecrets, resolveConfinedPath } from './security.ts';
import { getZeroCostConfig, normalizeFreeModel } from './zeroCost.ts';
import type {
  ProjectFile,
  SelfTestCheckItem,
  SelfTestReport,
} from '../types/evotest.ts';

const ALLOWED_SELF_EXTS = new Set(['ts', 'tsx', 'js', 'mjs', 'html', 'css', 'json']);
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.aistudio', 'data', '.playwright-cli', 'public']);

function collectRepoSourceFiles(rootDir: string, maxFiles = 80): ProjectFile[] {
  const results: ProjectFile[] = [];

  const walk = (relDir: string) => {
    if (results.length >= maxFiles) return;
    const absDir = resolveConfinedPath(rootDir, relDir);
    if (!absDir || !fs.existsSync(absDir)) return;

    const entries = fs.readdirSync(absDir, { withFileTypes: true });
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      if (entry.name.startsWith('.') && entry.name !== '.env.example') continue;

      const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(relPath);
        continue;
      }

      const ext = entry.name.split('.').pop()?.toLowerCase() ?? '';
      if (!ALLOWED_SELF_EXTS.has(ext)) continue;
      if (entry.name.endsWith('.test.ts') || entry.name === 'package-lock.json' || entry.name === 'sampleProject.ts') {
        continue;
      }

      const absFile = resolveConfinedPath(rootDir, relPath);
      if (!absFile) continue;
      const stat = fs.statSync(absFile);
      if (stat.size > 160_000) continue;

      const content = fs.readFileSync(absFile, 'utf8').replace(/\r\n/g, '\n');
      results.push({
        id: `self_${results.length + 1}_${relPath.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`,
        path: relPath,
        language: detectLanguageFromPath(relPath),
        content,
        originalContent: content,
        lineCount: content.split('\n').length,
      });
    }
  };

  walk('');
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Runs EvoTest's repeatable self-testing workflow across its own codebase:
 * - Self-security checks (static security scan, zero-cost guards, SSRF guard, secret redaction, no hardcoded keys)
 * - Self-performance checks (static green scan, file size & complexity checks, Node memory footprint)
 * - Self-QA checks (static QA scan, core routes/components present, error boundary & responsive viewport)
 *
 * Results are stored in SQLite separately from user-submitted projects (`is_self_test = 1`).
 */
export function runEvoTestSelfTest(options?: {
  rootDir?: string;
  persistToHistory?: boolean;
}): SelfTestReport {
  const started = Date.now();
  const rootDir = options?.rootDir || process.cwd();
  const files = collectRepoSourceFiles(rootDir, 90);
  const totalLinesScanned = files.reduce((s, f) => s + f.lineCount, 0);

  // Exclude staticAnalyzers.ts itself from pattern-matching rules that intentionally list vulnerability regex patterns
  const scannableFiles = files.filter((f) => f.path !== 'src/lib/staticAnalyzers.ts');

  const secFindings = runStaticAgentScan(scannableFiles, 'security', 'self-security-audit');
  const greenFindings = runStaticAgentScan(scannableFiles, 'green', 'self-performance-audit');
  const qaFindings = runStaticAgentScan(scannableFiles, 'qa', 'self-qa-audit');
  const orchestrated = orchestrateFindings(scannableFiles, [
    ...secFindings,
    ...greenFindings,
    ...qaFindings,
  ]);

  const checks: SelfTestCheckItem[] = [];

  // 1. Self-Security Checks
  const zeroCost = getZeroCostConfig();
  const zeroCostSafe =
    !zeroCost.allowPaidServices &&
    !zeroCost.allowPaidAi &&
    !zeroCost.allowPaidHosting &&
    !zeroCost.allowAutomaticUpgrades;
  checks.push({
    id: 'sec-zero-cost',
    module: 'security',
    name: 'Zero-Cost Spending Guardrails',
    status: zeroCostSafe ? 'pass' : 'warn',
    detail: zeroCostSafe
      ? 'ALLOW_PAID_SERVICES, ALLOW_PAID_AI, ALLOW_PAID_HOSTING, and ALLOW_AUTOMATIC_UPGRADES all default to false.'
      : 'One or more paid-service flags are enabled in the runtime environment.',
  });

  const paidModelCheck = normalizeFreeModel('gemini-4-carbon');
  checks.push({
    id: 'sec-paid-model-block',
    module: 'security',
    name: 'Paid AI Model Block Verification',
    status: !paidModelCheck.allowed ? 'pass' : 'warn',
    detail: !paidModelCheck.allowed
      ? 'Paid-only model requests are blocked under default zero-cost policy.'
      : 'Paid models are permitted by current environment flags.',
  });

  const ssrfBlocksPrivate =
    isPrivateOrReservedIp('127.0.0.1') &&
    isPrivateOrReservedIp('169.254.169.254') &&
    isPrivateOrReservedIp('10.0.0.5') &&
    isPrivateOrReservedIp('::1') &&
    !isPrivateOrReservedIp('93.184.216.34');
  checks.push({
    id: 'sec-ssrf-guard',
    module: 'security',
    name: 'SSRF Private/Metadata IP Blocking',
    status: ssrfBlocksPrivate ? 'pass' : 'fail',
    detail: ssrfBlocksPrivate
      ? 'Loopback, RFC1918 private networks, IPv6 local, and cloud metadata IPs are blocked while public IPs are allowed.'
      : 'SSRF IP range validator failed self-verification.',
  });

  const redactedSample = redactSecrets('api_key="sk_live_1234567890abcdef" Bearer secretTokenValue123');
  const redactionWorks = !redactedSample.includes('1234567890abcdef') && !redactedSample.includes('secretTokenValue123');
  checks.push({
    id: 'sec-redaction',
    module: 'security',
    name: 'Report Secret Redaction',
    status: redactionWorks ? 'pass' : 'fail',
    detail: redactionWorks
      ? 'Secret redaction strips API keys and Bearer tokens before storing or exporting findings.'
      : 'Secret redaction failed on test payload.',
  });

  const serverFile = files.find((f) => f.path === 'server.ts');
  const hasServerSecurityControls = Boolean(
    serverFile &&
      serverFile.content.includes('securityHeadersMiddleware') &&
      serverFile.content.includes('createRateLimiter') &&
      !serverFile.content.includes('AIza')
  );
  checks.push({
    id: 'sec-server-hardening',
    module: 'security',
    name: 'Server Security Headers & Rate Limiting',
    status: hasServerSecurityControls ? 'pass' : 'warn',
    detail: hasServerSecurityControls
      ? 'Express server registers security headers, rate limiting, and stores API keys strictly via process.env.'
      : 'Verify server.ts registers security headers and rate limiting middleware.',
  });

  const clientHasGeminiImport = files
    .filter((f) => f.path.startsWith('src/') && !f.path.startsWith('src/server/'))
    .some((f) => f.content.includes('@google/genai'));
  checks.push({
    id: 'sec-client-boundary',
    module: 'security',
    name: 'Client-Side API Key & SDK Boundary',
    status: !clientHasGeminiImport ? 'pass' : 'fail',
    detail: !clientHasGeminiImport
      ? 'Zero client-side imports of @google/genai; external AI calls stay exclusively on the backend.'
      : 'Detected client-side @google/genai import.',
  });

  // 2. Self-Performance Checks
  const heapUsedMb = Number((process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(1));
  checks.push({
    id: 'perf-heap',
    module: 'performance',
    name: 'Server Heap Memory Footprint',
    status: heapUsedMb < 350 ? 'pass' : 'warn',
    detail: `Active Node.js heap usage is ${heapUsedMb} MB.`,
  });

  const largestFile = files.reduce(
    (max, f) => (f.content.length > max.size ? { path: f.path, size: f.content.length } : max),
    { path: '', size: 0 }
  );
  const largestSourceFileKb = Number((largestFile.size / 1024).toFixed(1));
  checks.push({
    id: 'perf-file-size',
    module: 'performance',
    name: 'Source Module Size Discipline',
    status: largestSourceFileKb < 80 ? 'pass' : 'warn',
    detail: `Largest scanned source file is ${largestFile.path} (${largestSourceFileKb} KB).`,
  });

  const criticalPerf = orchestrated.findings.filter((f) => f.agent === 'green' && (f.severity === 'critical' || f.severity === 'high'));
  checks.push({
    id: 'perf-static-green',
    module: 'performance',
    name: 'Static Green Efficiency Scan on EvoTest',
    status: criticalPerf.length === 0 ? 'pass' : 'warn',
    detail:
      criticalPerf.length === 0
        ? 'No high or critical green-computing bottlenecks flagged across EvoTest source files.'
        : `${criticalPerf.length} high/critical efficiency candidate(s) flagged for review.`,
  });

  // 3. Self-QA Checks
  const requiredFiles = [
    'src/App.tsx',
    'src/components/ErrorBoundary.tsx',
    'src/components/ProjectsView.tsx',
    'src/components/TestingRunsView.tsx',
    'src/components/FindingsWorkspace.tsx',
    'src/components/PatchReviewModal.tsx',
    'src/components/MemoryHistoryView.tsx',
    'src/components/ReportsView.tsx',
    'src/components/SettingsView.tsx',
    'src/server/historyDb.ts',
    'src/server/urlAuditor.ts',
  ];
  const missingFiles = requiredFiles.filter((p) => !files.some((f) => f.path === p));
  checks.push({
    id: 'qa-core-modules',
    module: 'qa',
    name: 'Core Workspace Modules & Error Boundary',
    status: missingFiles.length === 0 ? 'pass' : 'fail',
    detail:
      missingFiles.length === 0
        ? `All ${requiredFiles.length} core frontend and backend verification modules are present.`
        : `Missing expected modules: ${missingFiles.join(', ')}`,
  });

  const indexHtml = files.find((f) => f.path === 'index.html');
  const hasResponsiveViewport = Boolean(indexHtml && /name="viewport"/i.test(indexHtml.content));
  checks.push({
    id: 'qa-viewport',
    module: 'qa',
    name: 'Responsive Mobile Viewport Configuration',
    status: hasResponsiveViewport ? 'pass' : 'fail',
    detail: hasResponsiveViewport
      ? 'index.html defines a responsive mobile viewport meta tag.'
      : 'index.html is missing a viewport meta tag.',
  });

  const report: SelfTestReport = {
    id: `selftest_${Date.now()}`,
    ranAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    filesScanned: files.length,
    totalLinesScanned,
    disclaimer:
      'Passing self-tests confirms the checked automated controls and static heuristics only; it does not guarantee EvoTest is free of all security, performance, or runtime defects.',
    summary: {
      passed: checks.filter((c) => c.status === 'pass').length,
      warnings: checks.filter((c) => c.status === 'warn').length,
      failed: checks.filter((c) => c.status === 'fail').length,
      securityFindings: orchestrated.findings.filter((f) => f.agent === 'security').length,
      performanceFindings: orchestrated.findings.filter((f) => f.agent === 'green').length,
      qaFindings: orchestrated.findings.filter((f) => f.agent === 'qa').length,
    },
    metrics: {
      heapUsedMb,
      largestSourceFileKb,
      avgFileLines: files.length > 0 ? Math.round(totalLinesScanned / files.length) : 0,
    },
    checks,
    findings: orchestrated.findings.slice(0, 30),
  };

  if (options?.persistToHistory !== false) {
    try {
      const db = getHistoricalMemoryDb();
      const meta = analyzeProjectStructure(files, 'EvoTest Platform (Self-Test)', 'self-test', 'self');
      meta.stableKey = 'evotest:self-test';
      db.saveSession({
        sessionId: report.id,
        project: meta,
        findings: report.findings,
        modules: ['security', 'green', 'qa', 'platform-checks'],
        modelUsed: 'deterministic-self-test',
        localAiUsed: false,
        analysisSummary: `EvoTest self-test completed across ${report.filesScanned} files: ${report.summary.passed} passed, ${report.summary.warnings} warnings, ${report.summary.failed} failed.`,
        isSelfTest: true,
      });
    } catch {
      // Non-fatal if running in read-only filesystem
    }
  }

  return report;
}
