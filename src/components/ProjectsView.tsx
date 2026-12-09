import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Cloud,
  FileCode2,
  FolderGit2,
  GitBranch,
  Loader2,
  Play,
  Trash2,
  Upload,
} from 'lucide-react';
import JSZip from 'jszip';
import { analyzeProjectStructure, detectLanguageFromPath, sanitizeVirtualPath } from '../lib/staticAnalyzers';
import type { CloudSessionSummary, ProjectFile, ProjectMetadata } from '../types/evotest';

interface ProjectsViewProps {
  project: ProjectMetadata | null;
  files: ProjectFile[];
  stmChunksCount: number;
  cloudSessions: CloudSessionSummary[];
  cloudUserEmail: string | null;
  onProjectImported: (project: ProjectMetadata, files: ProjectFile[]) => void;
  onLoadSampleProject: () => void;
  onResumeCloudSession: (sessionId: string) => void;
  onDeleteCloudSession: (sessionId: string) => void;
  onGoToRuns: () => void;
}

type ImportTab = 'upload' | 'github' | 'cloud';

export function ProjectsView({
  project,
  files,
  stmChunksCount,
  cloudSessions,
  cloudUserEmail,
  onProjectImported,
  onLoadSampleProject,
  onResumeCloudSession,
  onDeleteCloudSession,
  onGoToRuns,
}: ProjectsViewProps) {
  const [activeTab, setActiveTab] = useState<ImportTab>('upload');
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('');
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
          const response = await fetch('/api/projects/upload-zip', {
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
      const response = await fetch('/api/projects/github', {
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

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-md">
            <button
              type="button"
              onClick={() => {
                setActiveTab('upload');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === 'upload'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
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
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === 'github'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              GitHub Repository
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('cloud');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === 'cloud'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Cloud Sessions ({cloudSessions.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onLoadSampleProject}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap"
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            Load Sample Service (acme-billing-service)
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-md"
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
              className={`border border-dashed rounded-lg p-10 text-center transition-colors ${
                dragActive
                  ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40'
              }`}
            >
              <Upload className="w-6 h-6 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Drop a project ZIP archive or source files here
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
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
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-md transition-colors"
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
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Public GitHub Repository URL or Slug
                  </label>
                  <input
                    id="github-repo-url"
                    type="text"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/owner/repository or owner/repo"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="github-branch"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Branch (optional)
                  </label>
                  <div className="relative">
                    <GitBranch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="github-branch"
                      type="text"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      placeholder="default"
                      className="w-full pl-8 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-md transition-colors"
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
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Fetches up to 30 source files directly from GitHub REST API.
                </span>
              </div>
            </form>
          )}

          {activeTab === 'cloud' && (
            <div>
              {!cloudUserEmail ? (
                <div className="text-sm text-slate-600 dark:text-slate-400 py-4">
                  Sign in with Google from the top bar to view and resume your cloud-synced
                  verification sessions across devices.
                </div>
              ) : cloudSessions.length === 0 ? (
                <div className="text-sm text-slate-600 dark:text-slate-400 py-4">
                  No cloud sessions saved yet. Import a project and run verification to sync it to
                  your account.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        <th className="py-2 pr-4 font-medium">Project</th>
                        <th className="py-2 px-3 font-medium">Languages</th>
                        <th className="py-2 px-3 font-medium text-right">Findings</th>
                        <th className="py-2 px-3 font-medium text-right">Applied</th>
                        <th className="py-2 pl-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {cloudSessions.map((s) => (
                        <tr key={s.id}>
                          <td className="py-3 pr-4">
                            <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                              <Cloud className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              {s.projectName}
                            </div>
                            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                              {s.branch} · updated {new Date(s.updatedAt).toLocaleString()}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400">
                            {s.languages.join(', ') || '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {s.findingsCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {s.appliedPatchesCount}
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap space-x-3">
                            <button
                              type="button"
                              onClick={() => onResumeCloudSession(s.id)}
                              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              Resume
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCloudSession(s.id)}
                              aria-label={`Delete session ${s.projectName}`}
                              className="inline-flex items-center text-xs text-slate-400 hover:text-red-600 dark:hover:text-red-400"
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
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Active Project Analysis · {project.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                {project.fileCount} files · {project.totalLines} lines · {stmChunksCount} STM RAG chunks indexed
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToRuns}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Run Multi-Agent Verification
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-5 space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Detected Languages
                </div>
                <div className="text-sm text-slate-900 dark:text-slate-100">
                  {project.languages.join(' · ') || 'None detected'}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Frameworks & Tooling
                </div>
                <div className="text-sm text-slate-900 dark:text-slate-100">
                  {project.frameworks.length > 0 ? project.frameworks.join(' · ') : 'Standard library'}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Detected Entry Points
                </div>
                <div className="space-y-1">
                  {project.entryPoints.length > 0 ? (
                    project.entryPoints.map((ep) => (
                      <div key={ep} className="font-mono text-xs text-slate-700 dark:text-slate-300">
                        {ep}
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-slate-500 dark:text-slate-400">All source files queued</div>
                  )}
                </div>
              </div>
            </div>

            <div className="md:col-span-2 p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
                Indexed Source Files ({files.length})
              </div>
              <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-md divide-y divide-slate-100 dark:divide-slate-800/80">
                {files.map((f) => (
                  <div
                    key={f.id}
                    className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="flex items-center gap-2 font-mono text-slate-800 dark:text-slate-200 truncate">
                      <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{f.path}</span>
                    </span>
                    <span className="font-mono text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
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
