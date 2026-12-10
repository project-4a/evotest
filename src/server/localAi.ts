import type { Finding, LocalAiStatus, ProjectFile } from '../types/evotest.ts';

const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434';
const DEFAULT_LOCAL_MODEL = 'qwen2.5-coder:3b';

function getLocalAiConfig() {
  const baseUrl = (process.env.LOCAL_AI_URL || '').trim().replace(/\/+$/, '');
  const model = (process.env.LOCAL_AI_MODEL || DEFAULT_LOCAL_MODEL).trim();
  const enabled = (process.env.LOCAL_AI_ENABLED || 'auto').trim().toLowerCase();
  return {
    configured: Boolean(baseUrl),
    baseUrl: baseUrl || DEFAULT_OLLAMA_URL,
    model,
    enabled,
  };
}

/**
 * Probes an optional local Ollama / OpenAI-compatible inference server.
 * Never throws or blocks EvoTest when local hardware has no model running.
 */
export async function probeLocalAiStatus(): Promise<LocalAiStatus> {
  const cfg = getLocalAiConfig();
  if (cfg.enabled === 'false') {
    return {
      available: false,
      provider: 'disabled',
      model: cfg.model,
      endpoint: cfg.configured ? cfg.baseUrl : null,
      detail: 'Local AI disabled via LOCAL_AI_ENABLED=false; deterministic local triage active.',
    };
  }

  // Only actively probe when LOCAL_AI_URL is explicitly configured so cloud/sandbox runs have zero latency penalty
  if (!cfg.configured) {
    return {
      available: false,
      provider: 'deterministic-local',
      model: cfg.model,
      endpoint: null,
      detail:
        'LOCAL_AI_URL not configured. Using built-in deterministic local triage (set LOCAL_AI_URL=http://127.0.0.1:11434 for Ollama).',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${cfg.baseUrl}/api/tags`, { signal: controller.signal });
    if (res.ok) {
      const data = (await res.json()) as { models?: Array<{ name?: string }> };
      const availableModels = (data.models || []).map((m) => m.name || '').filter(Boolean);
      const selectedModel = availableModels.includes(cfg.model)
        ? cfg.model
        : availableModels[0] || cfg.model;

      return {
        available: true,
        provider: 'ollama',
        model: selectedModel,
        endpoint: cfg.baseUrl,
        detail: `Connected to local Ollama (${availableModels.length} model(s) installed; active: ${selectedModel}).`,
      };
    }
    return {
      available: false,
      provider: 'deterministic-local',
      model: cfg.model,
      endpoint: cfg.baseUrl,
      detail: `Local AI endpoint returned HTTP ${res.status}; falling back to deterministic local triage.`,
    };
  } catch {
    return {
      available: false,
      provider: 'deterministic-local',
      model: cfg.model,
      endpoint: cfg.baseUrl,
      detail: 'Local AI server unreachable; falling back gracefully to deterministic local triage.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface LocalTriageResult {
  usedLocalLlm: boolean;
  provider: string;
  model: string;
  prioritizedFiles: string[];
  summary: string;
  groupedCategories: Record<string, number>;
}

/**
 * Runs preliminary local code triage:
 * - Ranks high-risk / high-complexity source files
 * - Groups candidate findings by category
 * - Optionally queries local Ollama for a lightweight preliminary summary (strict timeout, safe fallback)
 */
export async function runLocalPreAnalysis(params: {
  projectName: string;
  files: ProjectFile[];
  candidateFindings: Finding[];
}): Promise<LocalTriageResult> {
  const status = await probeLocalAiStatus();

  // Deterministic local file prioritisation (always runs, zero cost)
  const riskSignals = /(auth|login|session|token|jwt|sql|query|db|route|api|upload|exec|eval|admin|payment|billing|crypto|server)/i;
  const scoredFiles = params.files
    .map((f) => {
      let score = 0;
      if (riskSignals.test(f.path)) score += 3;
      if (riskSignals.test(f.content)) score += 2;
      if (f.lineCount > 120) score += 1;
      return { path: f.path, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((f) => f.path);

  const groupedCategories: Record<string, number> = {};
  for (const f of params.candidateFindings) {
    const key = `${f.agent}:${f.severity}`;
    groupedCategories[key] = (groupedCategories[key] || 0) + 1;
  }

  let summary = `Local pre-analysis prioritised ${scoredFiles.length} key file(s) and grouped ${params.candidateFindings.length} static candidate(s) before central orchestration.`;
  let usedLocalLlm = false;

  if (status.available && status.provider === 'ollama' && status.endpoint) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const fileDigest = scoredFiles.join(', ');
      const findingDigest = params.candidateFindings
        .slice(0, 10)
        .map((f) => `- [${f.agent}/${f.severity}] ${f.title} (${f.filePath}:${f.startLine})`)
        .join('\n');

      const res = await fetch(`${status.endpoint}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: status.model,
          stream: false,
          prompt: `In 2 concise engineering sentences, summarize the preliminary risk focus for project "${params.projectName}". Prioritized files: ${fileDigest}.\nStatic candidates:\n${findingDigest || 'None yet.'}`,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as { response?: string };
        if (data.response && data.response.trim().length > 12) {
          summary = data.response.trim().slice(0, 600);
          usedLocalLlm = true;
        }
      }
    } catch {
      // Keep deterministic summary
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    usedLocalLlm,
    provider: usedLocalLlm ? 'ollama' : status.provider,
    model: status.model,
    prioritizedFiles: scoredFiles,
    summary,
    groupedCategories,
  };
}
