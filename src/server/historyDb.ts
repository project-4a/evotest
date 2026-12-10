import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { redactSecrets } from './security.ts';
import type {
  AgentType,
  Finding,
  HistoricalComparisonSummary,
  HistoricalFindingRecord,
  HistoricalSessionRecord,
  LtmExperience,
  ProjectMetadata,
  Severity,
  SourceType,
} from '../types/evotest.ts';

export interface HistoryOverviewPayload {
  dbPath: string;
  stats: {
    totalProjects: number;
    totalSessions: number;
    totalFindings: number;
    totalPatchDecisions: number;
    selfTestRuns: number;
  };
  sessions: HistoricalSessionRecord[];
  selfTestSessions: HistoricalSessionRecord[];
  recentFindings: HistoricalFindingRecord[];
}

export interface HistoryBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  projects: Record<string, unknown>[];
  testingSessions: Record<string, unknown>[];
  historicalFindings: Record<string, unknown>[];
  patchHistory: Record<string, unknown>[];
  rlExperiences: Record<string, unknown>[];
}

export function computeStableProjectKey(project: Pick<ProjectMetadata, 'name' | 'sourceType' | 'repoUrl' | 'targetUrl' | 'stableKey'>): string {
  if (project.stableKey && project.stableKey.trim()) {
    return project.stableKey.trim().toLowerCase().slice(0, 140);
  }
  const basis =
    project.targetUrl?.trim().toLowerCase() ||
    project.repoUrl?.trim().toLowerCase() ||
    `${project.sourceType}:${project.name.trim().toLowerCase()}`;
  const slug = basis
    .replace(/^https?:\/\//, '')
    .replace(/[^a-z0-9._/-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
  const hash = crypto.createHash('sha256').update(basis).digest('hex').slice(0, 8);
  return `${slug || 'project'}-${hash}`;
}

export function computeFindingFingerprint(finding: Pick<Finding, 'agent' | 'filePath' | 'title'>): string {
  const normFile = finding.filePath.trim().toLowerCase().replace(/\\/g, '/');
  const normTitle = finding.title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return crypto
    .createHash('sha256')
    .update(`${finding.agent}|${normFile}|${normTitle}`)
    .digest('hex')
    .slice(0, 20);
}

function tokenizeText(input: string): Set<string> {
  return new Set(
    input
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export class HistoricalMemoryDb {
  private db: DatabaseSync;
  public readonly dbPath: string;

  constructor(customPath?: string) {
    const resolved =
      customPath ||
      process.env.EVOTEST_SQLITE_PATH ||
      path.resolve(process.cwd(), 'data', 'evotest-memory.sqlite');

    this.dbPath = resolved;
    if (resolved !== ':memory:') {
      fs.mkdirSync(path.dirname(resolved), { recursive: true });
    }

    this.db = new DatabaseSync(resolved);
    this.initSchema();
  }

  private initSchema() {
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS projects (
        project_key TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        source_type TEXT NOT NULL,
        repo_url TEXT,
        target_url TEXT,
        languages_json TEXT NOT NULL DEFAULT '[]',
        frameworks_json TEXT NOT NULL DEFAULT '[]',
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS testing_sessions (
        id TEXT PRIMARY KEY,
        project_key TEXT NOT NULL,
        project_name TEXT NOT NULL,
        source_type TEXT NOT NULL,
        target_url TEXT,
        is_self_test INTEGER NOT NULL DEFAULT 0,
        modules_json TEXT NOT NULL DEFAULT '[]',
        model_used TEXT NOT NULL,
        local_ai_used INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        analysis_summary TEXT NOT NULL DEFAULT '',
        findings_count INTEGER NOT NULL DEFAULT 0,
        critical_count INTEGER NOT NULL DEFAULT 0,
        high_count INTEGER NOT NULL DEFAULT 0,
        medium_count INTEGER NOT NULL DEFAULT 0,
        low_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        FOREIGN KEY (project_key) REFERENCES projects(project_key) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS historical_findings (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        project_key TEXT NOT NULL,
        fingerprint TEXT NOT NULL,
        issue_code TEXT NOT NULL,
        agent TEXT NOT NULL,
        title TEXT NOT NULL,
        severity TEXT NOT NULL,
        file_path TEXT NOT NULL,
        start_line INTEGER NOT NULL,
        end_line INTEGER NOT NULL,
        description TEXT NOT NULL,
        evidence TEXT NOT NULL DEFAULT '',
        recommendation TEXT NOT NULL DEFAULT '',
        proposed_code TEXT NOT NULL DEFAULT '',
        verification_status TEXT NOT NULL DEFAULT 'verified',
        patch_status TEXT NOT NULL DEFAULT 'proposed',
        historical_status TEXT NOT NULL DEFAULT 'new',
        previous_finding_id TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES testing_sessions(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_findings_project_fp
        ON historical_findings(project_key, fingerprint);
      CREATE INDEX IF NOT EXISTS idx_findings_session
        ON historical_findings(session_id);

      CREATE TABLE IF NOT EXISTS patch_history (
        id TEXT PRIMARY KEY,
        finding_id TEXT NOT NULL,
        project_key TEXT NOT NULL,
        session_id TEXT NOT NULL,
        fingerprint TEXT NOT NULL,
        action TEXT NOT NULL,
        patch_code TEXT NOT NULL DEFAULT '',
        validation_passed INTEGER NOT NULL DEFAULT 0,
        validation_summary TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rl_experiences (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        agent TEXT NOT NULL,
        issue_category TEXT NOT NULL,
        language TEXT NOT NULL,
        strategy_used TEXT NOT NULL,
        state_signature TEXT NOT NULL,
        action_taken TEXT NOT NULL,
        outcome TEXT NOT NULL,
        reward REAL NOT NULL,
        q_value_before REAL NOT NULL,
        q_value_after REAL NOT NULL,
        summary TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  public close() {
    this.db.close();
  }

  /**
   * Compares incoming findings against stored history for this project key.
   * Identifies new issues, recurring issues, regressions (previously fixed issues returning),
   * semantically similar historical matches, and issues resolved since the previous session.
   */
  public compareWithHistory(
    project: ProjectMetadata,
    findings: Finding[],
    isSelfTest = false
  ): { enrichedFindings: Finding[]; comparison: HistoricalComparisonSummary } {
    const projectKey = computeStableProjectKey(project);

    const prevSession = this.db
      .prepare(
        `SELECT id, created_at FROM testing_sessions
         WHERE project_key = ? AND is_self_test = ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(projectKey, isSelfTest ? 1 : 0) as { id: string; created_at: string } | undefined;

    const priorFindings = this.db
      .prepare(
        `SELECT id, session_id, fingerprint, agent, title, file_path, proposed_code, patch_status, created_at
         FROM historical_findings
         WHERE project_key = ?
         ORDER BY created_at DESC LIMIT 400`
      )
      .all(projectKey) as Array<{
      id: string;
      session_id: string;
      fingerprint: string;
      agent: string;
      title: string;
      file_path: string;
      proposed_code: string;
      patch_status: string;
      created_at: string;
    }>;

    const appliedPatchRows = this.db
      .prepare(
        `SELECT fingerprint, patch_code, created_at
         FROM patch_history
         WHERE project_key = ? AND action IN ('applied', 'approved')
         ORDER BY created_at DESC LIMIT 200`
      )
      .all(projectKey) as Array<{ fingerprint: string; patch_code: string; created_at: string }>;

    const appliedByFp = new Map<string, { patch_code: string; created_at: string }>();
    for (const row of appliedPatchRows) {
      if (!appliedByFp.has(row.fingerprint)) {
        appliedByFp.set(row.fingerprint, row);
      }
    }

    const priorByFp = new Map<string, (typeof priorFindings)[number]>();
    for (const row of priorFindings) {
      if (!priorByFp.has(row.fingerprint)) {
        priorByFp.set(row.fingerprint, row);
      }
    }

    let newCount = 0;
    let recurringCount = 0;
    let regressionCount = 0;
    let similarCount = 0;

    const currentFingerprints = new Set<string>();

    const enrichedFindings = findings.map((f) => {
      const fingerprint = f.fingerprint || computeFindingFingerprint(f);
      currentFingerprints.add(fingerprint);

      const exactPrior = priorByFp.get(fingerprint);
      const priorApplied = appliedByFp.get(fingerprint);

      if (exactPrior && (exactPrior.patch_status === 'applied' || priorApplied)) {
        regressionCount += 1;
        return {
          ...f,
          fingerprint,
          historicalStatus: 'regression' as const,
          previousSessionId: exactPrior.session_id,
          previousFixSnippet: priorApplied?.patch_code || exactPrior.proposed_code || undefined,
          historicalNote: `Regression detected: a previously fixed finding (${exactPrior.title}) in ${exactPrior.file_path} has returned since session ${exactPrior.session_id}.`,
        };
      }

      if (exactPrior) {
        recurringCount += 1;
        return {
          ...f,
          fingerprint,
          historicalStatus: 'recurring' as const,
          previousSessionId: exactPrior.session_id,
          previousFixSnippet: exactPrior.proposed_code || undefined,
          historicalNote: `Recurring issue: also observed on ${new Date(exactPrior.created_at).toLocaleDateString()} in session ${exactPrior.session_id}.`,
        };
      }

      // Semantic / token similarity match within the same project & agent
      const fTokens = tokenizeText(`${f.title} ${f.filePath} ${f.description}`);
      let bestMatch: { row: (typeof priorFindings)[number]; score: number } | null = null;
      for (const candidate of priorFindings) {
        if (candidate.agent !== f.agent) continue;
        const cTokens = tokenizeText(`${candidate.title} ${candidate.file_path}`);
        const score = jaccardSimilarity(fTokens, cTokens);
        if (score >= 0.45 && (!bestMatch || score > bestMatch.score)) {
          bestMatch = { row: candidate, score };
        }
      }

      if (bestMatch) {
        similarCount += 1;
        return {
          ...f,
          fingerprint,
          historicalStatus: 'similar_historical' as const,
          previousSessionId: bestMatch.row.session_id,
          previousFixSnippet: bestMatch.row.proposed_code || undefined,
          historicalNote: `Related to historical finding "${bestMatch.row.title}" in ${bestMatch.row.file_path} (${Math.round(bestMatch.score * 100)}% pattern match).`,
        };
      }

      newCount += 1;
      return {
        ...f,
        fingerprint,
        historicalStatus: 'new' as const,
      };
    });

    // Determine resolved issues compared to the immediately previous session
    const resolvedTitles: string[] = [];
    if (prevSession) {
      const prevSessionFindings = this.db
        .prepare(
          `SELECT fingerprint, title FROM historical_findings WHERE session_id = ?`
        )
        .all(prevSession.id) as Array<{ fingerprint: string; title: string }>;

      for (const prev of prevSessionFindings) {
        if (!currentFingerprints.has(prev.fingerprint)) {
          resolvedTitles.push(prev.title);
        }
      }
    }

    return {
      enrichedFindings,
      comparison: {
        projectKey,
        previousSessionId: prevSession?.id ?? null,
        previousSessionDate: prevSession?.created_at ?? null,
        newCount,
        recurringCount,
        regressionCount,
        similarCount,
        resolvedCount: resolvedTitles.length,
        resolvedTitles: resolvedTitles.slice(0, 15),
      },
    };
  }

  /**
   * Persists a completed verification session and its redacted findings to SQLite.
   */
  public saveSession(params: {
    sessionId: string;
    project: ProjectMetadata;
    findings: Finding[];
    modules: string[];
    modelUsed: string;
    localAiUsed: boolean;
    analysisSummary: string;
    isSelfTest?: boolean;
  }): { projectKey: string } {
    const now = new Date().toISOString();
    const projectKey = computeStableProjectKey(params.project);
    const isSelfTest = params.isSelfTest ? 1 : 0;

    this.db
      .prepare(
        `INSERT INTO projects (project_key, name, source_type, repo_url, target_url, languages_json, frameworks_json, first_seen_at, last_seen_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(project_key) DO UPDATE SET
           name = excluded.name,
           languages_json = excluded.languages_json,
           frameworks_json = excluded.frameworks_json,
           last_seen_at = excluded.last_seen_at`
      )
      .run(
        projectKey,
        params.project.name.slice(0, 160),
        params.project.sourceType,
        params.project.repoUrl ?? null,
        params.project.targetUrl ?? null,
        JSON.stringify(params.project.languages || []),
        JSON.stringify(params.project.frameworks || []),
        now,
        now
      );

    const criticalCount = params.findings.filter((f) => f.severity === 'critical').length;
    const highCount = params.findings.filter((f) => f.severity === 'high').length;
    const mediumCount = params.findings.filter((f) => f.severity === 'medium').length;
    const lowCount = params.findings.filter((f) => f.severity === 'low' || f.severity === 'info').length;

    this.db
      .prepare(
        `INSERT OR REPLACE INTO testing_sessions (
          id, project_key, project_name, source_type, target_url, is_self_test,
          modules_json, model_used, local_ai_used, status, analysis_summary,
          findings_count, critical_count, high_count, medium_count, low_count, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.sessionId,
        projectKey,
        params.project.name.slice(0, 160),
        params.project.sourceType,
        params.project.targetUrl ?? null,
        isSelfTest,
        JSON.stringify(params.modules),
        params.modelUsed,
        params.localAiUsed ? 1 : 0,
        'completed',
        redactSecrets(params.analysisSummary || '').slice(0, 4000),
        params.findings.length,
        criticalCount,
        highCount,
        mediumCount,
        lowCount,
        now
      );

    const insertFinding = this.db.prepare(
      `INSERT OR REPLACE INTO historical_findings (
        id, session_id, project_key, fingerprint, issue_code, agent, title, severity,
        file_path, start_line, end_line, description, evidence, recommendation,
        proposed_code, verification_status, patch_status, historical_status, previous_finding_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const f of params.findings) {
      const fp = f.fingerprint || computeFindingFingerprint(f);
      insertFinding.run(
        f.id,
        params.sessionId,
        projectKey,
        fp,
        f.issueCode,
        f.agent,
        redactSecrets(f.title).slice(0, 240),
        f.severity,
        f.filePath.slice(0, 280),
        f.startLine,
        f.endLine,
        redactSecrets(f.description).slice(0, 3000),
        redactSecrets(f.evidence || '').slice(0, 4000),
        redactSecrets(f.recommendation || '').slice(0, 2500),
        redactSecrets(f.editedCode ?? f.proposedCode ?? '').slice(0, 10000),
        f.verificationStatus,
        f.patchStatus,
        f.historicalStatus || 'new',
        f.previousSessionId ?? null,
        now
      );
    }

    return { projectKey };
  }

  public recordPatchDecision(params: {
    findingId: string;
    project: ProjectMetadata;
    sessionId: string;
    finding: Finding;
    action: 'applied' | 'approved' | 'rejected' | 'rolled_back';
    patchCode?: string;
    validationPassed: boolean;
    validationSummary: string;
  }) {
    const projectKey = computeStableProjectKey(params.project);
    const fp = params.finding.fingerprint || computeFindingFingerprint(params.finding);
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO patch_history (
          id, finding_id, project_key, session_id, fingerprint, action, patch_code, validation_passed, validation_summary, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        `patch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        params.findingId,
        projectKey,
        params.sessionId,
        fp,
        params.action,
        redactSecrets(params.patchCode || params.finding.proposedCode || '').slice(0, 10000),
        params.validationPassed ? 1 : 0,
        params.validationSummary.slice(0, 1000),
        now
      );

    this.db
      .prepare(`UPDATE historical_findings SET patch_status = ? WHERE id = ?`)
      .run(params.action, params.findingId);
  }

  public saveRlExperience(exp: LtmExperience) {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO rl_experiences (
          id, session_id, agent, issue_category, language, strategy_used,
          state_signature, action_taken, outcome, reward, q_value_before, q_value_after, summary, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        exp.id,
        exp.sessionId,
        exp.agent,
        exp.issueCategory,
        exp.language,
        exp.strategyUsed,
        exp.stateSignature,
        exp.actionTaken,
        exp.outcome,
        exp.reward,
        exp.qValueBefore,
        exp.qValueAfter,
        redactSecrets(exp.summary).slice(0, 1000),
        exp.createdAt
      );
  }

  public listRlExperiences(limit = 200): LtmExperience[] {
    const rows = this.db
      .prepare(`SELECT * FROM rl_experiences ORDER BY created_at DESC LIMIT ?`)
      .all(limit) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: String(r.id),
      sessionId: String(r.session_id),
      agent: String(r.agent) as AgentType,
      issueCategory: String(r.issue_category),
      language: String(r.language),
      strategyUsed: String(r.strategy_used),
      stateSignature: String(r.state_signature),
      actionTaken: String(r.action_taken),
      outcome: String(r.outcome) as LtmExperience['outcome'],
      reward: Number(r.reward),
      qValueBefore: Number(r.q_value_before),
      qValueAfter: Number(r.q_value_after),
      summary: String(r.summary),
      createdAt: String(r.created_at),
    }));
  }

  private mapSessionRow(r: Record<string, unknown>): HistoricalSessionRecord {
    let modules: string[] = [];
    try {
      modules = JSON.parse(String(r.modules_json || '[]'));
    } catch {
      modules = [];
    }
    return {
      id: String(r.id),
      projectKey: String(r.project_key),
      projectName: String(r.project_name),
      sourceType: String(r.source_type) as SourceType,
      targetUrl: r.target_url ? String(r.target_url) : null,
      isSelfTest: Number(r.is_self_test) === 1,
      modules,
      modelUsed: String(r.model_used),
      localAiUsed: Number(r.local_ai_used) === 1,
      status: String(r.status),
      analysisSummary: String(r.analysis_summary || ''),
      findingsCount: Number(r.findings_count || 0),
      criticalCount: Number(r.critical_count || 0),
      highCount: Number(r.high_count || 0),
      mediumCount: Number(r.medium_count || 0),
      lowCount: Number(r.low_count || 0),
      createdAt: String(r.created_at),
    };
  }

  private mapFindingRow(r: Record<string, unknown>): HistoricalFindingRecord {
    return {
      id: String(r.id),
      sessionId: String(r.session_id),
      projectKey: String(r.project_key),
      fingerprint: String(r.fingerprint),
      issueCode: String(r.issue_code),
      agent: String(r.agent) as AgentType,
      title: String(r.title),
      severity: String(r.severity) as Severity,
      filePath: String(r.file_path),
      startLine: Number(r.start_line),
      endLine: Number(r.end_line),
      description: String(r.description),
      recommendation: String(r.recommendation || ''),
      proposedCode: String(r.proposed_code || ''),
      verificationStatus: String(r.verification_status || 'verified'),
      patchStatus: String(r.patch_status || 'proposed'),
      historicalStatus: String(r.historical_status || 'new'),
      createdAt: String(r.created_at),
    };
  }

  public getOverview(limit = 40): HistoryOverviewPayload {
    const projectCount = Number(
      (this.db.prepare(`SELECT COUNT(*) AS c FROM projects`).get() as { c: number }).c
    );
    const sessionCount = Number(
      (this.db.prepare(`SELECT COUNT(*) AS c FROM testing_sessions WHERE is_self_test = 0`).get() as { c: number }).c
    );
    const selfTestCount = Number(
      (this.db.prepare(`SELECT COUNT(*) AS c FROM testing_sessions WHERE is_self_test = 1`).get() as { c: number }).c
    );
    const findingCount = Number(
      (this.db.prepare(`SELECT COUNT(*) AS c FROM historical_findings`).get() as { c: number }).c
    );
    const patchCount = Number(
      (this.db.prepare(`SELECT COUNT(*) AS c FROM patch_history`).get() as { c: number }).c
    );

    const sessions = (
      this.db
        .prepare(`SELECT * FROM testing_sessions WHERE is_self_test = 0 ORDER BY created_at DESC LIMIT ?`)
        .all(limit) as Array<Record<string, unknown>>
    ).map((r) => this.mapSessionRow(r));

    const selfTestSessions = (
      this.db
        .prepare(`SELECT * FROM testing_sessions WHERE is_self_test = 1 ORDER BY created_at DESC LIMIT 20`)
        .all() as Array<Record<string, unknown>>
    ).map((r) => this.mapSessionRow(r));

    const recentFindings = (
      this.db
        .prepare(
          `SELECT hf.* FROM historical_findings hf
           INNER JOIN testing_sessions ts ON ts.id = hf.session_id
           WHERE ts.is_self_test = 0
           ORDER BY hf.created_at DESC LIMIT 60`
        )
        .all() as Array<Record<string, unknown>>
    ).map((r) => this.mapFindingRow(r));

    return {
      dbPath: this.dbPath,
      stats: {
        totalProjects: projectCount,
        totalSessions: sessionCount,
        totalFindings: findingCount,
        totalPatchDecisions: patchCount,
        selfTestRuns: selfTestCount,
      },
      sessions,
      selfTestSessions,
      recentFindings,
    };
  }

  public searchFindings(params: {
    query?: string;
    projectKey?: string;
    agent?: string;
    limit?: number;
  }): HistoricalFindingRecord[] {
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);
    const clauses: string[] = ['ts.is_self_test = 0'];
    const args: Array<string | number> = [];

    if (params.projectKey?.trim()) {
      clauses.push('hf.project_key = ?');
      args.push(params.projectKey.trim());
    }
    if (params.agent && ['security', 'green', 'qa'].includes(params.agent)) {
      clauses.push('hf.agent = ?');
      args.push(params.agent);
    }
    if (params.query?.trim()) {
      const like = `%${params.query.trim().toLowerCase()}%`;
      clauses.push(
        '(LOWER(hf.title) LIKE ? OR LOWER(hf.file_path) LIKE ? OR LOWER(hf.description) LIKE ? OR LOWER(hf.issue_code) LIKE ?)'
      );
      args.push(like, like, like, like);
    }

    const sql = `
      SELECT hf.* FROM historical_findings hf
      INNER JOIN testing_sessions ts ON ts.id = hf.session_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY hf.created_at DESC
      LIMIT ?
    `;
    args.push(limit);

    const rows = this.db.prepare(sql).all(...args) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapFindingRow(r));
  }

  public deleteSession(sessionId: string): boolean {
    const result = this.db.prepare(`DELETE FROM testing_sessions WHERE id = ?`).run(sessionId);
    this.db.prepare(`DELETE FROM patch_history WHERE session_id = ?`).run(sessionId);
    return Number(result.changes) > 0;
  }

  public pruneOlderThanDays(days: number): number {
    const safeDays = Math.max(1, Math.min(3650, Math.floor(days)));
    const cutoff = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000).toISOString();
    const res = this.db
      .prepare(`DELETE FROM testing_sessions WHERE created_at < ?`)
      .run(cutoff);
    return Number(res.changes);
  }

  public exportBackup(): HistoryBackupPayload {
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      projects: this.db.prepare(`SELECT * FROM projects`).all() as Record<string, unknown>[],
      testingSessions: this.db.prepare(`SELECT * FROM testing_sessions`).all() as Record<string, unknown>[],
      historicalFindings: this.db.prepare(`SELECT * FROM historical_findings`).all() as Record<string, unknown>[],
      patchHistory: this.db.prepare(`SELECT * FROM patch_history`).all() as Record<string, unknown>[],
      rlExperiences: this.db.prepare(`SELECT * FROM rl_experiences`).all() as Record<string, unknown>[],
    };
  }

  public restoreBackup(payload: Partial<HistoryBackupPayload>): {
    projectsRestored: number;
    sessionsRestored: number;
    findingsRestored: number;
  } {
    if (!payload || payload.schemaVersion !== 1) {
      throw new Error('Unsupported or invalid EvoTest history backup format.');
    }

    let projectsRestored = 0;
    let sessionsRestored = 0;
    let findingsRestored = 0;

    const insertProj = this.db.prepare(
      `INSERT OR REPLACE INTO projects (project_key, name, source_type, repo_url, target_url, languages_json, frameworks_json, first_seen_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const p of payload.projects || []) {
      if (!p.project_key || !p.name) continue;
      insertProj.run(
        String(p.project_key),
        String(p.name),
        String(p.source_type || 'upload'),
        p.repo_url ? String(p.repo_url) : null,
        p.target_url ? String(p.target_url) : null,
        String(p.languages_json || '[]'),
        String(p.frameworks_json || '[]'),
        String(p.first_seen_at || new Date().toISOString()),
        String(p.last_seen_at || new Date().toISOString())
      );
      projectsRestored += 1;
    }

    const insertSess = this.db.prepare(
      `INSERT OR REPLACE INTO testing_sessions (
        id, project_key, project_name, source_type, target_url, is_self_test,
        modules_json, model_used, local_ai_used, status, analysis_summary,
        findings_count, critical_count, high_count, medium_count, low_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const s of payload.testingSessions || []) {
      if (!s.id || !s.project_key) continue;
      insertSess.run(
        String(s.id),
        String(s.project_key),
        String(s.project_name || 'Restored Project'),
        String(s.source_type || 'upload'),
        s.target_url ? String(s.target_url) : null,
        Number(s.is_self_test || 0),
        String(s.modules_json || '[]'),
        String(s.model_used || 'static'),
        Number(s.local_ai_used || 0),
        String(s.status || 'completed'),
        String(s.analysis_summary || ''),
        Number(s.findings_count || 0),
        Number(s.critical_count || 0),
        Number(s.high_count || 0),
        Number(s.medium_count || 0),
        Number(s.low_count || 0),
        String(s.created_at || new Date().toISOString())
      );
      sessionsRestored += 1;
    }

    const insertFinding = this.db.prepare(
      `INSERT OR REPLACE INTO historical_findings (
        id, session_id, project_key, fingerprint, issue_code, agent, title, severity,
        file_path, start_line, end_line, description, evidence, recommendation,
        proposed_code, verification_status, patch_status, historical_status, previous_finding_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const f of payload.historicalFindings || []) {
      if (!f.id || !f.session_id || !f.project_key) continue;
      insertFinding.run(
        String(f.id),
        String(f.session_id),
        String(f.project_key),
        String(f.fingerprint || 'unknown'),
        String(f.issue_code || 'HIST-1'),
        String(f.agent || 'security'),
        String(f.title || 'Historical finding'),
        String(f.severity || 'medium'),
        String(f.file_path || 'unknown'),
        Number(f.start_line || 1),
        Number(f.end_line || 1),
        String(f.description || ''),
        String(f.evidence || ''),
        String(f.recommendation || ''),
        String(f.proposed_code || ''),
        String(f.verification_status || 'verified'),
        String(f.patch_status || 'proposed'),
        String(f.historical_status || 'new'),
        f.previous_finding_id ? String(f.previous_finding_id) : null,
        String(f.created_at || new Date().toISOString())
      );
      findingsRestored += 1;
    }

    return { projectsRestored, sessionsRestored, findingsRestored };
  }
}

let sharedDb: HistoricalMemoryDb | null = null;

export function getHistoricalMemoryDb(): HistoricalMemoryDb {
  if (!sharedDb) {
    sharedDb = new HistoricalMemoryDb();
  }
  return sharedDb;
}
