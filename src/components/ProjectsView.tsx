import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Cloud,
  FileCode2,
  FolderGit2,
  GitBranch,
  Globe,
  Loader2,
  Play,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import JSZip from 'jszip';
import { apiUrl } from '../lib/apiClient';
import { analyzeProjectStructure, detectLanguageFromPath, sanitizeVirtualPath } from '../lib/staticAnalyzers';
import type {
  AgentType,
  CloudSessionSummary,
  ConflictResolution,
  Finding,
  HistoricalComparisonSummary,
  ProjectFile,
  ProjectMetadata,
  SupportedModel,
  UrlScanTelemetry,
} from '../types/evotest';

export interface UrlAuditCompletedPayload {
  sessionId: string;
  project: ProjectMetadata;
  files: ProjectFile[];
  findings: Finding[];
  conflicts: ConflictResolution[];
  analysisSummary: string;
  telemetry: UrlScanTelemetry;
  historicalComparison: HistoricalComparisonSummary;
}

interface ProjectsViewProps {
  project: ProjectMetadata | null;
  files: ProjectFile[];
  stmChunksCount: number;
  cloudSessions: CloudSessionSummary[];
  cloudUserEmail: string | null;
  defaultModel: SupportedModel;
  onProjectImported: (project: ProjectMetadata, files: ProjectFile[]) => void;
  onUrlAuditCompleted: (payload: UrlAuditCompletedPayload) => void;
  onLoadSampleProject: () => void;
  onResumeCloudSession: (sessionId: string) => void;
  onDeleteCloudSession: (sessionId: string) => void;
  onGoToRuns: () => void;
}

type ImportTab = 'upload' | 'github' | 'url' | 'cloud';

export function ProjectsView({
  project,
  files,
  stmChunksCount,
  cloudSessions,
  cloudUserEmail,
  defaultModel,
  onProjectImported,
  onUrlAuditCompleted,
  onLoadSampleProject,
  onResumeCloudSession,
  onDeleteCloudSession,
  onGoToRuns,
}: ProjectsViewProps) {
  const [activeTab, setActiveTab] = useState<ImportTab>('upload');
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [urlAuthorized, setUrlAuthorized] = useState(false);
  const [urlAgents, setUrlAgents] = useState<Record<AgentType, boolean>>({
    security: true,
    green: true,
    qa: true,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setLoading(true);

    try {
      const list = Array.from(fileList);
      const zipFile = list.find((f) => f.name.toLowerCase().endsWith('.zip'));

      if (zipFile) {
        if (zipFile.size > 10 * 1024 * 1024) {
          throw new Error('ZIP file exceeds the 10 MB limit.');
        }
        const buffer = await zipFile.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const base64 = btoa(binary);

        let serverHandled = false;
        try {
          const response = await fetch(apiUrl('/api/projects/upload-zip'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename: zipFile.name, base64 }),
          });
          if (
            response.ok &&
            (response.headers.get('content-type') || '').includes('application/json')
          ) {
            const data = await response.json();
            onProjectImported(data.project, data.files);
            serverHandled = true;
          }
        } catch {
          serverHandled = false;
        }

        if (serverHandled) return;

        // Browser-side ZIP extraction fallback (for static hosts like GitHub Pages)
        const archive = await JSZip.loadAsync(buffer);
        const extractedFiles: ProjectFile[] = [];
        let idx = 0;
        for (const [entryName, entry] of Object.entries(archive.files)) {
          if (entry.dir || extractedFiles.length >= 80) continue;
          const safePath = sanitizeVirtualPath(entryName);
          if (!safePath) continue;
          const content = (await entry.async('string')).replace(/\r\n/g, '\n');
          if (content.length > 180_000 || content.includes('\0')) continue;
          idx += 1;
          extractedFiles.push({
            id: `zip_${idx}_${safePath.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`,
            path: safePath,
            language: detectLanguageFromPath(safePath),
            content,
            originalContent: content,
            lineCount: content.split('\n').length,
          });
        }
        if (extractedFiles.length === 0) {
          throw new Error('No readable source files were found inside that ZIP archive.');
        }
        extractedFiles.sort((a, b) => a.path.localeCompare(b.path));
        const projName = zipFile.name.replace(/\.zip$/i, '') || 'uploaded-archive';
        const meta = analyzeProjectStructure(extractedFiles, projName, 'upload', 'local');
        onProjectImported(meta, extractedFiles);
        return;
      }

      // Direct multi-file source code upload
      const importedFiles: ProjectFile[] = [];
      for (let i = 0; i < list.length && importedFiles.length < 80; i++) {
        const f = list[i];
        if (f.size > 180_000) continue;
        const rawPath = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
        const safePath = sanitizeVirtualPath(rawPath);
        if (!safePath) continue;
        const content = (await f.text()).replace(/\r\n/g, '\n');
        if (content.includes('\0')) continue;
        importedFiles.push({
          id: `up_${i + 1}_${safePath.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`,
          path: safePath,
          language: detectLanguageFromPath(safePath),
          content,
          originalContent: content,
          lineCount: content.split('\n').length,
        });
      }

      if (importedFiles.length === 0) {
        throw new Error('No readable text or source files were found in the selection.');
      }

      importedFiles.sort((a, b) => a.path.localeCompare(b.path));
      const rootName = importedFiles[0].path.includes('/')
        ? importedFiles[0].path.split('/')[0]
        : 'local-upload';
      const meta = analyzeProjectStructure(importedFiles, rootName, 'upload', 'local');
      onProjectImported(meta, importedFiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGitHubImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!repoUrl.trim()) {
      setError('Enter a public GitHub repository URL (e.g. https://github.com/owner/repo) or owner/repo.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(apiUrl('/api/projects/github'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoUrl: repoUrl.trim(),
          branch: branch.trim() || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'GitHub repository import failed.');
      }
      onProjectImported(data.project, data.files);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub import failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleWebsiteUrlAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!targetUrl.trim()) {
      setError('Enter a valid http:// or https:// website URL to test.');
      return;
    }
    if (!urlAuthorized) {
      setError('Confirm that you are authorized to run non-destructive checks on this target URL.');
      return;
    }
    const enabledAgents = (['security', 'green', 'qa'] as AgentType[]).filter((a) => urlAgents[a]);
    if (enabledAgents.length === 0) {
      setError('Select at least one testing module.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(apiUrl('/api/testing/url-scan'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl.trim(),
          authorized: true,
          enabledAgents,
          model: defaultModel,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Website URL audit failed.');
      }
      onUrlAuditCompleted(data as UrlAuditCompletedPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Website URL audit failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-black/[0.08] dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-black/[0.04] dark:bg-white/[0.05] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setActiveTab('upload');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'upload'
                  ? 'bg-[#09090b] text-white dark:bg-white dark:text-[#09090b]'
                  : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA]'
              }`}
            >
              Upload ZIP or Files
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('github');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'github'
                  ? 'bg-[#09090b] text-white dark:bg-white dark:text-[#09090b]'
                  : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA]'
              }`}
            >
              GitHub Repository
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('url');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'url'
                  ? 'bg-[#09090b] text-white dark:bg-white dark:text-[#09090b]'
                  : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA]'
              }`}
            >
              Website URL Testing
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('cloud');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'cloud'
                  ? 'bg-[#09090b] text-white dark:bg-white dark:text-[#09090b]'
                  : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA]'
              }`}
            >
              Cloud Sessions ({cloudSessions.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onLoadSampleProject}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-black/[0.03] hover:bg-black/[0.07] dark:bg-white/[0.05] dark:hover:bg-white/10 border border-black/[0.1] dark:border-white/15 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            Load Sample Service (acme-billing-service)
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/25 rounded-lg"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {activeTab === 'upload' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFilesSelected(e.dataTransfer.files);
              }}
              className={`border border-dashed rounded-xl p-10 text-center transition-colors ${
                dragActive
                  ? 'border-[#09090b] dark:border-white bg-black/[0.04] dark:bg-white/[0.06]'
                  : 'border-black/15 dark:border-white/15 bg-black/[0.02] dark:bg-[#0A0A0A]'
              }`}
            >
              <Upload className="w-6 h-6 text-[#52525B] dark:text-[#A1A1AA] mx-auto mb-3" />
              <p className="text-sm font-medium text-[#09090b] dark:text-[#FAFAFA]">
                Drop a project ZIP archive or source files here
              </p>
              <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                Supports .zip (up to 10 MB) or individual .ts, .tsx, .js, .py, .go, .java, .sql
                files. Path traversal and build directories are automatically filtered.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".zip,.ts,.tsx,.js,.jsx,.py,.go,.rs,.java,.sql,.json,.yml,.yaml,.html,.css,.sh"
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="sr-only"
                aria-label="Select project ZIP or source files"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Unpacking archive...
                  </>
                ) : (
                  'Choose ZIP or Source Files'
                )}
              </button>
            </div>
          )}

          {activeTab === 'github' && (
            <form onSubmit={handleGitHubImport} className="space-y-4 max-w-2xl">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="github-repo-url"
                    className="block text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] mb-1.5"
                  >
                    Public GitHub Repository URL or Slug
                  </label>
                  <input
                    id="github-repo-url"
                    type="text"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/owner/repository or owner/repo"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0A0A0A] border border-black/15 dark:border-white/15 rounded-lg text-[#09090b] dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-[#09090b] dark:focus:ring-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="github-branch"
                    className="block text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] mb-1.5"
                  >
                    Branch (optional)
                  </label>
                  <div className="relative">
                    <GitBranch className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="github-branch"
                      type="text"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      placeholder="default"
                      className="w-full pl-8 pr-3 py-2 text-sm bg-white dark:bg-[#0A0A0A] border border-black/15 dark:border-white/15 rounded-lg text-[#09090b] dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-[#09090b] dark:focus:ring-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Importing repository...
                    </>
                  ) : (
                    'Import Public Repository'
                  )}
                </button>
                <span className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  Fetches up to 30 source files directly from GitHub REST API.
                </span>
              </div>
            </form>
          )}

          {activeTab === 'url' && (
            <form onSubmit={handleWebsiteUrlAudit} className="space-y-4 max-w-2xl">
              <div>
                <label
                  htmlFor="website-target-url"
                  className="block text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] mb-1.5"
                >
                  Target Website URL (Non-Destructive Audit)
                </label>
                <div className="relative">
                  <Globe className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="website-target-url"
                    type="url"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="w-full pl-8 pr-3 py-2 text-sm bg-white dark:bg-[#0A0A0A] border border-black/15 dark:border-white/15 rounded-lg text-[#09090b] dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-[#09090b] dark:focus:ring-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#09090b] dark:text-[#FAFAFA]">
                <span className="text-[#52525B] dark:text-[#A1A1AA] font-medium">Modules:</span>
                {(
                  [
                    { id: 'security' as const, label: 'Security Headers & TLS' },
                    { id: 'green' as const, label: 'Green Computing & Latency' },
                    { id: 'qa' as const, label: 'QA / Accessibility / UI' },
                  ]
                ).map((item) => (
                  <label key={item.id} className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={urlAgents[item.id]}
                      onChange={() =>
                        setUrlAgents((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className="rounded border-black/20 dark:border-white/20 text-[#09090b] focus:ring-[#09090b] dark:focus:ring-white"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>

              <div className="p-3.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10 space-y-2.5">
                <label className="flex items-start gap-2.5 text-xs text-[#09090b] dark:text-[#FAFAFA] cursor-pointer select-none">
                  <input
                    id="url-auth-checkbox"
                    type="checkbox"
                    checked={urlAuthorized}
                    onChange={(e) => setUrlAuthorized(e.target.checked)}
                    className="mt-0.5 rounded border-black/20 dark:border-white/20 text-[#09090b] focus:ring-[#09090b] dark:focus:ring-white"
                  />
                  <span>
                    I confirm that I own or have explicit authorization to run safe, read-only
                    verification checks against this target URL.
                  </span>
                </label>
                <div className="flex items-start gap-2 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    SSRF-protected: localhost, private RFC1918 networks, link-local, and cloud
                    metadata endpoints are blocked before any network request is made. Only safe
                    HTTP GET inspection is performed.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Auditing live website...
                    </>
                  ) : (
                    'Run Authorized Website Audit'
                  )}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'cloud' && (
            <div>
              {!cloudUserEmail ? (
                <div className="text-sm text-[#52525B] dark:text-[#A1A1AA] py-4">
                  Sign in with Google from the top bar to view and resume your cloud-synced
                  verification sessions across devices.
                </div>
              ) : cloudSessions.length === 0 ? (
                <div className="text-sm text-[#52525B] dark:text-[#A1A1AA] py-4">
                  No cloud sessions saved yet. Import a project and run verification to sync it to
                  your account.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-black/[0.08] dark:border-white/10 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                        <th className="py-2 pr-4 font-medium">Project</th>
                        <th className="py-2 px-3 font-medium">Languages</th>
                        <th className="py-2 px-3 font-medium text-right">Findings</th>
                        <th className="py-2 px-3 font-medium text-right">Applied</th>
                        <th className="py-2 pl-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                      {cloudSessions.map((s) => (
                        <tr key={s.id}>
                          <td className="py-3 pr-4">
                            <div className="font-medium text-[#09090b] dark:text-[#FAFAFA] flex items-center gap-2">
                              <Cloud className="w-3.5 h-3.5 text-[#52525B] dark:text-[#A1A1AA]" />
                              {s.projectName}
                            </div>
                            <div className="text-xs font-mono text-[#52525B] dark:text-[#A1A1AA]">
                              {s.branch} · updated {new Date(s.updatedAt).toLocaleString()}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                            {s.languages.join(', ') || '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#09090b] dark:text-[#FAFAFA]">
                            {s.findingsCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {s.appliedPatchesCount}
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap space-x-3">
                            <button
                              type="button"
                              onClick={() => onResumeCloudSession(s.id)}
                              className="text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] underline underline-offset-4 hover:opacity-75 cursor-pointer"
                            >
                              Resume
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCloudSession(s.id)}
                              aria-label={`Delete session ${s.projectName}`}
                              className="inline-flex items-center text-xs text-zinc-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {project && (
        <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-black/[0.08] dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                Active Project Analysis · {project.name}
              </h3>
              <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5 font-mono tabular-nums">
                {project.fileCount} files · {project.totalLines} lines · {stmChunksCount} STM RAG chunks indexed
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToRuns}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Run Multi-Agent Verification
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-black/[0.08] dark:divide-white/10">
            <div className="p-5 space-y-4">
              <div>
                <div className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] mb-1">
                  Detected Languages
                </div>
                <div className="text-sm text-[#09090b] dark:text-[#FAFAFA]">
                  {project.languages.join(' · ') || 'None detected'}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] mb-1">
                  Frameworks & Tooling
                </div>
                <div className="text-sm text-[#09090b] dark:text-[#FAFAFA]">
                  {project.frameworks.length > 0 ? project.frameworks.join(' · ') : 'Standard library'}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] mb-1">
                  Detected Entry Points
                </div>
                <div className="space-y-1">
                  {project.entryPoints.length > 0 ? (
                    project.entryPoints.map((ep) => (
                      <div key={ep} className="font-mono text-xs text-[#09090b] dark:text-zinc-300">
                        {ep}
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-[#52525B] dark:text-[#A1A1AA]">All source files queued</div>
                  )}
                </div>
              </div>
            </div>

            <div className="md:col-span-2 p-5">
              <div className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] mb-3">
                Indexed Source Files ({files.length})
              </div>
              <div className="max-h-72 overflow-y-auto border border-black/[0.08] dark:border-white/10 rounded-lg divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {files.map((f) => (
                  <div
                    key={f.id}
                    className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="flex items-center gap-2 font-mono text-[#09090b] dark:text-[#FAFAFA] truncate">
                      <FileCode2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="truncate">{f.path}</span>
                    </span>
                    <span className="font-mono text-[#52525B] dark:text-[#A1A1AA] tabular-nums shrink-0">
                      {f.language} · {f.lineCount}L
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
