export type AgentType = 'security' | 'green' | 'qa';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type VerificationStatus = 'verified' | 'needs_review' | 'conflict_resolved' | 'suspected';

export type PatchStatus = 'proposed' | 'approved' | 'rejected' | 'applied' | 'rolled_back';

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

export type SourceType = 'upload' | 'github' | 'sample';

export type SupportedModel = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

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
  sourceType: SourceType;
  repoUrl?: string;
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
  source?: 'static+ai' | 'ai' | 'static';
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

