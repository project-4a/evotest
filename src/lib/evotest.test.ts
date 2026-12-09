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
