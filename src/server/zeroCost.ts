import type { SupportedModel, ZeroCostConfig } from '../types/evotest.ts';

function parseBoolEnv(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value.trim() === '') return defaultValue;
  return value.trim().toLowerCase() === 'true';
}

/**
 * Free-tier Gemini models permitted when ALLOW_PAID_AI=false.
 * Paid-only models (e.g., gemini-4-neon, gemini-4-carbon, gemini-4-argon) are explicitly blocked
 * unless ALLOW_PAID_AI=true is deliberately configured by the developer.
 */
export const FREE_TIER_GEMINI_MODELS = new Set<string>([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);

export const PAID_ONLY_GEMINI_MODELS = new Set<string>([
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3-pro-image',
  'gemini-nano-banana-3',
  'gemini-3.1-flash-lite-image',
  'gemini-omni-1.2-flash',
  'genie-4',
  'lyria-3-clip-preview',
  'lyria-3-pro-preview',
]);

let quotaPausedUntil = 0;
let quotaPauseReason: string | null = null;

export function getZeroCostConfig(): ZeroCostConfig {
  return {
    allowPaidServices: parseBoolEnv(process.env.ALLOW_PAID_SERVICES, false),
    allowPaidAi: parseBoolEnv(process.env.ALLOW_PAID_AI, false),
    allowPaidHosting: parseBoolEnv(process.env.ALLOW_PAID_HOSTING, false),
    allowAutomaticUpgrades: parseBoolEnv(process.env.ALLOW_AUTOMATIC_UPGRADES, false),
  };
}

export function normalizeFreeModel(requested?: string): {
  allowed: boolean;
  model: SupportedModel;
  reason?: string;
} {
  const cfg = getZeroCostConfig();
  const raw = (requested || 'gemini-4-hydrogen').trim();

  // Map legacy alias cleanly to the current free-tier model
  const normalized = raw === 'gemini-3.1-flash-lite' ? 'gemini-3.5-flash-lite' : raw;

  if (PAID_ONLY_GEMINI_MODELS.has(normalized)) {
    if (!cfg.allowPaidAi || !cfg.allowPaidServices) {
      return {
        allowed: false,
        model: 'gemini-4-hydrogen',
        reason: `Model "${normalized}" requires a paid API plan and is blocked under the zero-cost configuration (ALLOW_PAID_AI=false). Use free-tier "gemini-4-hydrogen", "gemini-3.5-flash-lite", or local AI / static analyzers instead.`,
      };
    }
  }

  if (FREE_TIER_GEMINI_MODELS.has(normalized)) {
    return {
      allowed: true,
      model: normalized as SupportedModel,
    };
  }

  return {
    allowed: true,
    model: 'gemini-4-hydrogen',
  };
}

export function markExternalAiQuotaExhausted(reason: string, pauseMinutes = 15): void {
  quotaPausedUntil = Date.now() + pauseMinutes * 60 * 1000;
  quotaPauseReason = reason;
}

export function clearExternalAiQuotaPause(): void {
  quotaPausedUntil = 0;
  quotaPauseReason = null;
}

export function getExternalAiQuotaState(): {
  paused: boolean;
  resumeAt: string | null;
  reason: string | null;
} {
  if (quotaPausedUntil > Date.now()) {
    return {
      paused: true,
      resumeAt: new Date(quotaPausedUntil).toISOString(),
      reason:
        quotaPauseReason ||
        'Free-tier AI quota exhausted; external AI is paused while local AI and static testing continue.',
    };
  }
  quotaPausedUntil = 0;
  quotaPauseReason = null;
  return { paused: false, resumeAt: null, reason: null };
}

export function assertZeroCostFeatureAllowed(params: {
  requiresPaidService?: boolean;
  requiresPaidAi?: boolean;
  featureName: string;
  freeAlternative: string;
}): { allowed: boolean; message?: string } {
  const cfg = getZeroCostConfig();
  if (params.requiresPaidAi && (!cfg.allowPaidAi || !cfg.allowPaidServices)) {
    return {
      allowed: false,
      message: `${params.featureName} is blocked under the zero-cost policy (ALLOW_PAID_AI=false). Free alternative: ${params.freeAlternative}`,
    };
  }
  if (params.requiresPaidService && !cfg.allowPaidServices) {
    return {
      allowed: false,
      message: `${params.featureName} is blocked under the zero-cost policy (ALLOW_PAID_SERVICES=false). Free alternative: ${params.freeAlternative}`,
    };
  }
  return { allowed: true };
}
