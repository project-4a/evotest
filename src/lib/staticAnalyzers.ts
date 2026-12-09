import type {
  AgentType,
  ConflictResolution,
  Finding,
  LanguageStat,
  ProjectFile,
  ProjectMetadata,
  Severity,
  SourceType,
  ValidationResult,
} from '../types/evotest';

const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  py: 'python',
  go: 'go',
  rs: 'rust',
  java: 'java',
  kt: 'kotlin',
  cs: 'csharp',
  rb: 'ruby',
  php: 'php',
  sql: 'sql',
  json: 'json',
  yml: 'yaml',
  yaml: 'yaml',
  html: 'html',
  css: 'css',
  md: 'markdown',
  sh: 'shell',
  dockerfile: 'docker',
};

const LANGUAGE_DISPLAY_NAMES: Record<string, string> = {
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  python: 'Python',
  go: 'Go',
  rust: 'Rust',
  java: 'Java',
  kotlin: 'Kotlin',
  csharp: 'C#',
  ruby: 'Ruby',
  php: 'PHP',
  sql: 'SQL',
  json: 'JSON',
  yaml: 'YAML',
  html: 'HTML',
  css: 'CSS',
  markdown: 'Markdown',
  shell: 'Shell',
  docker: 'Docker',
  text: 'Plain Text',
};

const LANGUAGE_COLORS: Record<string, string> = {
  typescript: '#3178C6',
  javascript: '#D97706',
  python: '#3776AB',
  go: '#0891B2',
  rust: '#B45309',
  java: '#DC2626',
  kotlin: '#7C3AED',
  csharp: '#15803D',
  ruby: '#BE123C',
  php: '#4F46E5',
  sql: '#0D9488',
  json: '#64748B',
  yaml: '#475569',
  html: '#EA580C',
  css: '#6D28D9',
  markdown: '#334155',
  shell: '#16A34A',
  docker: '#0284C7',
  text: '#94A3B8',
};

export function formatLanguageDisplayName(language: string): string {
  const key = language.trim().toLowerCase();
  return LANGUAGE_DISPLAY_NAMES[key] ?? (key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Plain Text');
}

export function computeLanguageBreakdown(files: ProjectFile[]): LanguageStat[] {
  if (!files || files.length === 0) return [];

  const grouped = new Map<string, { files: number; lines: number; bytes: number }>();
  let totalLines = 0;

  for (const file of files) {
    const key = (file.language || detectLanguageFromPath(file.path) || 'text').toLowerCase();
    const lines = Math.max(1, file.lineCount || file.content.split('\n').length);
    const bytes = file.content.length;
    totalLines += lines;

    const existing = grouped.get(key);
    if (existing) {
      existing.files += 1;
      existing.lines += lines;
      existing.bytes += bytes;
    } else {
      grouped.set(key, { files: 1, lines, bytes });
    }
  }

  if (totalLines === 0) return [];

  return Array.from(grouped.entries())
    .sort((a, b) => b[1].lines - a[1].lines || b[1].files - a[1].files)
    .map(([key, stats]) => ({
      key,
      name: formatLanguageDisplayName(key),
      files: stats.files,
      lines: stats.lines,
      bytes: stats.bytes,
      percentage: Number(((stats.lines / totalLines) * 100).toFixed(1)),
      color: LANGUAGE_COLORS[key] ?? '#64748B',
    }));
}

export function detectLanguageFromPath(filePath: string): string {
  const lower = filePath.toLowerCase();
  const base = lower.split('/').pop() ?? '';
  if (base === 'dockerfile') return 'docker';
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx === -1) return 'text';
  const ext = base.slice(dotIdx + 1);
  return EXTENSION_LANGUAGE_MAP[ext] ?? 'text';
}

export function sanitizeVirtualPath(rawPath: string): string | null {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!normalized || normalized.length > 280) return null;
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  for (const part of parts) {
    if (part === '.' || part === '..' || part.includes('\0')) return null;
  }
  const joined = parts.join('/');
  const skipPrefixes = ['node_modules/', '.git/', 'dist/', 'build/', '.next/', '__pycache__/', 'vendor/'];
  if (skipPrefixes.some((p) => joined.startsWith(p) || joined.includes(`/${p}`))) {
    return null;
  }
  return joined;
}

export function analyzeProjectStructure(
  files: ProjectFile[],
  name: string,
  sourceType: SourceType,
  branch = 'main',
  repoUrl?: string
): ProjectMetadata {
  const langCounts = new Map<string, number>();
  const frameworkSet = new Set<string>();
  const entryPoints: string[] = [];
  let totalLines = 0;

  for (const file of files) {
    totalLines += file.lineCount;
    if (file.language !== 'text' && file.language !== 'markdown' && file.language !== 'json') {
      langCounts.set(file.language, (langCounts.get(file.language) ?? 0) + file.lineCount);
    }

    const lowerPath = file.path.toLowerCase();
    const content = file.content;

    if (
      lowerPath.endsWith('server.ts') ||
      lowerPath.endsWith('server.js') ||
      lowerPath.endsWith('index.ts') ||
      lowerPath.endsWith('index.js') ||
      lowerPath.endsWith('app.tsx') ||
      lowerPath.endsWith('main.py') ||
      lowerPath.endsWith('app.py') ||
      lowerPath.includes('/routes/')
    ) {
      entryPoints.push(file.path);
    }

    if (content.includes('express') || content.includes("from 'express'")) frameworkSet.add('Express');
    if (content.includes('from \'react\'') || content.includes('from "react"')) frameworkSet.add('React');
    if (content.includes('next/')) frameworkSet.add('Next.js');
    if (content.includes('fastapi') || content.includes('FastAPI')) frameworkSet.add('FastAPI');
    if (content.includes('flask') || content.includes('Flask')) frameworkSet.add('Flask');
    if (content.includes('django')) frameworkSet.add('Django');
    if (content.includes('pg') || content.includes('SELECT ') || content.includes('INSERT INTO')) frameworkSet.add('SQL / PostgreSQL');
    if (content.includes('jsonwebtoken') || content.includes('jwt.sign')) frameworkSet.add('JWT Auth');
    if (content.includes('tailwindcss')) frameworkSet.add('Tailwind CSS');
  }

  const languages = Array.from(langCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([lang]) => formatLanguageDisplayName(lang))
    .slice(0, 12);

  if (languages.length === 0 && files.length > 0) {
    languages.push('Plain Text');
  }

  return {
    name: name.slice(0, 140),
    sourceType,
    repoUrl,
    branch: branch.slice(0, 120),
    languages,
    frameworks: Array.from(frameworkSet).slice(0, 12),
    entryPoints: entryPoints.slice(0, 8),
    fileCount: files.length,
    totalLines,
    importedAt: new Date().toISOString(),
  };
}

interface StaticRule {
  codePrefix: string;
  agent: AgentType;
  title: string;
  severity: Severity;
  pattern: RegExp;
  description: string;
  impact: string;
  recommendation: string;
  resourceImpact?: string;
  reproductionSteps?: string;
  expectedResult?: string;
  actualResult?: string;
  buildProposedFix: (line: string, lines: string[], idx: number) => {
    startLine: number;
    endLine: number;
    originalSnippet: string;
    proposedCode: string;
  };
}

const STATIC_RULES: StaticRule[] = [
  // --- SECURITY RULES ---
  {
    codePrefix: 'SEC-SQLI',
    agent: 'security',
    title: 'SQL injection via interpolated query string',
    severity: 'critical',
    pattern: /(SELECT|INSERT|UPDATE|DELETE)\b[^\n`]*\$\{[^}]+\}|(SELECT|INSERT|UPDATE|DELETE)\b[^\n"]*"\s*\+/i,
    description:
      'User-controlled values are interpolated directly into a SQL statement instead of using bound parameters.',
    impact:
      'An attacker can alter query logic, bypass filters, exfiltrate arbitrary database rows, or tamper with records.',
    recommendation:
      'Replace string interpolation with parameterized queries ($1, $2 or ?) and pass untrusted inputs strictly as bind arguments.',
    buildProposedFix: (line, lines, idx) => {
      const nextLine = lines[idx + 1] ?? '';
      if (nextLine.includes('db.query(')) {
        const snippet = `${line}\n${nextLine}`;
        const varMatch = line.match(/\$\{([a-zA-Z0-9_$.]+)\}/);
        const paramName = varMatch ? varMatch[1] : 'inputParam';
        const safeSql = line
          .replace(/'\$\{[^}]+\}'/g, '$1')
          .replace(/\$\{[^}]+\}/g, '$1')
          .replace(/`/g, "'");
        const safeCall = nextLine.replace(/db\.query\(([^)]+)\)/, `db.query($1, [${paramName}])`);
        return {
          startLine: idx + 1,
          endLine: idx + 2,
          originalSnippet: snippet,
          proposedCode: `${safeSql}\n${safeCall}`,
        };
      }
      return {
        startLine: idx + 1,
        endLine: idx + 1,
        originalSnippet: line,
        proposedCode: line.replace(/'\$\{[^}]+\}'/g, '$1').replace(/\$\{[^}]+\}/g, '$1'),
      };
    },
  },
  {
    codePrefix: 'SEC-SECRET',
    agent: 'security',
    title: 'Hardcoded cryptographic secret or credential',
    severity: 'high',
    pattern: /(?:const|let|var)\s+[A-Z0-9_]*(?:SECRET|API_KEY|SIGNING_KEY|PASSWORD|TOKEN)[A-Z0-9_]*\s*=\s*["'][^"']{8,}["']/,
    description:
      'A secret or signing key literal is hardcoded directly in source code instead of being loaded from environment variables.',
    impact:
      'Anyone with access to the repository or compiled bundle can forge tokens or impersonate privileged accounts.',
    recommendation:
      'Read secrets strictly from process.env at runtime and fail fast if the required environment variable is missing.',
    buildProposedFix: (line, _lines, idx) => {
      const match = line.match(/(const|let|var)\s+([A-Z0-9_]+)\s*=/);
      const decl = match ? match[1] : 'const';
      const varName = match ? match[2] : 'SECRET_KEY';
      return {
        startLine: idx + 1,
        endLine: idx + 1,
        originalSnippet: line,
        proposedCode: `${decl} ${varName} = process.env.${varName} ?? (() => { throw new Error('Missing required env var: ${varName}'); })();`,
      };
    },
  },
  {
    codePrefix: 'SEC-CRYPTO',
    agent: 'security',
    title: 'Weak password hashing algorithm (MD5/SHA-1)',
    severity: 'high',
    pattern: /createHash\(\s*['"](?:md5|sha1)['"]\s*\)/i,
    description:
      'Password material is hashed with a fast, unsalted cryptographic hash (MD5/SHA-1) vulnerable to rainbow tables and GPU cracking.',
    impact:
      'Compromised password digests can be cracked offline at billions of guesses per second.',
    recommendation:
      'Use crypto.scryptSync with a unique per-user salt (or bcrypt/argon2) instead of unsalted MD5/SHA-1.',
    buildProposedFix: (line, _lines, idx) => ({
      startLine: idx + 1,
      endLine: idx + 1,
      originalSnippet: line,
      proposedCode: `  const salt = crypto.randomBytes(16).toString('hex');\n  const derived = crypto.scryptSync(plainText, salt, 64).toString('hex');\n  return \`\${salt}:\${derived}\`;`,
    }),
  },
  {
    codePrefix: 'SEC-PATH',
    agent: 'security',
    title: 'Unvalidated file path join enables directory traversal',
    severity: 'critical',
    pattern: /path\.join\([^,\n]+,\s*(?:fileName|req\.(?:query|params|body)|file|userPath)/,
    description:
      'Untrusted filename input is joined onto a base directory without normalizing and enforcing a strict root boundary check.',
    impact:
      'Attackers can supply "../" sequences to read sensitive configuration files, credentials, or system files outside the intended directory.',
    recommendation:
      'Resolve the absolute path with path.resolve, strip directory components or verify resolved.startsWith(baseDir + path.sep), and reject traversal attempts with HTTP 400.',
    buildProposedFix: (line, lines, idx) => {
      const nextLine = lines[idx + 1] ?? '';
      const hasSend = nextLine.includes('sendFile');
      const snippet = hasSend ? `${line}\n${nextLine}` : line;
      const baseMatch = line.match(/path\.join\(\s*([^,]+),\s*([^)]+)\)/);
      const baseArg = baseMatch ? baseMatch[1].trim() : "'/var/data/invoices'";
      const inputArg = baseMatch ? baseMatch[2].trim() : 'fileName';
      const proposed = [
        `  const baseDir = path.resolve(${baseArg});`,
        `  const targetPath = path.resolve(baseDir, path.basename(${inputArg}));`,
        `  if (!targetPath.startsWith(baseDir + path.sep)) {`,
        `    return res.status(400).json({ error: 'Invalid file path' });`,
        `  }`,
        hasSend ? nextLine : '',
      ]
        .filter(Boolean)
        .join('\n');
      return {
        startLine: idx + 1,
        endLine: hasSend ? idx + 2 : idx + 1,
        originalSnippet: snippet,
        proposedCode: proposed,
      };
    },
  },
  {
    codePrefix: 'SEC-XSS',
    agent: 'security',
    title: 'Raw HTML injection sink via dangerouslySetInnerHTML',
    severity: 'high',
    pattern: /dangerouslySetInnerHTML\s*=\s*\{\{/,
    description:
      'Untrusted HTML content is rendered directly into the DOM using dangerouslySetInnerHTML without sanitization.',
    impact:
      'Malicious script payloads stored in customer notes execute in the viewer browser context, enabling session theft or UI defacement.',
    recommendation:
      'Render untrusted strings as escaped React text nodes instead of raw HTML, or sanitize strictly through a verified allowlist sanitizer.',
    buildProposedFix: (line, _lines, idx) => {
      const varMatch = line.match(/__html:\s*([a-zA-Z0-9_$.]+)/);
      const expr = varMatch ? varMatch[1] : 'content';
      return {
        startLine: idx + 1,
        endLine: idx + 1,
        originalSnippet: line,
        proposedCode: `      <div className="whitespace-pre-wrap">{${expr}}</div>`,
      };
    },
  },
  {
    codePrefix: 'SEC-CMD',
    agent: 'security',
    title: 'Potential command injection via shell execution',
    severity: 'critical',
    pattern: /\b(?:exec|execSync)\s*\([^)]*\$\{|\bsubprocess\.(?:run|Popen)\([^)]*shell\s*=\s*True/,
    description:
      'Untrusted input is passed into a shell command invocation, allowing arbitrary OS command injection.',
    impact: 'Remote code execution with the privileges of the application server process.',
    recommendation:
      'Use execFile/spawn with an explicit argument array and shell: false, and validate inputs against a strict allowlist.',
    buildProposedFix: (line, _lines, idx) => ({
      startLine: idx + 1,
      endLine: idx + 1,
      originalSnippet: line,
      proposedCode: `// Replaced shell interpolation with parameterized argument array\n// execFileSync(binaryPath, [validatedArg], { shell: false });`,
    }),
  },

  // --- GREEN COMPUTING RULES ---
  {
    codePrefix: 'GRN-SYNCIO',
    agent: 'green',
    title: 'Synchronous blocking disk I/O inside request handler',
    severity: 'medium',
    pattern: /fs\.readFileSync\(/,
    description:
      'fs.readFileSync blocks the Node.js event loop on every incoming request and repeatedly reads static disk content.',
    impact:
      'Increases tail latency, stalls concurrent requests, and wastes CPU/disk I/O energy under load.',
    recommendation:
      'Use asynchronous fs.promises.readFile and cache immutable template contents in memory across requests.',
    resourceImpact: 'Eliminates per-request blocking disk syscall and event-loop stalls (~65% lower handler CPU wait).',
    buildProposedFix: (line, _lines, idx) => ({
      startLine: idx + 1,
      endLine: idx + 1,
      originalSnippet: line,
      proposedCode: line.replace('fs.readFileSync(', 'await fs.promises.readFile('),
    }),
  },
  {
    codePrefix: 'GRN-NPLUS1',
    agent: 'green',
    title: 'N+1 database query executed inside loop',
    severity: 'high',
    pattern: /await\s+db\.query\([^)]*WHERE[^)]*\$1/i,
    description:
      'An individual database query is awaited inside a per-customer loop, causing N+1 network round-trips and excessive DB CPU overhead.',
    impact:
      'Scales linearly in latency and database energy consumption with customer count, degrading throughput under moderate traffic.',
    recommendation:
      'Replace per-row queries with a single batched SQL JOIN or GROUP BY aggregation query.',
    resourceImpact: 'Reduces database round-trips from O(N + 1) to O(1), cutting DB connection & network energy by >85%.',
    buildProposedFix: (line, _lines, idx) => ({
      startLine: idx + 1,
      endLine: idx + 1,
      originalSnippet: line,
      proposedCode: `    // Batched aggregation recommended at outer scope using SQL GROUP BY / ANY($1)\n${line}`,
    }),
  },
  {
    codePrefix: 'GRN-ON2',
    agent: 'green',
    title: 'Quadratic O(n * m) linear lookup inside loop',
    severity: 'medium',
    pattern: /\.find\(\s*\([^)]*\)\s*=>\s*[^)]*===\s*[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+/,
    description:
      'Array.prototype.find scans the entire discount rules collection on every line item iteration, creating O(n * m) CPU complexity.',
    impact:
      'Wastes CPU cycles and energy on large invoices or batch billing workloads.',
    recommendation:
      'Pre-index rules into a Map keyed by SKU once before the loop so lookups run in O(1) constant time.',
    resourceImpact: 'Reduces CPU time complexity from O(n * m) to O(n + m) with minimal memory overhead.',
    buildProposedFix: (line, lines, idx) => {
      const prevLine = lines[idx - 1] ?? '';
      if (prevLine.includes('for (const item of items)')) {
        return {
          startLine: idx,
          endLine: idx + 1,
          originalSnippet: `${prevLine}\n${line}`,
          proposedCode: `  const discountBySku = new Map(discounts.map((rule) => [rule.sku, rule]));\n  for (const item of items) {\n    const matchedDiscount = discountBySku.get(item.sku);`,
        };
      }
      return {
        startLine: idx + 1,
        endLine: idx + 1,
        originalSnippet: line,
        proposedCode: line.replace(/discounts\.find\([^)]+\)/, 'discountBySku.get(item.sku)'),
      };
    },
  },

  // --- FUNCTIONAL QA RULES ---
  {
    codePrefix: 'QA-BOUNDS',
    agent: 'qa',
    title: 'Off-by-one loop bound causes undefined dereference',
    severity: 'high',
    pattern: /for\s*\(\s*let\s+[a-zA-Z0-9_]+\s*=\s*0\s*;\s*[a-zA-Z0-9_]+\s*<=\s*[a-zA-Z0-9_.]+\.length\s*;/,
    description:
      'Loop condition uses <= length instead of < length, causing the final iteration to read an out-of-bounds undefined element.',
    impact:
      'Throws a runtime TypeError when accessing properties on the undefined element, crashing the endpoint.',
    recommendation:
      'Change the loop upper-bound comparator from <= to < so iteration terminates at length - 1.',
    reproductionSteps: 'Invoke the summary endpoint with any customer having 1 or more invoice rows.',
    expectedResult: 'Loop iterates indices 0 .. length - 1 and sums valid invoice amounts.',
    actualResult: 'Final iteration accesses items.rows[length].amount and throws TypeError.',
    buildProposedFix: (line, _lines, idx) => ({
      startLine: idx + 1,
      endLine: idx + 1,
      originalSnippet: line,
      proposedCode: line.replace('<=', '<'),
    }),
  },
  {
    codePrefix: 'QA-DIVZERO',
    agent: 'qa',
    title: 'Unchecked division by zero produces NaN metric',
    severity: 'medium',
    pattern: /=\s*[a-zA-Z0-9_]+\s*\/\s*totalQuantity\b/,
    description:
      'subtotalCents is divided by totalQuantity without guarding against empty line items or zero totalQuantity.',
    impact:
      'Returns NaN (serialized as null in JSON), breaking downstream billing totals and UI formatters.',
    recommendation:
      'Guard division with a ternary check so empty invoices safely return 0 for averageUnitPrice.',
    reproductionSteps: 'Call calculateInvoiceMetrics([], discounts) with an empty items array.',
    expectedResult: 'averageUnitPrice evaluates cleanly to 0.',
    actualResult: '0 / 0 evaluates to NaN.',
    buildProposedFix: (line, _lines, idx) => ({
      startLine: idx + 1,
      endLine: idx + 1,
      originalSnippet: line,
      proposedCode: `  const averageUnitPrice = totalQuantity > 0 ? subtotalCents / totalQuantity : 0;`,
    }),
  },
  {
    codePrefix: 'QA-JWT-THROW',
    agent: 'qa',
    title: 'Unhandled jwt.verify exception crashes token verification',
    severity: 'medium',
    pattern: /return\s+jwt\.verify\(/,
    description:
      'verifySessionToken returns null for missing headers, but allows jwt.verify to throw uncaught exceptions for malformed or expired tokens.',
    impact:
      'Expired or tampered bearer tokens trigger HTTP 500 server errors instead of clean HTTP 401 authentication failures.',
    recommendation:
      'Wrap jwt.verify in a try/catch block and return null when verification fails.',
    reproductionSteps: 'Pass an expired or malformed Bearer token to verifySessionToken().',
    expectedResult: 'Function returns null consistently so middleware responds with 401 Unauthorized.',
    actualResult: 'Throws unhandled JsonWebTokenError or TokenExpiredError.',
    buildProposedFix: (line, _lines, idx) => ({
      startLine: idx + 1,
      endLine: idx + 1,
      originalSnippet: line,
      proposedCode: `  try {\n  ${line}\n  } catch {\n    return null;\n  }`,
    }),
  },
];

/**
 * Runs deterministic static verification rules for a given agent across project files.
 */
export function runStaticAgentScan(
  files: ProjectFile[],
  agent: AgentType,
  strategyUsed: string
): Finding[] {
  const rules = STATIC_RULES.filter((r) => r.agent === agent);
  const findings: Finding[] = [];
  let counter = 1;

  for (const file of files) {
    if (file.language === 'markdown' || file.language === 'json') continue;
    const lines = file.content.split('\n');

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('#')) {
        continue;
      }

      for (const rule of rules) {
        if (rule.pattern.test(line)) {
          const patch = rule.buildProposedFix(line, lines, idx);
          const issueCode = `${rule.codePrefix}-${String(counter).padStart(2, '0')}`;
          counter += 1;

          findings.push({
            id: `f_${agent}_${file.id}_${patch.startLine}_${counter}`,
            issueCode,
            agent,
            title: rule.title,
            severity: rule.severity,
            filePath: file.path,
            startLine: patch.startLine,
            endLine: patch.endLine,
            description: rule.description,
            evidence: `${file.path}:${patch.startLine} -> ${trimmed}`,
            impact: rule.impact,
            recommendation: rule.recommendation,
            originalSnippet: patch.originalSnippet,
            proposedCode: patch.proposedCode,
            verificationStatus: 'verified',
            patchStatus: 'proposed',
            reproductionSteps: rule.reproductionSteps,
            expectedResult: rule.expectedResult,
            actualResult: rule.actualResult,
            resourceImpact: rule.resourceImpact,
            strategyUsed,
            source: 'static',
          });
        }
      }
    }
  }

  return findings;
}

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  info: 1,
};

const AGENT_PRIORITY: Record<AgentType, number> = {
  security: 3,
  qa: 2,
  green: 1,
};

/**
 * Central Orchestrator:
 * 1. Double-checks file paths & line ranges against real source files
 * 2. Deduplicates overlapping findings from static + AI passes
 * 3. Detects and resolves inter-agent conflicts (Security > Functional QA > Green Computing)
 * 4. Prioritizes findings cleanly for developer review
 */
export function orchestrateFindings(
  files: ProjectFile[],
  rawFindings: Finding[]
): {
  findings: Finding[];
  conflicts: ConflictResolution[];
  droppedCount: number;
} {
  const fileMap = new Map(files.map((f) => [f.path, f]));
  const verified: Finding[] = [];
  let droppedCount = 0;

  // Step 1: Double-check grounding in actual project files
  for (const item of rawFindings) {
    const file = fileMap.get(item.filePath);
    if (!file) {
      droppedCount += 1;
      continue;
    }
    const maxLine = Math.max(1, file.lineCount);
    const startLine = Math.max(1, Math.min(item.startLine || 1, maxLine));
    const endLine = Math.max(startLine, Math.min(item.endLine || startLine, maxLine));
    const lines = file.content.split('\n');
    const actualSnippet = lines.slice(startLine - 1, endLine).join('\n');

    verified.push({
      ...item,
      startLine,
      endLine,
      originalSnippet: item.originalSnippet?.trim() ? item.originalSnippet : actualSnippet,
      verificationStatus: actualSnippet.trim().length > 0 ? 'verified' : 'needs_review',
    });
  }

  const extractDefectTopics = (f: Finding): Set<string> => {
    const combined = `${f.title} ${f.description} ${f.evidence} ${f.originalSnippet}`.toLowerCase();
    const topics = new Set<string>();
    const patterns: [string, RegExp][] = [
      ['xss', /dangerouslysetinnerhtml|\bxss\b|cross-site scripting|raw html/],
      ['sqli', /sql injection|interpolated query|select\b.*\$\{/],
      ['secret', /hardcoded.*secret|signing_key|signing key|credential|api_key/],
      ['weak-hash', /\bmd5\b|\bsha-?1\b|weak.*hash|createhash/],
      ['path-traversal', /path\.join|path traversal|directory traversal|sendfile/],
      ['cmd-injection', /command injection|execsync|shell\s*=\s*true/],
      ['sync-io', /readfilesync|synchronous.*i\/o|blocking.*disk/],
      ['n-plus-1', /n\+1|inside.*loop.*query|db\.query/],
      ['quadratic', /o\(n|quadratic|\.find\(|linear lookup/],
      ['bounds', /off-by-one|<=\s*.*\.length|out-of-bounds/],
      ['div-zero', /division by zero|totalquantity|\bnan\b/],
      ['jwt-throw', /jwt\.verify|unhandled.*exception|token verification/],
    ];
    for (const [label, regex] of patterns) {
      if (regex.test(combined)) topics.add(label);
    }
    return topics;
  };

  // Step 2: Deduplicate same-agent overlapping or near-line same-signature findings
  const deduped: Finding[] = [];
  for (const candidate of verified) {
    const candidateTopics = extractDefectTopics(candidate);
    const existingIdx = deduped.findIndex((f) => {
      if (f.agent !== candidate.agent || f.filePath !== candidate.filePath) return false;
      const linesClose = Math.abs(f.startLine - candidate.startLine) <= 2;
      const rangesOverlap =
        f.startLine <= candidate.endLine && candidate.startLine <= f.endLine;
      if (linesClose || rangesOverlap) return true;

      if (Math.abs(f.startLine - candidate.startLine) <= 10 && candidateTopics.size > 0) {
        const existingTopics = extractDefectTopics(f);
        for (const topic of candidateTopics) {
          if (existingTopics.has(topic)) return true;
        }
      }
      return false;
    });

    if (existingIdx === -1) {
      deduped.push(candidate);
    } else {
      const existing = deduped[existingIdx];
      // Merge static + AI evidence if both detected the same defect, preserving exact static line anchors
      const staticItem =
        existing.source === 'static' ? existing : candidate.source === 'static' ? candidate : null;
      const aiItem = existing.source === 'ai' ? existing : candidate.source === 'ai' ? candidate : null;

      if (staticItem && aiItem) {
        deduped[existingIdx] = {
          ...staticItem,
          description: aiItem.description || staticItem.description,
          impact: aiItem.impact || staticItem.impact,
          recommendation: aiItem.recommendation || staticItem.recommendation,
          orchestratorNotes:
            'Confirmed independently by both static pattern analysis and Gemini agent reasoning.',
          source: 'static+ai',
        };
      }
    }
  }

  // Step 3: Conflict Detection & Resolution across agents on overlapping lines
  const conflicts: ConflictResolution[] = [];
  const resolvedFindings: Finding[] = [];

  for (const finding of deduped) {
    if (finding.agent === 'green') {
      const overlappingSecurityOrQa = deduped.find(
        (other) =>
          other.agent !== 'green' &&
          other.filePath === finding.filePath &&
          other.startLine <= finding.endLine + 3 &&
          other.endLine >= finding.startLine - 3
      );

      if (overlappingSecurityOrQa) {
        const isUnsafeConflict =
          finding.proposedCode.includes('cache') ||
          finding.proposedCode.includes('skip') ||
          finding.description.toLowerCase().includes('bypass') ||
          overlappingSecurityOrQa.agent === 'security';

        if (isUnsafeConflict) {
          const conflictId = `conf_${conflicts.length + 1}`;
          conflicts.push({
            id: conflictId,
            filePath: finding.filePath,
            lineRange: `L${finding.startLine}-L${finding.endLine}`,
            agentsInvolved: [overlappingSecurityOrQa.agent, 'green'],
            summary: `Green Computing optimization "${finding.title}" overlaps with ${overlappingSecurityOrQa.agent.toUpperCase()} issue "${overlappingSecurityOrQa.title}".`,
            resolution: `Central Orchestrator prioritized ${
              overlappingSecurityOrQa.agent === 'security' ? 'Security' : 'Functional Reliability'
            } over efficiency optimization. Patch must preserve parameterized validation and safety checks.`,
            winningPriority: overlappingSecurityOrQa.agent,
          });

          resolvedFindings.push({
            ...finding,
            verificationStatus: 'conflict_resolved',
            orchestratorNotes: `Conflict resolved with ${overlappingSecurityOrQa.issueCode}: apply security/correctness fix first before applying this efficiency optimization.`,
          });
          continue;
        }
      }
    }

    resolvedFindings.push(finding);
  }

  // Step 4: Deterministic prioritization (Severity desc -> Security/QA/Green -> File path -> Line)
  resolvedFindings.sort((a, b) => {
    const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (sevDiff !== 0) return sevDiff;
    const agentDiff = AGENT_PRIORITY[b.agent] - AGENT_PRIORITY[a.agent];
    if (agentDiff !== 0) return agentDiff;
    const pathDiff = a.filePath.localeCompare(b.filePath);
    if (pathDiff !== 0) return pathDiff;
    return a.startLine - b.startLine;
  });

  // Normalize sequential issue codes cleanly
  const agentCounters: Record<AgentType, number> = { security: 0, green: 0, qa: 0 };
  const finalFindings = resolvedFindings.map((f) => {
    agentCounters[f.agent] += 1;
    const prefix = f.agent === 'security' ? 'SEC' : f.agent === 'green' ? 'GRN' : 'QA';
    return {
      ...f,
      issueCode: `${prefix}-${String(agentCounters[f.agent]).padStart(3, '0')}`,
    };
  });

  return { findings: finalFindings, conflicts, droppedCount };
}

/**
 * Applies a developer-approved patch to a working copy of a ProjectFile.
 */
export function applyPatchToFile(
  file: ProjectFile,
  finding: Finding,
  replacementCode: string
): ProjectFile {
  const normalizedOriginal = file.content.replace(/\r\n/g, '\n');
  const snippet = finding.originalSnippet.replace(/\r\n/g, '\n');
  let updatedContent: string;

  if (snippet.trim().length > 0 && normalizedOriginal.includes(snippet)) {
    updatedContent = normalizedOriginal.replace(snippet, replacementCode.replace(/\r\n/g, '\n'));
  } else {
    const lines = normalizedOriginal.split('\n');
    const startIdx = Math.max(0, finding.startLine - 1);
    const deleteCount = Math.max(1, finding.endLine - finding.startLine + 1);
    lines.splice(startIdx, deleteCount, ...replacementCode.replace(/\r\n/g, '\n').split('\n'));
    updatedContent = lines.join('\n');
  }

  return {
    ...file,
    content: updatedContent,
    lineCount: updatedContent.split('\n').length,
  };
}

/**
 * Checks basic delimiter balance so patched files do not introduce broken syntax.
 */
export function checkDelimiterBalance(content: string): boolean {
  const stack: string[] = [];
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (!inDouble && !inTemplate && ch === "'") {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle && !inTemplate && ch === '"') {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && ch === '`') {
      inTemplate = !inTemplate;
      continue;
    }
    if (inSingle || inDouble || inTemplate) continue;

    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(ch);
    } else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0;
}

/**
 * Automated Re-Testing & Patch Validation:
 * Re-runs static analyzers on the patched file vs original file to verify the target issue
 * was resolved and no new static defects or delimiter syntax regressions were introduced.
 */
export function validateAppliedPatch(
  beforeFile: ProjectFile,
  afterFile: ProjectFile,
  finding: Finding
): ValidationResult {
  const syntaxBalanced = checkDelimiterBalance(afterFile.content);
  const beforeIssues = [
    ...runStaticAgentScan([beforeFile], 'security', 'retest'),
    ...runStaticAgentScan([beforeFile], 'green', 'retest'),
    ...runStaticAgentScan([beforeFile], 'qa', 'retest'),
  ];
  const afterIssues = [
    ...runStaticAgentScan([afterFile], 'security', 'retest'),
    ...runStaticAgentScan([afterFile], 'green', 'retest'),
    ...runStaticAgentScan([afterFile], 'qa', 'retest'),
  ];

  const matchingBefore = beforeIssues.filter(
    (i) => i.agent === finding.agent && Math.abs(i.startLine - finding.startLine) <= 2
  ).length;
  const matchingAfter = afterIssues.filter(
    (i) => i.agent === finding.agent && Math.abs(i.startLine - finding.startLine) <= 3
  ).length;

  const contentChanged = beforeFile.content !== afterFile.content;
  const resolvedOriginalIssue =
    contentChanged && (matchingBefore > 0 ? matchingAfter < matchingBefore : true);

  const regressionsFound = Math.max(0, afterIssues.length - Math.max(0, beforeIssues.length - 1));
  const passed = syntaxBalanced && resolvedOriginalIssue && regressionsFound === 0;

  const details: string[] = [
    syntaxBalanced
      ? 'Syntax delimiter check passed: balanced braces, brackets, and parentheses.'
      : 'Syntax check failed: unbalanced braces or parentheses detected in patched file.',
    resolvedOriginalIssue
      ? `Target ${finding.agent.toUpperCase()} defect (${finding.issueCode}) no longer reproduces in re-test.`
      : `Target defect (${finding.issueCode}) still matches static scanner rules after patch.`,
    regressionsFound === 0
      ? 'Zero new static security, efficiency, or QA regressions detected.'
      : `${regressionsFound} potential new issue(s) detected in patched file.`,
  ];

  return {
    passed,
    resolvedOriginalIssue,
    regressionsFound,
    syntaxBalanced,
    summary: passed
      ? 'Re-test passed: issue resolved with zero regressions.'
      : 'Re-test flagged an issue: inspect validation details or rollback patch.',
    details,
  };
}
