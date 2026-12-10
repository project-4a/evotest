import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStmIndex,
  computeLtmPolicyTable,
  createRlExperience,
  retrieveStmChunks,
  selectOptimalStrategy,
} from './memoryEngine';
import {
  analyzeProjectStructure,
  applyPatchToFile,
  checkDelimiterBalance,
  computeLanguageBreakdown,
  orchestrateFindings,
  runStaticAgentScan,
  sanitizeVirtualPath,
  validateAppliedPatch,
} from './staticAnalyzers';
import {
  buildBugReportCsv,
  buildBugReportHtml,
  buildBugReportJson,
  buildBugReportMarkdown,
} from './bugReport';
import { createSampleProjectFiles, SAMPLE_PROJECT_NAME } from './sampleProject';
import {
  createTeamInviteLink,
  getMemoryBackendLabel,
  parseFirebaseConfigInput,
  parseTeamInviteHash,
  smartDetectMemoryInput,
  validateCompanyApiUrl,
} from './memoryBackend';

test('sanitizeVirtualPath blocks traversal and ignored build folders', () => {
  assert.equal(sanitizeVirtualPath('../etc/passwd'), null);
  assert.equal(sanitizeVirtualPath('src/../../secret.env'), null);
  assert.equal(sanitizeVirtualPath('node_modules/pkg/index.js'), null);
  assert.equal(sanitizeVirtualPath('/src/routes/invoices.ts'), 'src/routes/invoices.ts');
});

test('STM RAG indexes files and retrieves SQL injection chunk with highest cosine relevance', () => {
  const files = createSampleProjectFiles();
  const chunks = buildStmIndex(files, 30, 5);
  assert.ok(chunks.length >= files.length, 'Should create at least one STM chunk per file');

  const matches = retrieveStmChunks(chunks, 'SQL query customer_email SELECT invoices', 3);
  assert.ok(matches.length > 0, 'Should retrieve relevant chunks');
  assert.equal(matches[0].chunk.filePath, 'src/routes/invoices.ts');
  assert.ok(matches[0].score > 0.1);
});

test('LTM RL Q-learning updates Q-values positively on approved_pass and negatively on rejected', () => {
  const exp1 = createRlExperience({
    sessionId: 'sess_1',
    agent: 'security',
    issueCategory: 'sql-injection',
    language: 'typescript',
    strategyUsed: 'taint-flow-and-sink-audit',
    outcome: 'approved_pass',
    summary: 'Parameterized query approved and verified',
    existingExperiences: [],
  });
  assert.equal(exp1.reward, 1.0);
  assert.ok(exp1.qValueAfter > exp1.qValueBefore);

  const exp2 = createRlExperience({
    sessionId: 'sess_1',
    agent: 'security',
    issueCategory: 'secret-scan',
    language: 'typescript',
    strategyUsed: 'auth-boundary-and-secret-scan',
    outcome: 'rejected',
    summary: 'False positive rejected',
    existingExperiences: [exp1],
  });
  assert.equal(exp2.reward, -0.5);
  assert.ok(exp2.qValueAfter < 0);

  const policy = computeLtmPolicyTable([exp1, exp2]);
  assert.equal(policy.length, 2);

  const best = selectOptimalStrategy([exp1, exp2], 'security', 'typescript');
  assert.equal(best.strategy, 'taint-flow-and-sink-audit');
});

test('Static analyzers and Central Orchestrator detect and prioritize Security, Green, and QA defects', () => {
  const files = createSampleProjectFiles();
  const meta = analyzeProjectStructure(files, SAMPLE_PROJECT_NAME, 'sample', 'main');
  assert.equal(meta.fileCount, files.length);
  assert.ok(meta.languages.includes('TypeScript'));
  assert.ok(meta.frameworks.includes('Express'));

  const sec = runStaticAgentScan(files, 'security', 'taint-flow-and-sink-audit');
  const green = runStaticAgentScan(files, 'green', 'algorithmic-complexity-and-n-plus-1');
  const qa = runStaticAgentScan(files, 'qa', 'boundary-and-null-safety-checks');

  assert.ok(sec.length >= 4, 'Should detect SQLi, hardcoded secret, MD5, path traversal, XSS');
  assert.ok(green.length >= 3, 'Should detect sync I/O, N+1 query, O(n*m) lookup');
  assert.ok(qa.length >= 3, 'Should detect off-by-one, div-by-zero, unhandled jwt.verify');

  const consolidated = orchestrateFindings(files, [...sec, ...green, ...qa]);
  assert.equal(consolidated.droppedCount, 0);
  assert.equal(consolidated.findings[0].severity, 'critical');
});

test('Patch application and automated re-testing confirm issue resolution without regressions', () => {
  const files = createSampleProjectFiles();
  const invoicesFile = files.find((f) => f.path === 'src/routes/invoices.ts')!;
  const secFindings = runStaticAgentScan([invoicesFile], 'security', 'taint-flow-and-sink-audit');
  const sqli = secFindings.find((f) => f.title.toLowerCase().includes('sql injection'))!;
  assert.ok(sqli, 'Should locate SQL injection finding');

  const patched = applyPatchToFile(invoicesFile, sqli, sqli.proposedCode);
  assert.notEqual(patched.content, invoicesFile.content);
  assert.equal(checkDelimiterBalance(patched.content), true);

  const validation = validateAppliedPatch(invoicesFile, patched, sqli);
  assert.equal(validation.passed, true, validation.details.join(' | '));
  assert.equal(validation.resolvedOriginalIssue, true);
  assert.equal(validation.regressionsFound, 0);
});

test('Central Orchestrator deduplicates near-line static and AI findings for the same vulnerability', () => {
  const files = createSampleProjectFiles();
  const receiptFile = files.find((f) => f.path === 'src/components/ReceiptPreview.tsx')!;
  const staticXss = runStaticAgentScan([receiptFile], 'security', 'taint-flow-and-sink-audit');
  assert.equal(staticXss.length, 1);

  const aiDuplicateXss = {
    ...staticXss[0],
    id: 'f_ai_xss_dup',
    title: 'Cross-Site Scripting (XSS) via dangerouslySetInnerHTML',
    startLine: 9,
    endLine: 15,
    source: 'ai' as const,
  };

  const result = orchestrateFindings([receiptFile], [...staticXss, aiDuplicateXss]);
  assert.equal(result.findings.length, 1, 'Should merge static and AI XSS findings on overlapping component lines');
  assert.equal(result.findings[0].source, 'static+ai');
});

test('computeLanguageBreakdown accurately measures language percentages, lines, and files', () => {
  assert.deepEqual(computeLanguageBreakdown([]), []);

  const files = createSampleProjectFiles();
  const breakdown = computeLanguageBreakdown(files);
  assert.ok(breakdown.length >= 3, 'Sample service should include TypeScript, SQL, CSS, and JSON');
  assert.equal(breakdown[0].name, 'TypeScript');

  const totalPct = breakdown.reduce((sum, item) => sum + item.percentage, 0);
  assert.ok(totalPct >= 99.5 && totalPct <= 100.5, `Expected ~100% total share, got ${totalPct}`);

  const totalFiles = breakdown.reduce((sum, item) => sum + item.files, 0);
  assert.equal(totalFiles, files.length);
});

test('Bug report generators output structured Markdown, safely escaped HTML, CSV, and JSON', () => {
  const files = createSampleProjectFiles();
  const meta = analyzeProjectStructure(files, SAMPLE_PROJECT_NAME, 'sample', 'main');
  const sec = runStaticAgentScan(files, 'security', 'taint-flow-and-sink-audit');
  const consolidated = orchestrateFindings(files, sec);

  const injectedFinding = {
    ...consolidated.findings[0],
    title: '=SUM(1,2) <script>alert(1)</script>',
  };

  const input = {
    project: meta,
    files,
    findings: [injectedFinding, ...consolidated.findings.slice(1)],
    conflicts: consolidated.conflicts,
    analysisSummary: 'Summary of critical findings.',
  };

  const md = buildBugReportMarkdown(input);
  assert.ok(md.includes('# Bug Report — acme-billing-service'));
  assert.ok(md.includes('## Project Language Composition'));
  assert.ok(md.includes('## Detailed Bug Reports'));

  const html = buildBugReportHtml(input);
  assert.ok(!html.includes('<script>alert(1)</script>'), 'HTML export must escape script tags');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  const csv = buildBugReportCsv(input);
  assert.ok(csv.includes('"\'=SUM(1,2)'), 'CSV export must neutralize formula prefixes');

  const parsed = JSON.parse(buildBugReportJson(input));
  assert.equal(parsed.reportType, 'EvoTest Bug Report');
  assert.equal(parsed.bugs.length, input.findings.length);
  assert.ok(Array.isArray(parsed.languageBreakdown) && parsed.languageBreakdown.length >= 3);
});

test('parseFirebaseConfigInput parses both strict JSON and Firebase Console JS snippets safely', () => {
  const jsonInput = JSON.stringify({
    apiKey: 'AIzaSyExampleKey123',
    authDomain: 'acme-evotest.firebaseapp.com',
    projectId: 'acme-evotest',
    appId: '1:999:web:abcdef',
    firestoreDatabaseId: 'evotest-prod',
  });
  const fromJson = parseFirebaseConfigInput(jsonInput);
  assert.equal(fromJson.ok, true);
  if (fromJson.ok) {
    assert.equal(fromJson.config.projectId, 'acme-evotest');
    assert.equal(fromJson.config.firestoreDatabaseId, 'evotest-prod');
  }

  const jsSnippet = `
    const firebaseConfig = {
      apiKey: "AIzaSySnippetKey456",
      authDomain: "corp-sec.firebaseapp.com",
      projectId: "corp-sec",
      appId: "1:555:web:7890"
    };
  `;
  const fromSnippet = parseFirebaseConfigInput(jsSnippet);
  assert.equal(fromSnippet.ok, true);
  if (fromSnippet.ok) {
    assert.equal(fromSnippet.config.projectId, 'corp-sec');
    assert.equal(fromSnippet.config.apiKey, 'AIzaSySnippetKey456');
  }

  const invalid = parseFirebaseConfigInput('{"projectId": "missing-other-fields"}');
  assert.equal(invalid.ok, false);
});

test('validateCompanyApiUrl enforces HTTPS (with localhost dev exception) and rejects unsafe URLs', () => {
  const httpsRes = validateCompanyApiUrl('https://memory.acme.corp/v1/evotest///');
  assert.equal(httpsRes.ok, true);
  if (httpsRes.ok) {
    assert.equal(httpsRes.normalizedUrl, 'https://memory.acme.corp/v1/evotest');
    assert.equal(httpsRes.hostname, 'memory.acme.corp');
  }

  const localRes = validateCompanyApiUrl('http://localhost:8080/api/memory/');
  assert.equal(localRes.ok, true);
  if (localRes.ok) {
    assert.equal(localRes.normalizedUrl, 'http://localhost:8080/api/memory');
  }

  assert.equal(validateCompanyApiUrl('http://remote-company.com/api').ok, false);
  assert.equal(validateCompanyApiUrl('javascript:alert(1)').ok, false);
  assert.equal(validateCompanyApiUrl('https://user:pass@memory.acme.corp/api').ok, false);

  const label = getMemoryBackendLabel(
    {
      mode: 'company_api',
      companyDb: { baseUrl: 'https://memory.acme.corp/v1', workspaceId: 'sec-team' },
    },
    'default-proj'
  );
  assert.equal(label.shortLabel, 'Company DB · memory.acme.corp');
});

test('smartDetectMemoryInput auto-detects .env Firebase, .env Company API, bare URLs, and safe team links', () => {
  // .env with Firebase keys (and auto-inferred authDomain)
  const fbEnv = smartDetectMemoryInput(`
    VITE_FIREBASE_API_KEY="AIzaSyEnv123"
    VITE_FIREBASE_PROJECT_ID="env-team-proj"
    VITE_FIREBASE_APP_ID="1:777:web:abc"
  `);
  assert.equal(fbEnv.ok, true);
  if (fbEnv.ok && fbEnv.kind === 'custom_firebase') {
    assert.equal(fbEnv.config.projectId, 'env-team-proj');
    assert.equal(fbEnv.config.authDomain, 'env-team-proj.firebaseapp.com');
  }

  // .env with Company DB URL + token
  const companyEnv = smartDetectMemoryInput(`
    EVOTEST_DB_URL=https://db.company.io/evotest
    EVOTEST_WORKSPACE=core-eng
    EVOTEST_API_TOKEN=secret_tok_999
  `);
  assert.equal(companyEnv.ok, true);
  if (companyEnv.ok && companyEnv.kind === 'company_api') {
    assert.equal(companyEnv.config.baseUrl, 'https://db.company.io/evotest');
    assert.equal(companyEnv.config.workspaceId, 'core-eng');
    assert.equal(companyEnv.config.apiToken, 'secret_tok_999');

    // Team invite link MUST strip apiToken so secrets never leak in shared links
    const link = createTeamInviteLink(
      { mode: 'company_api', companyDb: companyEnv.config },
      'https://app.evotest.dev/'
    );
    assert.ok(link && link.includes('#connect='));
    assert.ok(!link.includes('secret_tok_999'), 'Invite link must never contain secret API tokens');

    const decoded = parseTeamInviteHash(link.slice(link.indexOf('#connect=')));
    assert.ok(decoded && decoded.mode === 'company_api');
    assert.equal(decoded?.companyDb?.baseUrl, 'https://db.company.io/evotest');
    assert.equal(decoded?.companyDb?.apiToken, undefined);
  }

  // Bare HTTPS URL
  const bareUrl = smartDetectMemoryInput('https://memory.acme.dev/api/');
  assert.equal(bareUrl.ok, true);
  if (bareUrl.ok) {
    assert.equal(bareUrl.kind, 'company_api');
    assert.equal(bareUrl.label, 'Company DB · memory.acme.dev');
  }
});

test('Zero-cost guardrails default to false, block paid-only models, and pause cleanly on quota exhaustion', async () => {
  const {
    clearExternalAiQuotaPause,
    getExternalAiQuotaState,
    getZeroCostConfig,
    markExternalAiQuotaExhausted,
    normalizeFreeModel,
  } = await import('../server/zeroCost');

  const cfg = getZeroCostConfig();
  assert.equal(cfg.allowPaidServices, false);
  assert.equal(cfg.allowPaidAi, false);
  assert.equal(cfg.allowPaidHosting, false);
  assert.equal(cfg.allowAutomaticUpgrades, false);

  const free1 = normalizeFreeModel('gemini-4-hydrogen');
  assert.equal(free1.allowed, true);
  assert.equal(free1.model, 'gemini-4-hydrogen');

  const free2 = normalizeFreeModel('gemini-3.5-flash-lite');
  assert.equal(free2.allowed, true);
  assert.equal(free2.model, 'gemini-3.5-flash-lite');

  const legacyAlias = normalizeFreeModel('gemini-3.1-flash-lite');
  assert.equal(legacyAlias.allowed, true);
  assert.equal(legacyAlias.model, 'gemini-3.5-flash-lite');

  const paidBlocked = normalizeFreeModel('gemini-4-carbon');
  assert.equal(paidBlocked.allowed, false);
  assert.ok(paidBlocked.reason?.includes('ALLOW_PAID_AI=false'));

  markExternalAiQuotaExhausted('Test quota limit reached', 5);
  assert.equal(getExternalAiQuotaState().paused, true);
  clearExternalAiQuotaPause();
  assert.equal(getExternalAiQuotaState().paused, false);
});

test('SSRF validator blocks loopback, private, and metadata targets and redactSecrets strips credentials', async () => {
  const {
    isPrivateOrReservedIp,
    redactSecrets,
    resolveConfinedPath,
    validateExternalTargetUrl,
  } = await import('../server/security');

  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('172.16.5.2'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);

  const rLocal = await validateExternalTargetUrl('http://localhost:3000');
  assert.equal(rLocal.ok, false);
  const rMeta = await validateExternalTargetUrl('http://169.254.169.254/latest/meta-data/');
  assert.equal(rMeta.ok, false);
  const rGoogleMeta = await validateExternalTargetUrl('http://metadata.google.internal/');
  assert.equal(rGoogleMeta.ok, false);
  const rProto = await validateExternalTargetUrl('file:///etc/passwd');
  assert.equal(rProto.ok, false);

  const rPublic = await validateExternalTargetUrl('https://93.184.216.34/status');
  assert.equal(rPublic.ok, true);

  assert.equal(resolveConfinedPath('/tmp/evotest', '../../etc/passwd'), null);
  assert.ok(resolveConfinedPath('/tmp/evotest', 'src/App.tsx')?.endsWith('src/App.tsx'));

  const redacted = redactSecrets(
    'token="sk_live_abcdefghijklmno1234" Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig password="SuperSecretPassword123"'
  );
  assert.ok(!redacted.includes('abcdefghijklmno1234'));
  assert.ok(!redacted.includes('eyJhbGciOiJIUzI1NiJ9'));
  assert.ok(!redacted.includes('SuperSecretPassword123'));
});

test('Website URL auditor detects security, green efficiency, and QA/accessibility defects safely', async () => {
  const { auditWebsiteResponse } = await import('../server/urlAuditor');

  const html = `<html><head><script src="/app.js"></script></head><body><img src="/logo.png"><a href="javascript:void(0)">Click</a><!-- sk_live_1234567890abcdefgh --></body></html>`;
  const result = auditWebsiteResponse({
    requestedUrl: 'https://example.org/',
    finalUrl: 'https://example.org/',
    status: 200,
    headers: { 'x-powered-by': 'Express' },
    setCookieHeaders: ['session=abc123; Path=/'],
    body: html,
    bytesRead: 32_000,
    durationMs: 1850,
    redirectCount: 0,
    enabledAgents: ['security', 'green', 'qa'],
  });

  assert.equal(result.project.sourceType, 'url');
  assert.equal(result.telemetry.httpsEnforced, true);
  assert.ok(result.findings.some((f) => f.agent === 'security' && /HSTS/i.test(f.title)));
  assert.ok(result.findings.some((f) => f.agent === 'security' && /CSP/i.test(f.title)));
  assert.ok(result.findings.some((f) => f.agent === 'security' && f.severity === 'critical'));
  assert.ok(result.findings.some((f) => f.agent === 'green' && /Slow initial document/i.test(f.title)));
  assert.ok(result.findings.some((f) => f.agent === 'green' && /Uncompressed/i.test(f.title)));
  assert.ok(result.findings.some((f) => f.agent === 'qa' && /viewport/i.test(f.title)));
  assert.ok(result.findings.some((f) => f.agent === 'qa' && /alt attribute/i.test(f.title)));
  // Ensure discovered secret was redacted in the virtual HTML snapshot
  const htmlFile = result.files.find((f) => f.path === 'snapshot/index.html')!;
  assert.ok(!htmlFile.content.includes('1234567890abcdefgh'));
});

test('Persistent SQLite historical memory tracks recurring issues, regressions, resolved issues, separation of self-tests, and backup/restore', async () => {
  const { HistoricalMemoryDb } = await import('../server/historyDb');

  const db = new HistoricalMemoryDb(':memory:');
  const files = createSampleProjectFiles();
  const project = analyzeProjectStructure(files, SAMPLE_PROJECT_NAME, 'sample', 'main');
  const secFindings = runStaticAgentScan(files, 'security', 'taint-flow-and-sink-audit');
  const firstRunFindings = orchestrateFindings(files, secFindings).findings;
  assert.ok(firstRunFindings.length >= 2);

  // Run 1: all findings are new
  const comp1 = db.compareWithHistory(project, firstRunFindings, false);
  assert.equal(comp1.comparison.previousSessionId, null);
  assert.equal(comp1.comparison.newCount, firstRunFindings.length);
  db.saveSession({
    sessionId: 'sess_hist_1',
    project,
    findings: comp1.enrichedFindings,
    modules: ['security'],
    modelUsed: 'static-only',
    localAiUsed: false,
    analysisSummary: 'Initial run',
    isSelfTest: false,
  });

  // Record an applied patch for finding #0
  const fixedFinding = comp1.enrichedFindings[0];
  db.recordPatchDecision({
    findingId: fixedFinding.id,
    project,
    sessionId: 'sess_hist_1',
    finding: fixedFinding,
    action: 'applied',
    patchCode: 'db.query("SELECT * FROM invoices WHERE email = $1", [email]);',
    validationPassed: true,
    validationSummary: 'Parameterized query verified',
  });

  // Run 2: finding #0 returns (regression!), finding #1 stays (recurring!), and remaining findings disappear (resolved!)
  const run2Input = [
    { ...firstRunFindings[0], id: 'f_run2_0' },
    { ...firstRunFindings[1], id: 'f_run2_1' },
  ];
  const comp2 = db.compareWithHistory(project, run2Input, false);
  assert.equal(comp2.comparison.previousSessionId, 'sess_hist_1');
  assert.equal(comp2.comparison.regressionCount, 1);
  assert.equal(comp2.comparison.recurringCount, 1);
  assert.equal(comp2.comparison.resolvedCount, firstRunFindings.length - 2);
  assert.equal(comp2.enrichedFindings[0].historicalStatus, 'regression');
  assert.ok(comp2.enrichedFindings[0].previousFixSnippet?.includes('$1'));
  assert.equal(comp2.enrichedFindings[1].historicalStatus, 'recurring');

  db.saveSession({
    sessionId: 'sess_hist_2',
    project,
    findings: comp2.enrichedFindings,
    modules: ['security'],
    modelUsed: 'static-only',
    localAiUsed: false,
    analysisSummary: 'Second run',
    isSelfTest: false,
  });

  // Save a self-test session and verify it stays isolated from user sessions
  db.saveSession({
    sessionId: 'selftest_unit_1',
    project: { ...project, name: 'EvoTest Platform (Self-Test)', sourceType: 'self-test', stableKey: 'evotest:self-test' },
    findings: [],
    modules: ['security', 'green', 'qa'],
    modelUsed: 'deterministic-self-test',
    localAiUsed: false,
    analysisSummary: 'Self-test ok',
    isSelfTest: true,
  });

  const overview = db.getOverview(20);
  assert.equal(overview.stats.totalSessions, 2);
  assert.equal(overview.stats.selfTestRuns, 1);
  assert.equal(overview.sessions.every((s) => !s.isSelfTest), true);
  assert.equal(overview.selfTestSessions.length, 1);

  // Backup and restore into a brand new in-memory DB
  const backup = db.exportBackup();
  const db2 = new HistoricalMemoryDb(':memory:');
  const restored = db2.restoreBackup(backup);
  assert.ok(restored.sessionsRestored >= 3);
  assert.ok(restored.findingsRestored >= firstRunFindings.length);
  assert.equal(db2.searchFindings({ query: 'SQL' }).length >= 1, true);
});

test('EvoTest self-testing workflow runs deterministically with zero failed platform checks', async () => {
  const { runEvoTestSelfTest } = await import('../server/selfTest');
  const report = runEvoTestSelfTest({ persistToHistory: false });
  assert.ok(report.filesScanned >= 15, `Expected >= 15 EvoTest source files scanned, got ${report.filesScanned}`);
  assert.equal(
    report.summary.failed,
    0,
    `Expected 0 failed self-test checks, got: ${report.checks
      .filter((c) => c.status === 'fail')
      .map((c) => `${c.name}: ${c.detail}`)
      .join('; ')}`
  );
  assert.ok(report.disclaimer.toLowerCase().includes('does not guarantee'));
});
