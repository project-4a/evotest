export type AgentType = 'security' | 'green' | 'qa';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type VerificationStatus =
  | 'verified'
  | 'needs_review'
  | 'conflict_resolved'
  | 'suspected'
  | 'potential'
  | 'false_positive';

export type PatchStatus = 'proposed' | 'approved' | 'rejected' | 'applied' | 'rolled_back';

export type HistoricalMatchStatus = 'new' | 'recurring' | 'regression' | 'similar_historical';

export type WorkspaceSection =
  | 'overview'
  | 'projects'
  | 'runs'
  | 'findings'
  | 'security'
  | 'green'
  | 'qa'
  | 'memory'
  | 'reports'
  | 'settings';

export type SourceType = 'upload' | 'github' | 'sample' | 'url' | 'self-test';

export type SupportedModel = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export interface ProjectFile {
  id: string;
  path: string;
  language: string;
  content: string;
  originalContent: string;
  lineCount: number;
}

export interface ProjectMetadata {
  name: string;
  stableKey?: string;
  sourceType: SourceType;
  repoUrl?: string;
  targetUrl?: string;
  branch: string;
  languages: string[];
  frameworks: string[];
  entryPoints: string[];
  fileCount: number;
  totalLines: number;
  importedAt: string;
}

export interface LanguageStat {
  key: string;
  name: string;
  files: number;
  lines: number;
  bytes: number;
  percentage: number;
  color: string;
}

export interface Finding {
  id: string;
  issueCode: string;
  agent: AgentType;
  title: string;
  severity: Severity;
  filePath: string;
  startLine: number;
  endLine: number;
  description: string;
  evidence: string;
  impact: string;
  recommendation: string;
  originalSnippet: string;
  proposedCode: string;
  editedCode?: string;
  verificationStatus: VerificationStatus;
  patchStatus: PatchStatus;
  reproductionSteps?: string;
  expectedResult?: string;
  actualResult?: string;
  resourceImpact?: string;
  orchestratorNotes?: string;
  validationNotes?: string;
  strategyUsed?: string;
  source?: 'static+ai' | 'ai' | 'static' | 'url-audit';
  fingerprint?: string;
  historicalStatus?: HistoricalMatchStatus;
  historicalNote?: string;
  previousFixSnippet?: string;
  previousSessionId?: string;
}

export interface ConflictResolution {
  id: string;
  filePath: string;
  lineRange: string;
  agentsInvolved: AgentType[];
  summary: string;
  resolution: string;
  winningPriority: AgentType;
}

export interface AgentProgress {
  agent: AgentType | 'orchestrator';
  label: string;
  status: 'waiting' | 'running' | 'completed' | 'failed' | 'skipped';
  message: string;
  findingsCount: number;
  strategyUsed?: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

export interface StmChunk {
  id: string;
  filePath: string;
  language: string;
  startLine: number;
  endLine: number;
  content: string;
  tokenCount: number;
}

export interface StmRetrievalLog {
  id: string;
  agent: AgentType | 'orchestrator';
  query: string;
  timestamp: string;
  results: {
    chunkId: string;
    filePath: string;
    startLine: number;
    endLine: number;
    score: number;
  }[];
}

export type RlOutcome = 'approved_pass' | 'approved_fail' | 'rejected' | 'rolled_back';

export interface LtmExperience {
  id: string;
  sessionId: string;
  agent: AgentType;
  issueCategory: string;
  language: string;
  strategyUsed: string;
  stateSignature: string;
  actionTaken: string;
  outcome: RlOutcome;
  reward: number;
  qValueBefore: number;
  qValueAfter: number;
  summary: string;
  createdAt: string;
}

export interface LtmPolicyEntry {
  key: string;
  agent: AgentType;
  language: string;
  strategy: string;
  qValue: number;
  trials: number;
  successRate: number;
  lastReward: number;
}

export interface CloudSessionSummary {
  id: string;
  projectName: string;
  sourceType: SourceType;
  repoUrl?: string;
  branch: string;
  languages: string[];
  frameworks: string[];
  fileCount: number;
  analysisSummary?: string;
  status: 'idle' | 'running' | 'completed' | 'failed' | 'archived';
  modelUsed: string;
  findingsCount: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  appliedPatchesCount: number;
  conflictsResolvedCount: number;
  conflicts?: ConflictResolution[];
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  defaultModel: SupportedModel;
}

export interface ValidationResult {
  passed: boolean;
  resolvedOriginalIssue: boolean;
  regressionsFound: number;
  syntaxBalanced: boolean;
  summary: string;
  details: string[];
}

export type MemoryBackendMode = 'default_firebase' | 'custom_firebase' | 'company_api';

export interface CustomFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  firestoreDatabaseId?: string;
}

export interface CompanyDbConfig {
  baseUrl: string;
  workspaceId: string;
  apiToken?: string;
  persistTokenLocally?: boolean;
}

export interface MemoryBackendConfig {
  mode: MemoryBackendMode;
  customFirebase?: CustomFirebaseConfig;
  companyDb?: CompanyDbConfig;
}

export interface ZeroCostConfig {
  allowPaidServices: boolean;
  allowPaidAi: boolean;
  allowPaidHosting: boolean;
  allowAutomaticUpgrades: boolean;
}

export interface LocalAiStatus {
  available: boolean;
  provider: 'ollama' | 'deterministic-local' | 'disabled';
  model: string;
  endpoint: string | null;
  detail: string;
}

export interface HistoricalComparisonSummary {
  projectKey: string;
  previousSessionId: string | null;
  previousSessionDate: string | null;
  newCount: number;
  recurringCount: number;
  regressionCount: number;
  similarCount: number;
  resolvedCount: number;
  resolvedTitles: string[];
}

export interface HistoricalSessionRecord {
  id: string;
  projectKey: string;
  projectName: string;
  sourceType: SourceType;
  targetUrl?: string | null;
  isSelfTest: boolean;
  modules: string[];
  modelUsed: string;
  localAiUsed: boolean;
  status: string;
  analysisSummary: string;
  findingsCount: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  createdAt: string;
}

export interface HistoricalFindingRecord {
  id: string;
  sessionId: string;
  projectKey: string;
  fingerprint: string;
  issueCode: string;
  agent: AgentType;
  title: string;
  severity: Severity;
  filePath: string;
  startLine: number;
  endLine: number;
  description: string;
  recommendation: string;
  proposedCode: string;
  verificationStatus: string;
  patchStatus: string;
  historicalStatus: string;
  createdAt: string;
}

export interface UrlScanTelemetry {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  durationMs: number;
  bytesRead: number;
  redirectCount: number;
  httpsEnforced: boolean;
  compression: string | null;
  securityHeadersPresent: string[];
  securityHeadersMissing: string[];
}

export interface SelfTestCheckItem {
  id: string;
  module: 'security' | 'performance' | 'qa';
  name: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  evidence?: string;
}

export interface SelfTestReport {
  id: string;
  ranAt: string;
  durationMs: number;
  filesScanned: number;
  totalLinesScanned: number;
  disclaimer: string;
  summary: {
    passed: number;
    warnings: number;
    failed: number;
    securityFindings: number;
    performanceFindings: number;
    qaFindings: number;
  };
  metrics: {
    heapUsedMb: number;
    largestSourceFileKb: number;
    avgFileLines: number;
  };
  checks: SelfTestCheckItem[];
  findings: Finding[];
}

