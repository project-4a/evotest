import { redactSecrets, safeExternalFetch } from './security.ts';
import type {
  AgentType,
  Finding,
  ProjectFile,
  ProjectMetadata,
  Severity,
  UrlScanTelemetry,
} from '../types/evotest.ts';

function findLineNumber(content: string, pattern: RegExp): number {
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) return i + 1;
  }
  return 1;
}

function makeFinding(params: {
  idSuffix: string;
  agent: AgentType;
  severity: Severity;
  title: string;
  filePath: string;
  line: number;
  description: string;
  evidence: string;
  impact: string;
  recommendation: string;
  originalSnippet: string;
  proposedCode: string;
  verificationStatus?: Finding['verificationStatus'];
  reproductionSteps?: string;
  expectedResult?: string;
  actualResult?: string;
  resourceImpact?: string;
}): Finding {
  return {
    id: `f_url_${params.agent}_${Date.now()}_${params.idSuffix}`,
    issueCode: `${params.agent.toUpperCase()}-URL-${params.idSuffix}`,
    agent: params.agent,
    title: params.title,
    severity: params.severity,
    filePath: params.filePath,
    startLine: Math.max(1, params.line),
    endLine: Math.max(1, params.line),
    description: params.description,
    evidence: redactSecrets(params.evidence),
    impact: params.impact,
    recommendation: params.recommendation,
    originalSnippet: redactSecrets(params.originalSnippet),
    proposedCode: params.proposedCode,
    verificationStatus: params.verificationStatus ?? 'verified',
    patchStatus: 'proposed',
    reproductionSteps: params.reproductionSteps,
    expectedResult: params.expectedResult,
    actualResult: params.actualResult,
    resourceImpact: params.resourceImpact,
    strategyUsed: 'live-url-non-destructive-audit',
    source: 'url-audit',
  };
}

/**
 * Pure audit analyzer over a fetched HTTP response + HTML snapshot.
 * Separated from network I/O so it can also be unit-tested deterministically.
 */
export function auditWebsiteResponse(params: {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  setCookieHeaders: string[];
  body: string;
  bytesRead: number;
  durationMs: number;
  redirectCount: number;
  enabledAgents: AgentType[];
}): {
  project: ProjectMetadata;
  files: ProjectFile[];
  findings: Finding[];
  telemetry: UrlScanTelemetry;
} {
  const normalizedHtml = redactSecrets(params.body.replace(/\r\n/g, '\n')).slice(0, 120_000);
  const headersSnapshot = Object.entries(params.headers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}: ${redactSecrets(v)}`)
    .join('\n');

  const headersFilePath = 'snapshot/response-headers.txt';
  const htmlFilePath = 'snapshot/index.html';

  const files: ProjectFile[] = [
    {
      id: 'url_headers',
      path: headersFilePath,
      language: 'text',
      content: headersSnapshot || '(no response headers returned)',
      originalContent: headersSnapshot || '(no response headers returned)',
      lineCount: Math.max(1, headersSnapshot.split('\n').length),
    },
    {
      id: 'url_html',
      path: htmlFilePath,
      language: 'html',
      content: normalizedHtml || '<!-- empty response body -->',
      originalContent: normalizedHtml || '<!-- empty response body -->',
      lineCount: Math.max(1, normalizedHtml.split('\n').length),
    },
  ];

  const parsedFinal = new URL(params.finalUrl);
  const httpsEnforced = parsedFinal.protocol === 'https:';
  const findings: Finding[] = [];
  let seq = 0;
  const nextId = () => String(++seq);

  const securityHeadersChecklist = [
    'strict-transport-security',
    'content-security-policy',
    'x-content-type-options',
    'x-frame-options',
    'referrer-policy',
    'permissions-policy',
  ];
  const securityHeadersPresent = securityHeadersChecklist.filter((h) => Boolean(params.headers[h]));
  const securityHeadersMissing = securityHeadersChecklist.filter((h) => !params.headers[h]);

  // --- MODULE 2: SECURITY AGENT (Safe, Non-Destructive Checks) ---
  if (params.enabledAgents.includes('security')) {
    if (!httpsEnforced) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'security',
          severity: 'high',
          title: 'Target served over unencrypted HTTP',
          filePath: headersFilePath,
          line: 1,
          description: `The final destination URL (${params.finalUrl}) did not enforce HTTPS.`,
          evidence: `Final URL protocol: ${parsedFinal.protocol}`,
          impact: 'Traffic, session cookies, and user inputs can be intercepted or modified in transit.',
          recommendation: 'Redirect all HTTP traffic to HTTPS with a 301/308 redirect and enable HSTS.',
          originalSnippet: `URL: ${params.finalUrl}`,
          proposedCode: `// Redirect HTTP to HTTPS at reverse proxy or server middleware\nStrict-Transport-Security: max-age=31536000; includeSubDomains`,
          reproductionSteps: `Send a GET request to ${params.requestedUrl} and inspect the final URL scheme.`,
          expectedResult: 'Final URL uses https://.',
          actualResult: `Final URL resolved to ${params.finalUrl}.`,
        })
      );
    }

    if (httpsEnforced && !params.headers['strict-transport-security']) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'security',
          severity: 'medium',
          title: 'Missing Strict-Transport-Security (HSTS) header',
          filePath: headersFilePath,
          line: 1,
          description: 'The HTTPS response does not send a Strict-Transport-Security header.',
          evidence: 'Header strict-transport-security was absent from the HTTP response.',
          impact: 'Browsers may allow protocol downgrade attacks on initial navigation.',
          recommendation: 'Add Strict-Transport-Security: max-age=31536000; includeSubDomains on HTTPS responses.',
          originalSnippet: '# strict-transport-security header missing',
          proposedCode: 'Strict-Transport-Security: max-age=31536000; includeSubDomains',
        })
      );
    }

    if (!params.headers['content-security-policy']) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'security',
          severity: 'medium',
          title: 'Missing Content-Security-Policy (CSP) header',
          filePath: headersFilePath,
          line: 1,
          description: 'No Content-Security-Policy header was detected on the document response.',
          evidence: 'Header content-security-policy was absent.',
          impact: 'Increases blast radius if cross-site scripting or unauthorized third-party script injection occurs.',
          recommendation: "Configure a restrictive CSP (e.g., default-src 'self'; object-src 'none'; frame-ancestors 'self').",
          originalSnippet: '# content-security-policy header missing',
          proposedCode: "Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
        })
      );
    }

    if (params.headers['x-content-type-options']?.toLowerCase() !== 'nosniff') {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'security',
          severity: 'low',
          title: 'Missing X-Content-Type-Options: nosniff header',
          filePath: headersFilePath,
          line: 1,
          description: 'Response does not instruct browsers to disable MIME-type sniffing.',
          evidence: `x-content-type-options: ${params.headers['x-content-type-options'] || '(missing)'}`,
          impact: 'Browsers may interpret uploaded or served files as executable scripts.',
          recommendation: 'Set X-Content-Type-Options: nosniff on all responses.',
          originalSnippet: '# x-content-type-options header missing',
          proposedCode: 'X-Content-Type-Options: nosniff',
        })
      );
    }

    const cspHasFrameAncestors = (params.headers['content-security-policy'] || '')
      .toLowerCase()
      .includes('frame-ancestors');
    if (!params.headers['x-frame-options'] && !cspHasFrameAncestors) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'security',
          severity: 'medium',
          title: 'Missing clickjacking protection (X-Frame-Options / CSP frame-ancestors)',
          filePath: headersFilePath,
          line: 1,
          description: 'Neither X-Frame-Options nor CSP frame-ancestors is configured.',
          evidence: 'x-frame-options absent and CSP frame-ancestors absent.',
          impact: 'Pages may be embedded in untrusted frames to trick users into unintended clicks.',
          recommendation: "Add Content-Security-Policy: frame-ancestors 'self' (or X-Frame-Options: SAMEORIGIN).",
          originalSnippet: '# frame protection header missing',
          proposedCode: "Content-Security-Policy: frame-ancestors 'self'",
        })
      );
    }

    if (params.headers['x-powered-by']) {
      const line = findLineNumber(headersSnapshot, /^x-powered-by:/i);
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'security',
          severity: 'info',
          title: 'Server framework disclosed via X-Powered-By header',
          filePath: headersFilePath,
          line,
          description: `Response advertises internal stack details (${params.headers['x-powered-by']}).`,
          evidence: `x-powered-by: ${params.headers['x-powered-by']}`,
          impact: 'Assists automated scanners in fingerprinting framework versions.',
          recommendation: 'Disable the X-Powered-By header (e.g., app.disable("x-powered-by") in Express).',
          originalSnippet: `x-powered-by: ${params.headers['x-powered-by']}`,
          proposedCode: 'app.disable("x-powered-by");',
        })
      );
    }

    for (const cookie of params.setCookieHeaders) {
      const lower = cookie.toLowerCase();
      const cookieName = cookie.split('=')[0]?.trim() || 'cookie';
      const missingFlags: string[] = [];
      if (httpsEnforced && !lower.includes('secure')) missingFlags.push('Secure');
      if (!lower.includes('httponly')) missingFlags.push('HttpOnly');
      if (!lower.includes('samesite=')) missingFlags.push('SameSite');
      if (missingFlags.length > 0) {
        findings.push(
          makeFinding({
            idSuffix: nextId(),
            agent: 'security',
            severity: missingFlags.includes('HttpOnly') ? 'medium' : 'low',
            title: `Cookie "${cookieName}" missing ${missingFlags.join(', ')} attribute(s)`,
            filePath: headersFilePath,
            line: findLineNumber(headersSnapshot, /^set-cookie:/i),
            description: `Set-Cookie header for "${cookieName}" omits hardening flags: ${missingFlags.join(', ')}.`,
            evidence: `Cookie name: ${cookieName}; missing flags: ${missingFlags.join(', ')}`,
            impact: 'Increases risk of session theft via script access, CSRF, or cleartext transmission.',
            recommendation: `Set ${missingFlags.join('; ')} on session and sensitive cookies.`,
            originalSnippet: `Set-Cookie: ${cookieName}=[REDACTED]`,
            proposedCode: `Set-Cookie: ${cookieName}=[REDACTED]; HttpOnly; Secure; SameSite=Lax; Path=/`,
            verificationStatus: 'potential',
          })
        );
        break;
      }
    }

    // Check for exposed high-confidence secrets in HTML (redacted!)
    const secretPattern = /\b(sk_live_[A-Za-z0-9]{12,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]+ PRIVATE KEY-----)/;
    if (secretPattern.test(params.body)) {
      const line = findLineNumber(params.body, secretPattern);
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'security',
          severity: 'critical',
          title: 'Potential secret or private key exposed in public HTML response',
          filePath: htmlFilePath,
          line,
          description: 'A high-entropy credential pattern was detected inside the publicly served HTML payload. The secret value has been redacted in this report.',
          evidence: `Detected sensitive key prefix near line ${line} (value redacted).`,
          impact: 'Anyone loading the public page can harvest the credential and abuse linked services.',
          recommendation: 'Revoke and rotate the exposed credential immediately, and move secret usage exclusively to server-side environment variables.',
          originalSnippet: '<!-- [REDACTED_SECRET_PATTERN] -->',
          proposedCode: '// Store secrets strictly in server-side environment variables and proxy requests via backend endpoints.',
        })
      );
    }

    if (httpsEnforced && /(?:src|href)=["']http:\/\/(?!localhost|127\.0\.0\.1)/i.test(params.body)) {
      const line = findLineNumber(params.body, /(?:src|href)=["']http:\/\//i);
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'security',
          severity: 'medium',
          title: 'Potential mixed-content HTTP resource referenced on HTTPS page',
          filePath: htmlFilePath,
          line,
          description: 'HTML references one or more plain http:// URLs from an HTTPS document.',
          evidence: `Found http:// reference near line ${line}.`,
          impact: 'Active mixed content is blocked by modern browsers and passive mixed content degrades transport security.',
          recommendation: 'Upgrade all embedded asset and script URLs to https://.',
          originalSnippet: 'src="http://..."',
          proposedCode: 'src="https://..."',
          verificationStatus: 'potential',
        })
      );
    }
  }

  // --- MODULE 1: GREEN COMPUTING & EFFICIENCY AGENT ---
  if (params.enabledAgents.includes('green')) {
    if (params.durationMs > 1200) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'green',
          severity: params.durationMs > 2500 ? 'high' : 'medium',
          title: `Slow initial document response (${params.durationMs} ms)`,
          filePath: headersFilePath,
          line: 1,
          description: `Initial GET response took ${params.durationMs} ms (measured end-to-end).`,
          evidence: `Measured response duration: ${params.durationMs} ms across ${params.redirectCount} redirect(s).`,
          impact: 'High server latency increases compute dwell time, delays First Contentful Paint, and wastes client energy waiting on the network.',
          recommendation: 'Enable response caching, optimize slow server queries, and minimize redirect chains.',
          originalSnippet: `Observed response time: ${params.durationMs} ms`,
          proposedCode: 'Cache-Control: public, max-age=300, stale-while-revalidate=600',
          resourceImpact: `Reducing response time below 500 ms can cut initial load wait by ~${Math.max(10, Math.round(((params.durationMs - 500) / params.durationMs) * 100))}%.`,
        })
      );
    }

    if (!params.headers['content-encoding'] && params.bytesRead > 16_000) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'green',
          severity: 'medium',
          title: 'Uncompressed HTML payload transferred',
          filePath: headersFilePath,
          line: 1,
          description: `Document payload (${Math.round(params.bytesRead / 1024)} KB) was returned without gzip or brotli compression.`,
          evidence: `content-encoding: (missing), bytesRead: ${params.bytesRead}`,
          impact: 'Transfers 3x–5x more bytes over the network than necessary, increasing bandwidth and device radio energy usage.',
          recommendation: 'Enable Brotli (br) or Gzip compression on the web server or CDN.',
          originalSnippet: '# content-encoding header missing',
          proposedCode: 'Content-Encoding: br',
          resourceImpact: `Enabling Brotli/Gzip typically shrinks HTML transfer size by 65–80% (~${Math.round((params.bytesRead * 0.7) / 1024)} KB saved per load).`,
        })
      );
    }

    if (!params.headers['cache-control']) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'green',
          severity: 'low',
          title: 'Missing Cache-Control header on document response',
          filePath: headersFilePath,
          line: 1,
          description: 'No Cache-Control directive was returned to guide browser or edge caching.',
          evidence: 'Header cache-control was absent.',
          impact: 'Repeat visitors trigger unnecessary server recomputation and full network transfers.',
          recommendation: 'Define explicit Cache-Control policies appropriate for your content freshness requirements.',
          originalSnippet: '# cache-control header missing',
          proposedCode: 'Cache-Control: public, max-age=0, must-revalidate',
        })
      );
    }

    const headMatch = params.body.match(/<head[\s\S]*?<\/head>/i);
    if (headMatch) {
      const blockingScripts = (
        headMatch[0].match(/<script\b(?![^>]*(?:\bdefer\b|\basync\b|type=["']module["']))[^>]*\bsrc=/gi) || []
      ).length;
      if (blockingScripts > 0) {
        const line = findLineNumber(params.body, /<script\b[^>]*\bsrc=/i);
        findings.push(
          makeFinding({
            idSuffix: nextId(),
            agent: 'green',
            severity: 'medium',
            title: `${blockingScripts} render-blocking script(s) found in <head>`,
            filePath: htmlFilePath,
            line,
            description: `Detected ${blockingScripts} external <script> tag(s) inside <head> without defer, async, or type="module".`,
            evidence: `${blockingScripts} synchronous <script src=...> tag(s) in <head>.`,
            impact: 'Blocks HTML parsing and delays visual rendering while scripts download and execute.',
            recommendation: 'Add the defer attribute (or use ES modules) on non-critical head scripts.',
            originalSnippet: '<script src="..."></script>',
            proposedCode: '<script src="..." defer></script>',
            resourceImpact: 'Eliminates parser-blocking stalls during initial page load.',
          })
        );
      }
    }

    if (params.bytesRead > 250_000) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'green',
          severity: 'medium',
          title: `Large initial HTML document (${Math.round(params.bytesRead / 1024)} KB)`,
          filePath: htmlFilePath,
          line: 1,
          description: `The initial HTML payload is ${Math.round(params.bytesRead / 1024)} KB, exceeding the 250 KB efficiency guideline.`,
          evidence: `HTML bytes read: ${params.bytesRead}`,
          impact: 'Increases main-thread parsing CPU, memory allocation, and mobile network transfer energy.',
          recommendation: 'Move large inline scripts/styles or base64 data URIs into external cacheable assets and lazy-load offscreen content.',
          originalSnippet: `Document size: ${Math.round(params.bytesRead / 1024)} KB`,
          proposedCode: '<!-- Split inline assets and lazy-load non-critical media -->',
          resourceImpact: 'Reduces initial DOM parse time and memory footprint.',
        })
      );
    }
  }

  // --- MODULE 3: QA, FUNCTIONAL & UI/UX ACCESSIBILITY AGENT ---
  if (params.enabledAgents.includes('qa')) {
    if (params.status >= 400) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'qa',
          severity: params.status >= 500 ? 'critical' : 'high',
          title: `HTTP error status returned (${params.status})`,
          filePath: headersFilePath,
          line: 1,
          description: `Requesting ${params.finalUrl} returned HTTP ${params.status}.`,
          evidence: `HTTP status ${params.status} from ${params.finalUrl}`,
          impact: 'Users or automated monitors cannot load the target page successfully.',
          recommendation: 'Verify route configuration, server health, and error handling for this endpoint.',
          originalSnippet: `HTTP ${params.status}`,
          proposedCode: 'HTTP 200 OK',
          reproductionSteps: `Navigate to ${params.requestedUrl}.`,
          expectedResult: 'HTTP 200 OK response with valid HTML content.',
          actualResult: `HTTP ${params.status} response.`,
        })
      );
    }

    const titleMatch = params.body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (!titleMatch || !titleMatch[1].trim()) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'qa',
          severity: 'medium',
          title: 'Missing or empty <title> element',
          filePath: htmlFilePath,
          line: findLineNumber(params.body, /<head/i),
          description: 'Document does not define a non-empty <title> element.',
          evidence: 'No non-empty <title> found in HTML.',
          impact: 'Degrades browser tab usability, screen-reader orientation, and search indexing.',
          recommendation: 'Add a descriptive, unique <title> inside <head>.',
          originalSnippet: '<head>',
          proposedCode: '<head>\n  <title>Descriptive Page Title</title>',
          expectedResult: 'Page includes a meaningful <title>.',
          actualResult: 'No non-empty <title> detected.',
        })
      );
    }

    if (!/<meta[^>]+name=["']viewport["']/i.test(params.body)) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'qa',
          severity: 'medium',
          title: 'Missing responsive viewport meta tag',
          filePath: htmlFilePath,
          line: findLineNumber(params.body, /<head/i),
          description: 'The HTML document omits <meta name="viewport" content="width=device-width, initial-scale=1">.',
          evidence: 'No <meta name="viewport"> tag detected.',
          impact: 'Mobile browsers render the page zoomed out at desktop width, harming readability and touch usability.',
          recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0" /> inside <head>.',
          originalSnippet: '<head>',
          proposedCode: '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
          expectedResult: 'Responsive mobile viewport meta tag present.',
          actualResult: 'Viewport meta tag missing.',
        })
      );
    }

    if (!/<html[^>]*\blang=["'][a-z]{2,}/i.test(params.body)) {
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'qa',
          severity: 'low',
          title: 'Missing lang attribute on <html> element',
          filePath: htmlFilePath,
          line: findLineNumber(params.body, /<html/i),
          description: 'The root <html> tag does not declare a language attribute (WCAG 3.1.1).',
          evidence: '<html> tag missing lang="..." attribute.',
          impact: 'Screen readers may use the wrong pronunciation profile.',
          recommendation: 'Add lang="en" (or the page primary language) to the <html> element.',
          originalSnippet: '<html>',
          proposedCode: '<html lang="en">',
        })
      );
    }

    const imgTags = params.body.match(/<img\b[^>]*>/gi) || [];
    const imgsMissingAlt = imgTags.filter((tag) => !/\balt\s*=/i.test(tag));
    if (imgsMissingAlt.length > 0) {
      const line = findLineNumber(params.body, /<img\b/i);
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'qa',
          severity: 'medium',
          title: `${imgsMissingAlt.length} image(s) missing alt attribute`,
          filePath: htmlFilePath,
          line,
          description: `Found ${imgsMissingAlt.length} of ${imgTags.length} <img> element(s) without an alt attribute (WCAG 1.1.1).`,
          evidence: imgsMissingAlt.slice(0, 2).join('\n'),
          impact: 'Assistive technologies cannot convey image meaning to visually impaired users.',
          recommendation: 'Provide concise descriptive alt text for informative images, or alt="" for decorative images.',
          originalSnippet: imgsMissingAlt[0] || '<img src="...">',
          proposedCode: '<img src="..." alt="Descriptive image text" />',
        })
      );
    }

    const jsHrefMatches = params.body.match(/href=["']\s*javascript:/gi) || [];
    if (jsHrefMatches.length > 0) {
      const line = findLineNumber(params.body, /href=["']\s*javascript:/i);
      findings.push(
        makeFinding({
          idSuffix: nextId(),
          agent: 'qa',
          severity: 'medium',
          title: `${jsHrefMatches.length} anchor link(s) use javascript: URLs`,
          filePath: htmlFilePath,
          line,
          description: 'Anchor links using javascript: pseudo-URLs break middle-click navigation, accessibility semantics, and strict CSP.',
          evidence: `Detected ${jsHrefMatches.length} javascript: href occurrence(s) starting near line ${line}.`,
          impact: 'Breaks keyboard/link expectations and conflicts with strict Content-Security-Policy.',
          recommendation: 'Replace javascript: links with semantic <button type="button"> controls or real URL routes.',
          originalSnippet: '<a href="javascript:void(0)">Action</a>',
          proposedCode: '<button type="button">Action</button>',
        })
      );
    }
  }

  const detectedFrameworks: string[] = [];
  if (/__NEXT_DATA__|_next\/static/i.test(params.body)) detectedFrameworks.push('Next.js');
  if (/data-reactroot|react-dom|__REACT/i.test(params.body)) detectedFrameworks.push('React');
  if (/wp-content|wp-includes/i.test(params.body)) detectedFrameworks.push('WordPress');
  if (/tailwind/i.test(params.body)) detectedFrameworks.push('Tailwind CSS');

  const project: ProjectMetadata = {
    name: parsedFinal.hostname,
    stableKey: `url:${parsedFinal.origin}${parsedFinal.pathname === '/' ? '' : parsedFinal.pathname}`,
    sourceType: 'url',
    targetUrl: params.finalUrl,
    branch: 'live-url',
    languages: ['HTML'],
    frameworks: detectedFrameworks.length > 0 ? detectedFrameworks : ['Web Application'],
    entryPoints: [htmlFilePath, headersFilePath],
    fileCount: files.length,
    totalLines: files.reduce((s, f) => s + f.lineCount, 0),
    importedAt: new Date().toISOString(),
  };

  const telemetry: UrlScanTelemetry = {
    requestedUrl: params.requestedUrl,
    finalUrl: params.finalUrl,
    status: params.status,
    durationMs: params.durationMs,
    bytesRead: params.bytesRead,
    redirectCount: params.redirectCount,
    httpsEnforced,
    compression: params.headers['content-encoding'] || null,
    securityHeadersPresent,
    securityHeadersMissing,
  };

  return { project, files, findings, telemetry };
}

/**
 * Fetches an explicitly authorized external URL with SSRF protection and audits it safely.
 */
export async function runSafeWebsiteUrlAudit(params: {
  url: string;
  authorized: boolean;
  enabledAgents: AgentType[];
}) {
  if (!params.authorized) {
    throw new Error(
      'Explicit target authorization is required before scanning a website URL.'
    );
  }

  const fetched = await safeExternalFetch({
    rawUrl: params.url,
    timeoutMs: 12_000,
    maxRedirects: 5,
    maxBytes: 1_500_000,
  });

  return auditWebsiteResponse({
    requestedUrl: params.url,
    finalUrl: fetched.finalUrl,
    status: fetched.status,
    headers: fetched.headers,
    setCookieHeaders: fetched.setCookieHeaders,
    body: fetched.body,
    bytesRead: fetched.bytesRead,
    durationMs: fetched.durationMs,
    redirectCount: fetched.redirectChain.length,
    enabledAgents: params.enabledAgents,
  });
}
