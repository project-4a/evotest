import type {
  AgentType,
  LtmExperience,
  LtmPolicyEntry,
  ProjectFile,
  RlOutcome,
  StmChunk,
  StmRetrievalLog,
} from '../types/evotest';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'const', 'let', 'var',
  'return', 'import', 'export', 'default', 'function', 'class', 'true', 'false',
  'null', 'undefined', 'void', 'async', 'await', 'else', 'into', 'have', 'when',
]);

export function tokenizeCode(text: string): string[] {
  return text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

/**
 * Short-Term Memory (STM · RAG): Chunks project source files into indexed line windows
 * strictly scoped to the active testing session.
 */
export function buildStmIndex(files: ProjectFile[], windowLines = 45, overlapLines = 6): StmChunk[] {
  const chunks: StmChunk[] = [];
  for (const file of files) {
    const lines = file.content.split('\n');
    if (lines.length === 0) continue;

    const step = Math.max(1, windowLines - overlapLines);
    let idx = 0;
    let chunkIndex = 0;

    while (idx < lines.length) {
      const startLine = idx + 1;
      const endLine = Math.min(lines.length, idx + windowLines);
      const slice = lines.slice(idx, endLine).join('\n');
      const tokens = tokenizeCode(`${file.path} ${slice}`);

      chunks.push({
        id: `stm_${file.id}_${chunkIndex}`,
        filePath: file.path,
        language: file.language,
        startLine,
        endLine,
        content: slice,
        tokenCount: tokens.length,
      });

      if (endLine >= lines.length) break;
      idx += step;
      chunkIndex += 1;
    }
  }
  return chunks;
}

/**
 * Real TF-IDF weighted cosine similarity retrieval over Short-Term Memory chunks.
 */
export function retrieveStmChunks(
  chunks: StmChunk[],
  query: string,
  topK = 5
): { chunk: StmChunk; score: number }[] {
  if (chunks.length === 0) return [];
  const queryTokens = tokenizeCode(query);
  if (queryTokens.length === 0) return [];

  const docTokenLists = chunks.map((c) => tokenizeCode(`${c.filePath} ${c.content}`));
  const docCount = chunks.length;

  // Document frequency map
  const df = new Map<string, number>();
  for (const tokens of docTokenLists) {
    const unique = new Set(tokens);
    for (const token of unique) {
      df.set(token, (df.get(token) ?? 0) + 1);
    }
  }

  const idf = (term: string): number => {
    const freq = df.get(term) ?? 0;
    return Math.log((docCount + 1) / (freq + 1)) + 1;
  };

  // Query TF-IDF vector
  const qTf = new Map<string, number>();
  for (const t of queryTokens) {
    qTf.set(t, (qTf.get(t) ?? 0) + 1);
  }
  const qVec = new Map<string, number>();
  let qNormSq = 0;
  for (const [term, count] of qTf.entries()) {
    const weight = (1 + Math.log(count)) * idf(term);
    qVec.set(term, weight);
    qNormSq += weight * weight;
  }
  const qNorm = Math.sqrt(qNormSq) || 1;

  const scored: { chunk: StmChunk; score: number }[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const tokens = docTokenLists[i];
    if (tokens.length === 0) continue;

    const dTf = new Map<string, number>();
    for (const t of tokens) {
      dTf.set(t, (dTf.get(t) ?? 0) + 1);
    }

    let dot = 0;
    let dNormSq = 0;
    for (const [term, count] of dTf.entries()) {
      const weight = (1 + Math.log(count)) * idf(term);
      dNormSq += weight * weight;
      const qWeight = qVec.get(term);
      if (qWeight) {
        dot += weight * qWeight;
      }
    }

    const score = dNormSq > 0 ? dot / (qNorm * Math.sqrt(dNormSq)) : 0;
    if (score > 0.01) {
      scored.push({ chunk: chunks[i], score: Number(score.toFixed(4)) });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

export function createStmRetrievalLog(
  agent: AgentType | 'orchestrator',
  query: string,
  matches: { chunk: StmChunk; score: number }[]
): StmRetrievalLog {
  return {
    id: `ret_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    agent,
    query,
    timestamp: new Date().toISOString(),
    results: matches.map((m) => ({
      chunkId: m.chunk.id,
      filePath: m.chunk.filePath,
      startLine: m.chunk.startLine,
      endLine: m.chunk.endLine,
      score: m.score,
    })),
  };
}

/**
 * Long-Term Memory (LTM · Reinforcement Learning):
 * Contextual Q-Learning policy over agent verification strategies.
 */
export const AGENT_STRATEGIES: Record<AgentType, string[]> = {
  security: [
    'taint-flow-and-sink-audit',
    'auth-boundary-and-secret-scan',
    'injection-and-path-confinement',
  ],
  green: [
    'algorithmic-complexity-and-n-plus-1',
    'io-blocking-and-memory-retention',
    'redundant-computation-and-caching',
  ],
  qa: [
    'boundary-and-null-safety-checks',
    'async-error-and-race-verification',
    'contract-and-edge-case-invariants',
  ],
};

export const RL_REWARD_TABLE: Record<RlOutcome, number> = {
  approved_pass: 1.0,
  approved_fail: -0.6,
  rejected: -0.5,
  rolled_back: -0.8,
};

export const RL_LEARNING_RATE = 0.35;

export function getRewardForOutcome(outcome: RlOutcome): number {
  return RL_REWARD_TABLE[outcome];
}

export function buildPolicyKey(agent: AgentType, language: string, strategy: string): string {
  return `${agent}::${language.toLowerCase()}::${strategy}`;
}

/**
 * Computes current Q-values across all historical LTM experiences using incremental Q-update:
 * Q(s, a) <- Q(s, a) + alpha * (r - Q(s, a))
 */
export function computeLtmPolicyTable(experiences: LtmExperience[]): LtmPolicyEntry[] {
  const ordered = [...experiences].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const map = new Map<
    string,
    {
      agent: AgentType;
      language: string;
      strategy: string;
      qValue: number;
      trials: number;
      successes: number;
      lastReward: number;
    }
  >();

  for (const exp of ordered) {
    const key = buildPolicyKey(exp.agent, exp.language, exp.strategyUsed);
    const current = map.get(key) ?? {
      agent: exp.agent,
      language: exp.language.toLowerCase(),
      strategy: exp.strategyUsed,
      qValue: 0,
      trials: 0,
      successes: 0,
      lastReward: 0,
    };

    const nextQ = current.qValue + RL_LEARNING_RATE * (exp.reward - current.qValue);
    current.qValue = Number(nextQ.toFixed(4));
    current.trials += 1;
    if (exp.outcome === 'approved_pass') {
      current.successes += 1;
    }
    current.lastReward = exp.reward;
    map.set(key, current);
  }

  return Array.from(map.entries())
    .map(([key, val]) => ({
      key,
      agent: val.agent,
      language: val.language,
      strategy: val.strategy,
      qValue: val.qValue,
      trials: val.trials,
      successRate: val.trials > 0 ? Number(((val.successes / val.trials) * 100).toFixed(1)) : 0,
      lastReward: val.lastReward,
    }))
    .sort((a, b) => b.qValue - a.qValue);
}

/**
 * Selects the optimal verification strategy for an agent & primary language based on LTM Q-values.
 * Uses optimistic initialization (0.25) for untried strategies so new strategies get explored fairly.
 */
export function selectOptimalStrategy(
  experiences: LtmExperience[],
  agent: AgentType,
  language: string
): { strategy: string; qValue: number; reason: string } {
  const policy = computeLtmPolicyTable(experiences);
  const candidates = AGENT_STRATEGIES[agent];
  const langKey = language.toLowerCase();

  let bestStrategy = candidates[0];
  let bestScore = -Infinity;
  let bestTrials = 0;

  for (const candidate of candidates) {
    const exactMatch = policy.find(
      (p) => p.agent === agent && p.language === langKey && p.strategy === candidate
    );
    const crossLangMatch = policy.find((p) => p.agent === agent && p.strategy === candidate);
    const entry = exactMatch ?? crossLangMatch;
    const score = entry ? entry.qValue : 0.25;
    const trials = entry ? entry.trials : 0;

    if (score > bestScore) {
      bestScore = score;
      bestStrategy = candidate;
      bestTrials = trials;
    }
  }

  const reason =
    bestTrials > 0
      ? `Selected via LTM RL policy (Q=${bestScore.toFixed(2)} across ${bestTrials} prior ${
          bestTrials === 1 ? 'experience' : 'experiences'
        })`
      : 'Selected via optimistic exploration prior (no prior LTM runs for this context)';

  return {
    strategy: bestStrategy,
    qValue: Number(bestScore.toFixed(4)),
    reason,
  };
}

/**
 * Creates a new RL transition record after a developer approves, rejects, or rolls back a patch.
 */
export function createRlExperience(params: {
  sessionId: string;
  agent: AgentType;
  issueCategory: string;
  language: string;
  strategyUsed: string;
  outcome: RlOutcome;
  summary: string;
  existingExperiences: LtmExperience[];
}): LtmExperience {
  const policy = computeLtmPolicyTable(params.existingExperiences);
  const key = buildPolicyKey(params.agent, params.language, params.strategyUsed);
  const currentEntry = policy.find((p) => p.key === key);
  const qBefore = currentEntry ? currentEntry.qValue : 0;
  const reward = getRewardForOutcome(params.outcome);
  const qAfter = Number((qBefore + RL_LEARNING_RATE * (reward - qBefore)).toFixed(4));

  return {
    id: `ltm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    sessionId: params.sessionId,
    agent: params.agent,
    issueCategory: params.issueCategory.slice(0, 100),
    language: params.language.slice(0, 60),
    strategyUsed: params.strategyUsed.slice(0, 120),
    stateSignature: `${params.agent}:${params.language.toLowerCase()}:${params.issueCategory.toLowerCase()}`.slice(0, 200),
    actionTaken: params.strategyUsed.slice(0, 120),
    outcome: params.outcome,
    reward,
    qValueBefore: qBefore,
    qValueAfter: qAfter,
    summary: params.summary.slice(0, 1000),
    createdAt: new Date().toISOString(),
  };
}
