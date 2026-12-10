import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

/**
 * Redacts common API keys, bearer tokens, private keys, and credentials so
 * discovered secrets are never leaked into reports, logs, or historical memory.
 */
export function redactSecrets(input: string): string {
  if (!input) return input;
  return input
    .replace(/-----BEGIN [A-Z ]+ PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+ PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/\b(sk_live_|sk_test_|pk_live_|rk_live_|ghp_|gho_|ghu_|ghs_|github_pat_|AIza|xox[baprs]-|AKIA)[A-Za-z0-9_\-]{10,}\b/g, '$1[REDACTED]')
    .replace(/\b(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED_TOKEN]')
    .replace(/((?:api[_-]?key|secret|password|passwd|token|auth[_-]?token|private[_-]?key)\s*[:=]\s*["'`])([^"'`\n]{6,})(["'`])/gi, '$1[REDACTED]$3');
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback,
 * link-local, metadata, multicast, or unspecified range.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase();

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (cleaned.startsWith('::ffff:')) {
    const mappedV4 = cleaned.slice(7);
    if (net.isIPv4(mappedV4)) {
      return isPrivateOrReservedIp(mappedV4);
    }
  }

  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8 unspecified
    if (a === 10) return true; // 10.0.0.0/8 RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(cleaned)) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true; // Unique local fc00::/7
    if (cleaned.startsWith('fe8') || cleaned.startsWith('fe9') || cleaned.startsWith('fea') || cleaned.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (cleaned.startsWith('ff')) return true; // Multicast
    return false;
  }

  return true;
}

export interface ValidatedExternalUrl {
  ok: true;
  url: URL;
  resolvedIps: string[];
}

export interface RejectedExternalUrl {
  ok: false;
  error: string;
}

/**
 * Strict SSRF guard for user-supplied website URLs:
 * - Only http: and https: protocols
 * - Rejects embedded credentials, localhost, metadata domains, and private/reserved IPs
 * - Resolves DNS records and validates every returned address
 */
export async function validateExternalTargetUrl(
  rawUrl: string,
  lookupFn: typeof dns.lookup = dns.lookup
): Promise<ValidatedExternalUrl | RejectedExternalUrl> {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, error: 'Enter a valid http:// or https:// website URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format. Include https:// (for example https://example.com).' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// website URLs are permitted.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URLs with embedded credentials are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return {
      ok: false,
      error: 'Scanning localhost, internal domains, or cloud metadata endpoints is blocked for safety.',
    };
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return {
        ok: false,
        error: 'Scanning private, loopback, or link-local IP addresses is blocked.',
      };
    }
    return { ok: true, url: parsed, resolvedIps: [host] };
  }

  try {
    const records = await lookupFn(host, { all: true, verbatim: true });
    const list = Array.isArray(records) ? records : [records];
    if (list.length === 0) {
      return { ok: false, error: `Could not resolve DNS records for ${host}.` };
    }
    const resolvedIps: string[] = [];
    for (const rec of list) {
      if (isPrivateOrReservedIp(rec.address)) {
        return {
          ok: false,
          error: `Target host "${host}" resolves to a private or reserved network address and is blocked.`,
        };
      }
      resolvedIps.push(rec.address);
    }
    return { ok: true, url: parsed, resolvedIps };
  } catch {
    return { ok: false, error: `Unable to resolve host "${host}". Check the URL and network access.` };
  }
}

/**
 * Fetches an external URL while manually validating every redirect hop against SSRF rules
 * and enforcing strict timeout + response byte limits.
 */
export async function safeExternalFetch(params: {
  rawUrl: string;
  timeoutMs?: number;
  maxRedirects?: number;
  maxBytes?: number;
}): Promise<{
  finalUrl: string;
  redirectChain: string[];
  status: number;
  statusText: string;
  headers: Record<string, string>;
  setCookieHeaders: string[];
  body: string;
  bytesRead: number;
  durationMs: number;
}> {
  const timeoutMs = params.timeoutMs ?? 12_000;
  const maxRedirects = params.maxRedirects ?? 5;
  const maxBytes = params.maxBytes ?? 1_500_000;

  let currentUrl = params.rawUrl;
  const redirectChain: string[] = [];
  const started = Date.now();

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validation = await validateExternalTargetUrl(currentUrl);
    if (!validation.ok) {
      throw new Error(validation.error);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(validation.url.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'EvoTest-Safe-Auditor/1.0 (+non-destructive)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Encoding': 'gzip, deflate, br',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error(`Received redirect (${response.status}) without Location header.`);
        }
        const nextUrl = new URL(location, validation.url).toString();
        redirectChain.push(`${validation.url.toString()} -> (${response.status}) -> ${nextUrl}`);
        currentUrl = nextUrl;
        continue;
      }

      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });
      const setCookieHeaders =
        typeof response.headers.getSetCookie === 'function'
          ? response.headers.getSetCookie()
          : headers['set-cookie']
            ? [headers['set-cookie']]
            : [];

      const reader = response.body?.getReader();
      const chunks: Uint8Array[] = [];
      let bytesRead = 0;

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            bytesRead += value.byteLength;
            if (bytesRead <= maxBytes) {
              chunks.push(value);
            } else {
              const remaining = maxBytes - (bytesRead - value.byteLength);
              if (remaining > 0) {
                chunks.push(value.subarray(0, remaining));
              }
              await reader.cancel().catch(() => {});
              break;
            }
          }
        }
      }

      const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      const body = merged.toString('utf8');

      return {
        finalUrl: validation.url.toString(),
        redirectChain,
        status: response.status,
        statusText: response.statusText,
        headers,
        setCookieHeaders,
        body,
        bytesRead,
        durationMs: Date.now() - started,
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`Target request timed out after ${Math.round(timeoutMs / 1000)}s.`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`Exceeded maximum safe redirect limit (${maxRedirects} redirects).`);
}

/**
 * Resolves a relative file path safely inside baseDir, blocking path traversal.
 */
export function resolveConfinedPath(baseDir: string, relativePath: string): string | null {
  const root = path.resolve(baseDir);
  const resolved = path.resolve(root, relativePath);
  if (resolved === root) return root;
  if (!resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

/**
 * Lightweight in-memory sliding-window rate limiter middleware (zero external dependencies).
 */
export function createRateLimiter(options: { windowMs: number; maxRequests: number }) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const existing = (hits.get(key) || []).filter((ts) => now - ts < options.windowMs);

    if (existing.length >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: `Rate limit exceeded. Please wait ${retryAfterSec}s before retrying.`,
      });
    }

    existing.push(now);
    hits.set(key, existing);

    // Periodically clean stale keys to keep memory bounded
    if (hits.size > 500) {
      for (const [k, timestamps] of hits.entries()) {
        if (timestamps.every((ts) => now - ts >= options.windowMs)) {
          hits.delete(k);
        }
      }
    }

    next();
  };
}

/**
 * Applies defensive HTTP security headers without breaking iframe previews.
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  next();
}

/**
 * Configures safe CORS headers for split frontend/backend deployments (e.g., GitHub Pages + backend)
 * using explicit ALLOWED_ORIGINS instead of wildcard '*' on credentialed endpoints.
 */
export function corsMiddleware(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (origin && configured.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  next();
}
