import type {
  CloudSessionSummary,
  CompanyDbConfig,
  ConflictResolution,
  CustomFirebaseConfig,
  Finding,
  LtmExperience,
  MemoryBackendConfig,
  ProjectFile,
  ProjectMetadata,
  SupportedModel,
} from '../types/evotest';

const STORAGE_KEY = 'evotest_memory_backend_v1';
const SESSION_TOKEN_KEY = 'evotest_company_db_token_session_v1';
const LOCAL_TOKEN_KEY = 'evotest_company_db_token_local_v1';

const REQUIRED_FIREBASE_KEYS: Array<keyof CustomFirebaseConfig> = [
  'apiKey',
  'authDomain',
  'projectId',
  'appId',
];

const OPTIONAL_FIREBASE_KEYS: Array<keyof CustomFirebaseConfig> = [
  'storageBucket',
  'messagingSenderId',
  'firestoreDatabaseId',
];

export function validateCustomFirebaseConfig(
  cfg: Partial<CustomFirebaseConfig>
): { ok: true; config: CustomFirebaseConfig } | { ok: false; error: string } {
  const projectId = String(cfg.projectId ?? '').trim();
  const inferredAuthDomain =
    String(cfg.authDomain ?? '').trim() || (projectId ? `${projectId}.firebaseapp.com` : '');

  const cleaned: CustomFirebaseConfig = {
    apiKey: String(cfg.apiKey ?? '').trim(),
    authDomain: inferredAuthDomain,
    projectId,
    appId: String(cfg.appId ?? '').trim(),
  };

  const missing = REQUIRED_FIREBASE_KEYS.filter((k) => !cleaned[k]);
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Missing required Firebase field(s): ${missing.join(', ')}.`,
    };
  }

  if (!/^[a-z0-9-]+$/i.test(cleaned.projectId)) {
    return {
      ok: false,
      error: 'Firebase projectId should contain only letters, numbers, and hyphens.',
    };
  }

  if (cfg.storageBucket?.trim()) cleaned.storageBucket = cfg.storageBucket.trim();
  if (cfg.messagingSenderId?.trim()) cleaned.messagingSenderId = cfg.messagingSenderId.trim();
  if (cfg.firestoreDatabaseId?.trim()) cleaned.firestoreDatabaseId = cfg.firestoreDatabaseId.trim();

  return { ok: true, config: cleaned };
}

/**
 * Parses KEY=VALUE lines from .env files safely without eval.
 */
function parseEnvPairs(raw: string): Record<string, string> {
  const pairs: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim().replace(/^export\s+/i, '');
    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1).trim();
    }
    if (key && value) {
      pairs[key.toUpperCase()] = value;
    }
  }
  return pairs;
}

function findEnvValue(env: Record<string, string>, suffixes: string[]): string {
  for (const suffix of suffixes) {
    const upper = suffix.toUpperCase();
    if (env[upper]) return env[upper];
    for (const [k, v] of Object.entries(env)) {
      if (k.endsWith(`_${upper}`) || k === upper) {
        return v;
      }
    }
  }
  return '';
}

/**
 * Safely parses strict JSON, Firebase Console JS object snippets, or .env Firebase variables
 * without using eval or Function.
 */
export function parseFirebaseConfigInput(
  raw: string
): { ok: true; config: CustomFirebaseConfig } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste a Firebase config snippet, JSON, or .env block first.' };
  }

  // 1. Direct strict JSON parsing (including evotest-memory.json wrapper)
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const target =
        parsed.customFirebase && typeof parsed.customFirebase === 'object'
          ? (parsed.customFirebase as Record<string, unknown>)
          : parsed;
      return validateCustomFirebaseConfig({
        apiKey: typeof target.apiKey === 'string' ? target.apiKey : '',
        authDomain: typeof target.authDomain === 'string' ? target.authDomain : '',
        projectId: typeof target.projectId === 'string' ? target.projectId : '',
        appId: typeof target.appId === 'string' ? target.appId : '',
        storageBucket: typeof target.storageBucket === 'string' ? target.storageBucket : undefined,
        messagingSenderId:
          typeof target.messagingSenderId === 'string' ? target.messagingSenderId : undefined,
        firestoreDatabaseId:
          typeof target.firestoreDatabaseId === 'string'
            ? target.firestoreDatabaseId
            : typeof target.databaseId === 'string'
              ? target.databaseId
              : undefined,
      });
    }
  } catch {
    // Fall through to JS snippet or .env extraction
  }

  // 2. .env format (FIREBASE_API_KEY, VITE_FIREBASE_PROJECT_ID, NEXT_PUBLIC_FIREBASE_APP_ID, etc.)
  const env = parseEnvPairs(trimmed);
  if (Object.keys(env).length > 0) {
    const envApiKey = findEnvValue(env, ['FIREBASE_API_KEY', 'FB_API_KEY']);
    const envProjectId = findEnvValue(env, ['FIREBASE_PROJECT_ID', 'FB_PROJECT_ID']);
    const envAuthDomain = findEnvValue(env, ['FIREBASE_AUTH_DOMAIN', 'FB_AUTH_DOMAIN']);
    const envAppId = findEnvValue(env, ['FIREBASE_APP_ID', 'FB_APP_ID']);
    const envDbId = findEnvValue(env, [
      'FIREBASE_DATABASE_ID',
      'FIRESTORE_DATABASE_ID',
      'FIREBASE_FIRESTORE_DATABASE_ID',
    ]);
    if (envApiKey || envProjectId || envAppId) {
      return validateCustomFirebaseConfig({
        apiKey: envApiKey,
        authDomain: envAuthDomain,
        projectId: envProjectId,
        appId: envAppId,
        firestoreDatabaseId: envDbId || undefined,
      });
    }
  }

  // 3. JS object literal snippet copied from Firebase Console
  const allKeys = [...REQUIRED_FIREBASE_KEYS, ...OPTIONAL_FIREBASE_KEYS, 'databaseId'];
  const extracted: Record<string, string> = {};

  for (const key of allKeys) {
    const pattern = new RegExp(
      `["']?${key}["']?\\s*:\\s*(?:"([^"\\r\\n]+)"|'([^'\\r\\n]+)')`,
      'i'
    );
    const match = trimmed.match(pattern);
    if (match) {
      extracted[key] = (match[1] ?? match[2] ?? '').trim();
    }
  }

  return validateCustomFirebaseConfig({
    apiKey: extracted.apiKey,
    authDomain: extracted.authDomain,
    projectId: extracted.projectId,
    appId: extracted.appId,
    storageBucket: extracted.storageBucket,
    messagingSenderId: extracted.messagingSenderId,
    firestoreDatabaseId: extracted.firestoreDatabaseId || extracted.databaseId,
  });
}

/**
 * Validates Company Database API endpoint URL.
 * Requires HTTPS in production; allows HTTP strictly for localhost / 127.0.0.1 development.
 */
export function validateCompanyApiUrl(
  rawUrl: string
): { ok: true; normalizedUrl: string; hostname: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter your company memory API URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid URL (e.g. https://memory.company.com/api).' };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      error: 'Do not embed credentials in the URL. Use the Bearer token field instead.',
    };
  }

  const isLocalhost =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '[::1]';

  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalhost)) {
    return {
      ok: false,
      error: 'Company database endpoints must use HTTPS (HTTP is only permitted for localhost).',
    };
  }

  const normalizedUrl = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  return { ok: true, normalizedUrl, hostname: parsed.hostname };
}

export type SmartDetectResult =
  | {
      ok: true;
      kind: 'custom_firebase';
      label: string;
      detail: string;
      config: CustomFirebaseConfig;
    }
  | {
      ok: true;
      kind: 'company_api';
      label: string;
      detail: string;
      config: CompanyDbConfig;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Auto-detects ANY pasted or dropped configuration:
 * - EvoTest team invite link (#connect=...)
 * - EvoTest exported JSON file (evotest-memory.json)
 * - Firebase Console JS snippet, JSON, or .env
 * - Company Memory API URL or .env (EVOTEST_DB_URL / MEMORY_API_URL + optional token)
 */
export function smartDetectMemoryInput(raw: string): SmartDetectResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste a Firebase snippet, .env file, or company API URL.' };
  }

  // 1. EvoTest Team Invite Link (#connect=...)
  const hashIdx = trimmed.indexOf('#connect=');
  if (hashIdx !== -1) {
    const fromHash = parseTeamInviteHash(trimmed.slice(hashIdx));
    if (fromHash) {
      if (fromHash.mode === 'custom_firebase' && fromHash.customFirebase) {
        return {
          ok: true,
          kind: 'custom_firebase',
          label: `Firebase · ${fromHash.customFirebase.projectId}`,
          detail: `Team invite link (${fromHash.customFirebase.authDomain})`,
          config: fromHash.customFirebase,
        };
      }
      if (fromHash.mode === 'company_api' && fromHash.companyDb) {
        const urlCheck = validateCompanyApiUrl(fromHash.companyDb.baseUrl);
        return {
          ok: true,
          kind: 'company_api',
          label: `Company DB · ${urlCheck.ok ? urlCheck.hostname : fromHash.companyDb.baseUrl}`,
          detail: `Team invite link (workspace: ${fromHash.companyDb.workspaceId || 'default'})`,
          config: fromHash.companyDb,
        };
      }
    }
  }

  // 2. JSON object (either exported evotest-memory.json, company API JSON, or Firebase JSON)
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      if (parsed.mode === 'company_api' && parsed.companyDb && typeof parsed.companyDb === 'object') {
        const c = parsed.companyDb as Record<string, unknown>;
        const urlCheck = validateCompanyApiUrl(String(c.baseUrl ?? ''));
        if (!urlCheck.ok) return { ok: false, error: urlCheck.error };
        const workspaceId = String(c.workspaceId || 'default').trim() || 'default';
        return {
          ok: true,
          kind: 'company_api',
          label: `Company DB · ${urlCheck.hostname}`,
          detail: `Workspace: ${workspaceId}`,
          config: {
            baseUrl: urlCheck.normalizedUrl,
            workspaceId,
            apiToken: typeof c.apiToken === 'string' && c.apiToken.trim() ? c.apiToken.trim() : undefined,
          },
        };
      }

      if (typeof parsed.baseUrl === 'string' && !parsed.apiKey && !parsed.projectId) {
        const urlCheck = validateCompanyApiUrl(parsed.baseUrl);
        if (!urlCheck.ok) return { ok: false, error: urlCheck.error };
        const workspaceId = String(parsed.workspaceId || 'default').trim() || 'default';
        return {
          ok: true,
          kind: 'company_api',
          label: `Company DB · ${urlCheck.hostname}`,
          detail: `Workspace: ${workspaceId}`,
          config: {
            baseUrl: urlCheck.normalizedUrl,
            workspaceId,
            apiToken:
              typeof parsed.apiToken === 'string' && parsed.apiToken.trim()
                ? parsed.apiToken.trim()
                : undefined,
          },
        };
      }
    }
  } catch {
    // Not raw JSON, continue
  }

  // 3. Single bare URL (Company Memory API)
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    const urlCheck = validateCompanyApiUrl(trimmed);
    if (!urlCheck.ok) {
      return { ok: false, error: urlCheck.error };
    }
    return {
      ok: true,
      kind: 'company_api',
      label: `Company DB · ${urlCheck.hostname}`,
      detail: urlCheck.normalizedUrl,
      config: {
        baseUrl: urlCheck.normalizedUrl,
        workspaceId: 'default',
      },
    };
  }

  // 4. .env block for Company Memory API
  const env = parseEnvPairs(trimmed);
  const envCompanyUrl = findEnvValue(env, [
    'EVOTEST_DB_URL',
    'EVOTEST_MEMORY_URL',
    'COMPANY_DB_URL',
    'MEMORY_API_URL',
  ]);
  if (envCompanyUrl) {
    const urlCheck = validateCompanyApiUrl(envCompanyUrl);
    if (!urlCheck.ok) return { ok: false, error: urlCheck.error };
    const workspaceId =
      findEnvValue(env, ['EVOTEST_WORKSPACE', 'EVOTEST_WORKSPACE_ID', 'WORKSPACE_ID']) || 'default';
    const apiToken =
      findEnvValue(env, ['EVOTEST_API_TOKEN', 'EVOTEST_DB_TOKEN', 'MEMORY_API_TOKEN']) || undefined;
    return {
      ok: true,
      kind: 'company_api',
      label: `Company DB · ${urlCheck.hostname}`,
      detail: apiToken
        ? `Workspace: ${workspaceId} · Bearer token detected`
        : `Workspace: ${workspaceId}`,
      config: {
        baseUrl: urlCheck.normalizedUrl,
        workspaceId,
        apiToken,
      },
    };
  }

  // 5. Firebase (JSON, Console snippet, or .env)
  const fb = parseFirebaseConfigInput(trimmed);
  if (fb.ok) {
    return {
      ok: true,
      kind: 'custom_firebase',
      label: `Firebase · ${fb.config.projectId}`,
      detail: fb.config.firestoreDatabaseId
        ? `${fb.config.authDomain} · DB: ${fb.config.firestoreDatabaseId}`
        : fb.config.authDomain,
      config: fb.config,
    };
  }

  return {
    ok: false,
    error:
      'Could not recognize that config yet. Paste a Firebase config snippet, a .env file, or an HTTPS company API URL.',
  };
}

function encodeBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 ? '='.repeat(4 - (normalized.length % 4)) : '';
  const binary = atob(normalized + pad);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Generates a 1-click team setup link using a URL hash (#connect=...).
 * Never includes secret Bearer API tokens.
 */
export function createTeamInviteLink(
  config: MemoryBackendConfig,
  originUrl: string
): string | null {
  if (config.mode === 'custom_firebase' && config.customFirebase) {
    const payload: MemoryBackendConfig = {
      mode: 'custom_firebase',
      customFirebase: config.customFirebase,
    };
    const base = originUrl.split('#')[0];
    return `${base}#connect=${encodeBase64Url(JSON.stringify(payload))}`;
  }
  if (config.mode === 'company_api' && config.companyDb) {
    const payload: MemoryBackendConfig = {
      mode: 'company_api',
      companyDb: {
        baseUrl: config.companyDb.baseUrl,
        workspaceId: config.companyDb.workspaceId || 'default',
        // Explicitly omit apiToken so secrets are never leaked in URLs
      },
    };
    const base = originUrl.split('#')[0];
    return `${base}#connect=${encodeBase64Url(JSON.stringify(payload))}`;
  }
  return null;
}

export function parseTeamInviteHash(hash: string): MemoryBackendConfig | null {
  if (!hash || !hash.startsWith('#connect=')) return null;
  try {
    const raw = decodeBase64Url(hash.slice('#connect='.length));
    const parsed = JSON.parse(raw) as MemoryBackendConfig;
    if (parsed.mode === 'custom_firebase' && parsed.customFirebase) {
      const check = validateCustomFirebaseConfig(parsed.customFirebase);
      if (check.ok) {
        return { mode: 'custom_firebase', customFirebase: check.config };
      }
    }
    if (parsed.mode === 'company_api' && parsed.companyDb) {
      const urlCheck = validateCompanyApiUrl(parsed.companyDb.baseUrl);
      if (urlCheck.ok) {
        return {
          mode: 'company_api',
          companyDb: {
            baseUrl: urlCheck.normalizedUrl,
            workspaceId: String(parsed.companyDb.workspaceId || 'default').slice(0, 80),
          },
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getMemoryBackendLabel(
  config: MemoryBackendConfig,
  defaultProjectId: string
): { title: string; subtitle: string; shortLabel: string } {
  if (config.mode === 'custom_firebase' && config.customFirebase?.projectId) {
    return {
      title: 'Own Firebase Project',
      subtitle: config.customFirebase.projectId,
      shortLabel: `Firebase · ${config.customFirebase.projectId}`,
    };
  }
  if (config.mode === 'company_api' && config.companyDb?.baseUrl) {
    const validated = validateCompanyApiUrl(config.companyDb.baseUrl);
    const host = validated.ok ? validated.hostname : config.companyDb.baseUrl;
    return {
      title: 'Company Database API',
      subtitle: host,
      shortLabel: `Company DB · ${host}`,
    };
  }
  return {
    title: 'Built-in EvoTest Cloud',
    subtitle: defaultProjectId,
    shortLabel: 'EvoTest Cloud',
  };
}

export function loadMemoryBackendConfig(): MemoryBackendConfig {
  if (typeof window === 'undefined') {
    return { mode: 'default_firebase' };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { mode: 'default_firebase' };
    const parsed = JSON.parse(raw) as MemoryBackendConfig;
    const token =
      window.sessionStorage.getItem(SESSION_TOKEN_KEY) ||
      window.localStorage.getItem(LOCAL_TOKEN_KEY) ||
      '';

    if (parsed.mode === 'custom_firebase' && parsed.customFirebase) {
      const check = validateCustomFirebaseConfig(parsed.customFirebase);
      if (check.ok) {
        return {
          mode: 'custom_firebase',
          customFirebase: check.config,
          companyDb: parsed.companyDb
            ? { ...parsed.companyDb, apiToken: token || undefined }
            : undefined,
        };
      }
    }

    if (parsed.mode === 'company_api' && parsed.companyDb) {
      const urlCheck = validateCompanyApiUrl(parsed.companyDb.baseUrl);
      if (urlCheck.ok) {
        return {
          mode: 'company_api',
          customFirebase: parsed.customFirebase,
          companyDb: {
            baseUrl: urlCheck.normalizedUrl,
            workspaceId: parsed.companyDb.workspaceId || 'default',
            apiToken: token || undefined,
            persistTokenLocally: Boolean(parsed.companyDb.persistTokenLocally),
          },
        };
      }
    }

    return {
      mode: 'default_firebase',
      customFirebase: parsed.customFirebase,
      companyDb: parsed.companyDb
        ? { ...parsed.companyDb, apiToken: token || undefined }
        : undefined,
    };
  } catch {
    return { mode: 'default_firebase' };
  }
}

export function saveMemoryBackendConfig(config: MemoryBackendConfig): void {
  if (typeof window === 'undefined') return;
  const token = config.companyDb?.apiToken?.trim() || '';
  const persistToken = Boolean(config.companyDb?.persistTokenLocally);

  const safeToStore: MemoryBackendConfig = {
    mode: config.mode,
    customFirebase: config.customFirebase,
    companyDb: config.companyDb
      ? {
          baseUrl: config.companyDb.baseUrl,
          workspaceId: config.companyDb.workspaceId,
          persistTokenLocally: persistToken,
        }
      : undefined,
  };

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(safeToStore));

  window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
  window.localStorage.removeItem(LOCAL_TOKEN_KEY);
  if (token) {
    if (persistToken) {
      window.localStorage.setItem(LOCAL_TOKEN_KEY, token);
    } else {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    }
  }
}

export function resetMemoryBackendConfig(): MemoryBackendConfig {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_KEY);
    window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    window.localStorage.removeItem(LOCAL_TOKEN_KEY);
  }
  return { mode: 'default_firebase' };
}

// ============================================================================
// Company Database REST Connector Client
// ============================================================================

async function companyFetch<T>(
  cfg: CompanyDbConfig,
  path: string,
  init: RequestInit = {},
  timeoutMs = 10000
): Promise<T> {
  const urlCheck = validateCompanyApiUrl(cfg.baseUrl);
  if (!urlCheck.ok) {
    throw new Error(urlCheck.error);
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (cfg.workspaceId?.trim()) {
    headers.set('X-EvoTest-Workspace', cfg.workspaceId.trim());
  }
  if (cfg.apiToken?.trim()) {
    headers.set('Authorization', `Bearer ${cfg.apiToken.trim()}`);
  }

  try {
    const response = await fetch(`${urlCheck.normalizedUrl}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = '';
      try {
        const errBody = await response.json();
        detail = errBody?.error || errBody?.message || '';
      } catch {
        detail = response.statusText;
      }
      throw new Error(
        `Company DB API error (${response.status})${detail ? `: ${detail}` : ''}`
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Company DB API request timed out after 10 seconds.');
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function testCompanyDbConnection(
  cfg: CompanyDbConfig
): Promise<{ ok: boolean; message: string }> {
  const urlCheck = validateCompanyApiUrl(cfg.baseUrl);
  if (!urlCheck.ok) {
    return { ok: false, message: urlCheck.error };
  }
  try {
    const res = await companyFetch<{ status?: string; ok?: boolean; version?: string }>(
      cfg,
      '/health',
      { method: 'GET' },
      7000
    );
    const label = res?.version ? ` (v${res.version})` : '';
    return {
      ok: true,
      message: `Connected to ${urlCheck.hostname}${label}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Could not reach the company memory endpoint. Check URL, CORS, and token.',
    };
  }
}

export async function fetchCompanySessions(
  cfg: CompanyDbConfig
): Promise<CloudSessionSummary[]> {
  const data = await companyFetch<
    CloudSessionSummary[] | { sessions?: CloudSessionSummary[] }
  >(cfg, '/sessions', { method: 'GET' });
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.sessions) ? data.sessions : [];
}

export async function loadCompanySession(
  cfg: CompanyDbConfig,
  sessionId: string
): Promise<{
  session: CloudSessionSummary;
  files: ProjectFile[];
  findings: Finding[];
} | null> {
  return companyFetch(cfg, `/sessions/${encodeURIComponent(sessionId)}`, { method: 'GET' });
}

export async function syncCompanySession(
  cfg: CompanyDbConfig,
  params: {
    sessionId: string;
    project: ProjectMetadata;
    files: ProjectFile[];
    findings: Finding[];
    conflicts: ConflictResolution[];
    status: 'idle' | 'running' | 'completed' | 'failed';
    modelUsed: SupportedModel;
    analysisSummary?: string;
  }
): Promise<void> {
  const criticalCount = params.findings.filter((f) => f.severity === 'critical').length;
  const highCount = params.findings.filter((f) => f.severity === 'high').length;
  const mediumCount = params.findings.filter((f) => f.severity === 'medium').length;
  const lowCount = params.findings.filter((f) => f.severity === 'low' || f.severity === 'info').length;
  const appliedPatchesCount = params.findings.filter((f) => f.patchStatus === 'applied').length;

  await companyFetch(cfg, `/sessions/${encodeURIComponent(params.sessionId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      workspaceId: cfg.workspaceId || 'default',
      session: {
        id: params.sessionId,
        projectName: params.project.name,
        sourceType: params.project.sourceType,
        repoUrl: params.project.repoUrl,
        branch: params.project.branch,
        languages: params.project.languages,
        frameworks: params.project.frameworks,
        fileCount: params.files.length,
        analysisSummary: params.analysisSummary,
        status: params.status,
        modelUsed: params.modelUsed,
        findingsCount: params.findings.length,
        criticalCount,
        highCount,
        mediumCount,
        lowCount,
        appliedPatchesCount,
        conflictsResolvedCount: params.conflicts.length,
        conflicts: params.conflicts,
        updatedAt: new Date().toISOString(),
      },
      files: params.files,
      findings: params.findings,
    }),
  });
}

export async function deleteCompanySession(
  cfg: CompanyDbConfig,
  sessionId: string
): Promise<void> {
  await companyFetch(cfg, `/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

export async function fetchCompanyLtm(cfg: CompanyDbConfig): Promise<LtmExperience[]> {
  const data = await companyFetch<LtmExperience[] | { experiences?: LtmExperience[] }>(
    cfg,
    '/ltm',
    { method: 'GET' }
  );
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.experiences) ? data.experiences : [];
}

export async function saveCompanyLtm(
  cfg: CompanyDbConfig,
  experience: LtmExperience
): Promise<void> {
  await companyFetch(cfg, '/ltm', {
    method: 'POST',
    body: JSON.stringify({
      workspaceId: cfg.workspaceId || 'default',
      experience,
    }),
  });
}
