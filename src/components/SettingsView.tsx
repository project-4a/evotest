import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FileUp,
  Flame,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { apiUrl } from '../lib/apiClient';
import {
  createTeamInviteLink,
  getMemoryBackendLabel,
  smartDetectMemoryInput,
  testCompanyDbConnection,
} from '../lib/memoryBackend';
import { testCustomFirebaseConnection } from '../lib/firebase';
import type {
  HistoricalSessionRecord,
  LocalAiStatus,
  MemoryBackendConfig,
  SelfTestReport,
  SupportedModel,
  UserPreferences,
  ZeroCostConfig,
} from '../types/evotest';

export interface SystemHealthStatus {
  zeroCost: ZeroCostConfig;
  externalAiQuota: { paused: boolean; reason: string | null; resumeAt: string | null };
  localAi: LocalAiStatus;
  historyStats?: {
    totalProjects: number;
    totalSessions: number;
    totalFindings: number;
    totalPatchDecisions: number;
    selfTestRuns: number;
  };
}

interface SettingsViewProps {
  preferences: UserPreferences;
  onUpdatePreferences: (next: UserPreferences) => void;
  onToggleTheme: () => void;
  memoryBackend: MemoryBackendConfig;
  defaultFirebaseProjectId: string;
  onSaveMemoryBackend: (next: MemoryBackendConfig) => Promise<void>;
  onResetMemoryBackend: () => Promise<void>;
  cloudUser: { uid: string; email: string | null; displayName: string | null } | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  cloudError: string | null;
  syncedSessionsCount: number;
  ltmCount: number;
  geminiConfigured: boolean | null;
  systemHealth: SystemHealthStatus | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onForceSync: () => void;
  onRefreshCompanyDb: () => void;
}

export function SettingsView({
  preferences,
  onUpdatePreferences,
  onToggleTheme,
  memoryBackend,
  defaultFirebaseProjectId,
  onSaveMemoryBackend,
  onResetMemoryBackend,
  cloudUser,
  cloudSyncStatus,
  cloudError,
  syncedSessionsCount,
  ltmCount,
  geminiConfigured,
  systemHealth,
  onSignIn,
  onSignOut,
  onForceSync,
  onRefreshCompanyDb,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawInput, setRawInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [inlineToken, setInlineToken] = useState('');
  const [showInlineToken, setShowInlineToken] = useState(false);
  const [rememberToken, setRememberToken] = useState(false);
  const [showApiContract, setShowApiContract] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [activeGuide, setActiveGuide] = useState<'firebase' | 'env' | 'team' | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [selfTestRunning, setSelfTestRunning] = useState(false);
  const [selfTestReport, setSelfTestReport] = useState<SelfTestReport | null>(null);
  const [selfTestHistory, setSelfTestHistory] = useState<HistoricalSessionRecord[]>([]);
  const [selfTestError, setSelfTestError] = useState<string | null>(null);

  const loadSelfTestHistory = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/self-test/history'));
      if (!res.ok) return;
      const data = (await res.json()) as { runs?: HistoricalSessionRecord[] };
      if (Array.isArray(data.runs)) {
        setSelfTestHistory(data.runs);
      }
    } catch {
      // Backend may not be running in static-only preview
    }
  }, []);

  useEffect(() => {
    loadSelfTestHistory();
  }, [loadSelfTestHistory]);

  const handleRunSelfTest = async () => {
    setSelfTestRunning(true);
    setSelfTestError(null);
    try {
      const res = await fetch(apiUrl('/api/self-test/run'), { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'EvoTest self-test failed.');
      }
      setSelfTestReport(data as SelfTestReport);
      await loadSelfTestHistory();
    } catch (err) {
      setSelfTestError(err instanceof Error ? err.message : 'Unable to run EvoTest self-test.');
    } finally {
      setSelfTestRunning(false);
    }
  };

  const activeMeta = useMemo(
    () => getMemoryBackendLabel(memoryBackend, defaultFirebaseProjectId),
    [memoryBackend, defaultFirebaseProjectId]
  );

  // Live zero-click auto-detection as user drops a file or pastes anything
  const detected = useMemo(() => {
    if (!rawInput.trim()) return null;
    return smartDetectMemoryInput(rawInput);
  }, [rawInput]);

  const handleReadFile = async (file: File) => {
    if (file.size > 256 * 1024) {
      setFeedback({ ok: false, message: 'Config file is too large (max 256 KB).' });
      return;
    }
    const text = await file.text();
    setRawInput(text);
    setFeedback(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleReadFile(file);
    }
  };

  const handleInstantConnect = async () => {
    if (!detected || !detected.ok) return;
    setConnecting(true);
    setFeedback(null);
    try {
      if (detected.kind === 'custom_firebase') {
        const probe = await testCustomFirebaseConnection(detected.config);
        await onSaveMemoryBackend({
          ...memoryBackend,
          mode: 'custom_firebase',
          customFirebase: detected.config,
        });
        setRawInput('');
        setFeedback({
          ok: probe.ok,
          message: probe.ok
            ? `Connected to Firebase project "${detected.config.projectId}". Sign in with Google below to start syncing.`
            : `Saved Firebase project "${detected.config.projectId}" (${probe.message})`,
        });
      } else {
        const finalConfig = {
          ...detected.config,
          apiToken: inlineToken.trim() || detected.config.apiToken,
          persistTokenLocally: rememberToken,
        };
        const probe = await testCompanyDbConnection(finalConfig);
        await onSaveMemoryBackend({
          ...memoryBackend,
          mode: 'company_api',
          companyDb: finalConfig,
        });
        setRawInput('');
        setInlineToken('');
        setFeedback({
          ok: probe.ok,
          message: probe.ok
            ? probe.message
            : `Saved endpoint (${finalConfig.baseUrl}), but health check returned: ${probe.message}`,
        });
      }
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof Error ? err.message : 'Unable to connect to memory backend.',
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleCopyTeamLink = async () => {
    const link = createTeamInviteLink(memoryBackend, window.location.href);
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedInvite(true);
      setFeedback({
        ok: true,
        message:
          'Copied 1-click team setup link (API tokens are never included). Share it with teammates to connect in one click.',
      });
      window.setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      setFeedback({ ok: false, message: 'Could not access clipboard in this browser context.' });
    }
  };

  const handleDownloadConfigFile = () => {
    const safeExport: MemoryBackendConfig =
      memoryBackend.mode === 'custom_firebase'
        ? { mode: 'custom_firebase', customFirebase: memoryBackend.customFirebase }
        : {
            mode: 'company_api',
            companyDb: memoryBackend.companyDb
              ? {
                  baseUrl: memoryBackend.companyDb.baseUrl,
                  workspaceId: memoryBackend.companyDb.workspaceId,
                }
              : undefined,
          };
    const blob = new Blob([JSON.stringify(safeExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'evotest-memory.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const isCustomActive = memoryBackend.mode !== 'default_firebase';

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
      {/* Memory Storage & Sync — 1-Step Instant Connect */}
      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#09090b] dark:text-[#FAFAFA] flex items-center gap-2">
              <Database className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA]" />
              Memory Storage &amp; Cloud Sync
            </h2>
            <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed max-w-2xl">
              Use the built-in cloud with 1-click Google sign-in, or connect your own Firebase /
              company database by dropping a single file or pasting your config.
            </p>
          </div>
        </div>

        {/* Current Active Store Banner */}
        <div className="p-4 rounded-xl bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-white dark:bg-[#111113] border border-black/10 dark:border-white/15 flex items-center justify-center shrink-0">
                {memoryBackend.mode === 'custom_firebase' ? (
                  <Flame className="w-4 h-4 text-amber-500" />
                ) : memoryBackend.mode === 'company_api' ? (
                  <Database className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA]" />
                ) : (
                  <Cloud className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#09090b] dark:text-[#FAFAFA] flex items-center gap-2">
                  <span>{activeMeta.title}</span>
                  <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                    ACTIVE
                  </span>
                </div>
                <div className="text-xs font-mono text-[#52525B] dark:text-[#A1A1AA] truncate">
                  {activeMeta.subtitle}
                  {memoryBackend.mode === 'company_api' &&
                    ` · workspace: ${memoryBackend.companyDb?.workspaceId || 'default'}`}
                  {' · '}
                  {syncedSessionsCount} sessions · {ltmCount} LTM
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {memoryBackend.mode === 'company_api' ? (
                <>
                  <button
                    type="button"
                    onClick={onRefreshCompanyDb}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white hover:bg-black/[0.04] dark:bg-[#111113] dark:hover:bg-white/10 border border-black/10 dark:border-white/15 rounded-lg transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Pull Latest
                  </button>
                  <button
                    type="button"
                    onClick={onForceSync}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-lg transition-colors"
                  >
                    Sync Session
                  </button>
                </>
              ) : cloudUser ? (
                <>
                  <button
                    type="button"
                    onClick={onForceSync}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white hover:bg-black/[0.04] dark:bg-[#111113] dark:hover:bg-white/10 border border-black/10 dark:border-white/15 rounded-lg transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sync Now
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-lg transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in with Google
                </button>
              )}
            </div>
          </div>

          {cloudUser && memoryBackend.mode !== 'company_api' && (
            <div className="text-[11px] font-mono text-[#52525B] dark:text-[#A1A1AA] pt-2 border-t border-black/[0.08] dark:border-white/10 flex items-center justify-between gap-2">
              <span>Signed in as {cloudUser.email}</span>
              <span>status: {cloudSyncStatus}</span>
            </div>
          )}

          {/* 1-Click Team Sharing Bar when using Own Firebase or Company DB */}
          {isCustomActive && (
            <div className="pt-2.5 border-t border-black/[0.08] dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                Onboarding teammates? Share a 1-click setup link so nobody has to configure it again.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyTeamLink}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-lg transition-colors"
                >
                  {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  {copiedInvite ? 'Copied Link' : 'Copy Team Link'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadConfigFile}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white hover:bg-black/[0.04] dark:bg-[#111113] dark:hover:bg-white/10 border border-black/10 dark:border-white/15 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export File
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFeedback(null);
                    onResetMemoryBackend();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA] border border-black/10 dark:border-white/15 rounded-lg transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Use Default
                </button>
              </div>
            </div>
          )}
        </div>

        {cloudError && (
          <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg">
            {cloudError}
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`p-3 text-xs rounded-lg border flex items-start gap-2 ${
              feedback.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Zero-Friction Instant Connect Dropzone & Smart Paste */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                Connect Your Own Firebase or Company Database
              </h3>
              <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
                Just drop your <code className="font-mono">.env</code> /{' '}
                <code className="font-mono">firebase-config.json</code> or paste anything below —
                we auto-detect it for you.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white hover:bg-black/[0.04] dark:bg-[#111113] dark:hover:bg-white/10 border border-black/10 dark:border-white/15 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Choose File (.env / .json)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.env,.txt,.js,.ts"
              className="hidden"
              aria-label="Upload Firebase or company database config file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleReadFile(file);
                e.target.value = '';
              }}
            />
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed transition-colors ${
              isDragging
                ? 'border-[#09090b] dark:border-white bg-black/[0.04] dark:bg-white/[0.06]'
                : 'border-black/15 dark:border-white/15 bg-[#FAF9F6] dark:bg-[#09090b]'
            }`}
          >
            <textarea
              id="instant-connect-input"
              aria-label="Paste Firebase config, .env file, team invite link, or company API URL"
              rows={3}
              value={rawInput}
              onChange={(e) => {
                setRawInput(e.target.value);
                setFeedback(null);
              }}
              placeholder="Paste Firebase snippet, .env lines, team invite link, or https://memory.company.com/api — or drag & drop a config file here..."
              className="w-full p-3.5 text-xs font-mono bg-transparent text-[#09090b] dark:text-[#FAFAFA] placeholder:text-[#52525B] dark:placeholder:text-[#A1A1AA] focus:outline-none resize-y"
            />
          </div>

          {/* Instant Live Auto-Detection Result */}
          {detected && (
            <div
              className={`p-3.5 rounded-xl border space-y-3 ${
                detected.ok
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60'
                  : 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60'
              }`}
            >
              {detected.ok ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {detected.kind === 'custom_firebase' ? (
                        <Flame className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <Database className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                          Ready to connect: {detected.label}
                        </div>
                        <div className="text-[11px] font-mono text-[#52525B] dark:text-[#A1A1AA] truncate">
                          {detected.detail}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={connecting}
                      onClick={handleInstantConnect}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {connecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {connecting ? 'Connecting...' : 'Connect Now'}
                    </button>
                  </div>

                  {/* Only show optional Bearer token input if Company API detected without token in .env */}
                  {detected.kind === 'company_api' && !detected.config.apiToken && (
                    <div className="pt-2.5 border-t border-emerald-200/70 dark:border-emerald-900/50 flex flex-wrap items-center gap-3">
                      <div className="relative flex-1 min-w-[220px]">
                        <input
                          type={showInlineToken ? 'text' : 'password'}
                          value={inlineToken}
                          onChange={(e) => setInlineToken(e.target.value)}
                          placeholder="Optional Bearer API token (if your endpoint requires auth)"
                          autoComplete="off"
                          aria-label="Optional Bearer API token"
                          className="w-full pl-3 pr-9 py-1.5 text-xs font-mono bg-white dark:bg-[#111113] border border-black/15 dark:border-white/15 rounded-lg text-[#09090b] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#09090b] dark:focus:ring-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowInlineToken((prev) => !prev)}
                          aria-label={showInlineToken ? 'Hide token' : 'Show token'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#52525B] hover:text-[#09090b] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                        >
                          {showInlineToken ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberToken}
                          onChange={(e) => setRememberToken(e.target.checked)}
                          className="rounded border-black/20 dark:border-white/20 text-[#09090b] focus:ring-[#09090b] dark:focus:ring-white"
                        />
                        Remember token
                      </label>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-xs text-amber-800 dark:text-amber-300">{detected.error}</div>
              )}
            </div>
          )}

          {/* Capsule selector + expandable vertical arrow-down steps */}
          <div className="p-4 rounded-xl bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                Where to find your file or config
              </span>
              <a
                href="https://console.firebase.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#09090b] hover:opacity-75 dark:text-[#FAFAFA] dark:hover:opacity-80 underline underline-offset-2"
              >
                Open Firebase Console
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {(() => {
              const guides: Array<{
                id: 'firebase' | 'env' | 'team';
                label: string;
                icon: React.ComponentType<{ className?: string }>;
                steps: Array<{ title: string; detail: string }>;
              }> = [
                {
                  id: 'firebase',
                  label: 'Firebase',
                  icon: Flame,
                  steps: [
                    { title: 'Open Firebase Console', detail: 'Select your project at console.firebase.google.com' },
                    { title: 'Open Project Settings', detail: 'Click the gear icon (⚙) in the top-left sidebar → Project settings' },
                    { title: 'Scroll to Your apps', detail: 'Under the General tab, pick your Web app (</>) or register one' },
                    { title: 'Copy SDK config', detail: 'Select Config under SDK setup and configuration, then copy the firebaseConfig block' },
                    { title: 'Paste into Instant Connect', detail: 'Paste it in the box above and click Connect Now' },
                  ],
                },
                {
                  id: 'env',
                  label: '.env File',
                  icon: FileCode2,
                  steps: [
                    { title: 'Open your project folder', detail: 'Navigate to the root directory of your repository' },
                    { title: 'Locate .env or .env.local', detail: 'Contains FIREBASE_API_KEY / PROJECT_ID / APP_ID or EVOTEST_DB_URL' },
                    { title: 'Drop or pick the file', detail: 'Drag and drop it into the box above (or click Choose File) and hit Connect Now' },
                  ],
                },
                {
                  id: 'team',
                  label: 'Team Link',
                  icon: Link2,
                  steps: [
                    { title: 'Ask a connected teammate', detail: 'Any teammate already connected to your company memory store' },
                    { title: 'Copy Team Link', detail: 'They open Settings and click Copy Team Link (secrets are never included)' },
                    { title: 'Open the shared link', detail: 'A confirmation banner appears at the top of EvoTest' },
                    { title: 'Connect in 1 Click', detail: 'Click Connect in 1 Click to attach your browser immediately' },
                  ],
                },
              ];

              const selectedGuide = guides.find((g) => g.id === activeGuide) ?? null;

              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {guides.map((guide) => {
                      const Icon = guide.icon;
                      const isOpen = activeGuide === guide.id;
                      return (
                        <button
                          key={guide.id}
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setActiveGuide((prev) => (prev === guide.id ? null : guide.id))}
                          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#09090b] dark:focus-visible:ring-white ${
                            isOpen
                              ? 'bg-[#09090b] text-white border-[#09090b] dark:bg-white dark:text-[#09090b] dark:border-white shadow-xs'
                              : 'bg-white dark:bg-[#111113] text-[#09090b] dark:text-[#FAFAFA] border-black/10 dark:border-white/15 hover:bg-black/[0.04] dark:hover:bg-white/10'
                          }`}
                        >
                          <Icon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isOpen
                                ? 'text-white dark:text-[#09090b]'
                                : 'text-[#52525B] dark:text-[#A1A1AA]'
                            }`}
                          />
                          <span>{guide.label}</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-200 ${
                              isOpen
                                ? 'rotate-180 text-white/90 dark:text-[#09090b]/90'
                                : 'text-[#52525B] dark:text-[#A1A1AA]'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>

                  <AnimatePresence initial={false}>
                    {selectedGuide && (
                      <motion.div
                        key={selectedGuide.id}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="pt-2 flex flex-col items-stretch">
                          {selectedGuide.steps.map((step, idx) => (
                            <React.Fragment key={step.title}>
                              <div className="flex items-start gap-3 px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10">
                                <span className="w-5 h-5 rounded-full bg-black/[0.05] dark:bg-white/10 text-[#09090b] dark:text-[#FAFAFA] border border-black/10 dark:border-white/15 text-[11px] font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                                    {step.title}
                                  </div>
                                  <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
                                    {step.detail}
                                  </div>
                                </div>
                              </div>
                              {idx < selectedGuide.steps.length - 1 && (
                                <div className="flex justify-start pl-[22px] py-1" aria-hidden="true">
                                  <ArrowDown className="w-3.5 h-3.5 text-[#52525B] dark:text-[#A1A1AA]" />
                                </div>
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })()}
          </div>

          {/* Subtle collapsible backend contract reference for company engineers */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowApiContract((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] hover:text-[#09090b] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA] transition-colors"
            >
              {showApiContract ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              Building a Company Database adapter? View REST API spec &amp; .env keys
            </button>

            {showApiContract && (
              <div className="mt-2 p-3.5 rounded-lg bg-[#FAF9F6] dark:bg-[#09090b] border border-black/[0.08] dark:border-white/10 text-[11px] font-mono text-[#52525B] dark:text-[#A1A1AA] space-y-2">
                <div className="space-y-1">
                  <div className="font-sans font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                    REST Endpoints (PostgreSQL / MongoDB / Supabase)
                  </div>
                  <div><span className="text-emerald-600 dark:text-emerald-400">GET</span>    /health          → {'{ "ok": true }'}</div>
                  <div><span className="text-emerald-600 dark:text-emerald-400">GET</span>    /sessions        → {'{ "sessions": CloudSessionSummary[] }'}</div>
                  <div><span className="text-emerald-600 dark:text-emerald-400">GET</span>    /sessions/:id    → {'{ "session", "files", "findings" }'}</div>
                  <div><span className="text-[#09090b] dark:text-[#FAFAFA] font-semibold">PUT</span>    /sessions/:id    → Upsert session, files &amp; findings</div>
                  <div><span className="text-red-600 dark:text-red-400">DELETE</span> /sessions/:id    → Delete session</div>
                  <div><span className="text-emerald-600 dark:text-emerald-400">GET</span>    /ltm             → {'{ "experiences": LtmExperience[] }'}</div>
                  <div><span className="text-[#09090b] dark:text-[#FAFAFA] font-semibold">POST</span>   /ltm             → Append RL experience</div>
                </div>
                <div className="pt-2 border-t border-black/[0.08] dark:border-white/10 space-y-0.5">
                  <div className="font-sans font-semibold text-[#09090b] dark:text-[#FAFAFA]">
                    Supported .env Keys (drop any .env file)
                  </div>
                  <div>Firebase: FIREBASE_API_KEY, FIREBASE_PROJECT_ID, FIREBASE_APP_ID</div>
                  <div>Company API: EVOTEST_DB_URL, EVOTEST_WORKSPACE, EVOTEST_API_TOKEN</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Appearance & Model Selection */}
      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl divide-y divide-black/[0.08] dark:divide-white/10">
        <div className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
              Interface Theme
            </h3>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
              Smoothly switch between deep-black monochrome dark mode and clean light mode.
            </p>
          </div>

          <ThemeToggle
            theme={preferences.theme}
            onToggle={onToggleTheme}
            showLabels
            size="regular"
          />
        </div>

        <div className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
              Default Verification Model
            </h3>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
              All model inference runs strictly server-side through the EvoTest verification backend.{' '}
              {geminiConfigured === true
                ? 'Backend model connection is ready.'
                : geminiConfigured === false
                  ? 'Static analysis mode active until backend key is available.'
                  : ''}
            </p>
          </div>

          <select
            aria-label="Default verification model"
            value={preferences.defaultModel}
            onChange={(e) =>
              onUpdatePreferences({
                ...preferences,
                defaultModel: e.target.value as SupportedModel,
              })
            }
            className="px-3 py-2 text-xs font-medium bg-white dark:bg-[#0A0A0A] border border-black/15 dark:border-white/15 rounded-lg text-[#09090b] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#09090b] dark:focus:ring-white"
          >
            <option value="gemini-4-hydrogen">Gemini 4 Flash (Free Tier · Balanced Depth)</option>
            <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Free Tier · Low Latency)</option>
          </select>
        </div>
      </section>

      {/* Zero-Cost Guardrails & Hybrid AI Status (Read-Only, Zero API Key UI) */}
      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA] flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA]" />
              Zero-Cost Policy &amp; Hybrid AI Status
            </h3>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
              EvoTest defaults strictly to ₹0 / free operation. Paid services, paid-only AI models,
              and automatic upgrades are blocked unless explicitly enabled via server environment
              flags.
            </p>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
            ZERO-COST MODE ACTIVE
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10 space-y-1.5">
            <div className="font-semibold text-[#09090b] dark:text-[#FAFAFA]">Cost Guardrails</div>
            <div className="font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA] space-y-0.5">
              <div>ALLOW_PAID_SERVICES: {String(systemHealth?.zeroCost.allowPaidServices ?? false)}</div>
              <div>ALLOW_PAID_AI: {String(systemHealth?.zeroCost.allowPaidAi ?? false)}</div>
              <div>ALLOW_PAID_HOSTING: {String(systemHealth?.zeroCost.allowPaidHosting ?? false)}</div>
              <div>
                ALLOW_AUTOMATIC_UPGRADES:{' '}
                {String(systemHealth?.zeroCost.allowAutomaticUpgrades ?? false)}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10 space-y-1.5">
            <div className="font-semibold text-[#09090b] dark:text-[#FAFAFA]">Local AI &amp; Fallback</div>
            <div className="font-mono text-[11px] text-[#09090b] dark:text-[#FAFAFA]">
              {systemHealth?.localAi.provider || 'deterministic-local'} ·{' '}
              {systemHealth?.localAi.model || 'built-in'}
            </div>
            <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
              {systemHealth?.localAi.detail ||
                'Deterministic local triage and static analyzers are active with zero external cost.'}
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10 space-y-1.5">
            <div className="font-semibold text-[#09090b] dark:text-[#FAFAFA]">External Free-Tier AI</div>
            <div className="font-mono text-[11px] text-[#09090b] dark:text-[#FAFAFA]">
              {systemHealth?.externalAiQuota.paused
                ? 'PAUSED (Quota Reached)'
                : geminiConfigured
                  ? 'CONNECTED (Server-Side)'
                  : 'STATIC / LOCAL ONLY'}
            </div>
            <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
              {systemHealth?.externalAiQuota.reason ||
                'External Gemini API runs strictly server-side using free-tier models only. Quota exhaustion pauses external calls without upgrading.'}
            </p>
          </div>
        </div>
      </section>

      {/* EvoTest Self-Testing & Platform Health (Separated from User Projects) */}
      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#09090b] dark:text-[#FAFAFA]" />
              EvoTest Self-Testing &amp; Platform Health
            </h3>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
              Audits EvoTest&apos;s own codebase for security controls, performance metrics, and QA
              readiness. Stored strictly separate from user projects.
            </p>
          </div>
          <button
            type="button"
            disabled={selfTestRunning}
            onClick={handleRunSelfTest}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {selfTestRunning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Running Self-Test...
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Run EvoTest Self-Test
              </>
            )}
          </button>
        </div>

        {selfTestError && (
          <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/25 rounded-lg">
            {selfTestError}
          </div>
        )}

        {selfTestReport && (
          <div className="space-y-4 pt-2 border-t border-black/[0.08] dark:border-white/10">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
                <div className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                  {selfTestReport.summary.passed}
                </div>
                <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Passed</div>
              </div>
              <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
                <div className="font-mono text-base font-bold text-amber-700 dark:text-amber-300">
                  {selfTestReport.summary.warnings}
                </div>
                <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Warnings</div>
              </div>
              <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
                <div className="font-mono text-base font-bold text-red-700 dark:text-red-400">
                  {selfTestReport.summary.failed}
                </div>
                <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Failed</div>
              </div>
              <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
                <div className="font-mono text-base font-bold text-[#09090b] dark:text-[#FAFAFA]">
                  {selfTestReport.filesScanned}
                </div>
                <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Files Scanned</div>
              </div>
              <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
                <div className="font-mono text-base font-bold text-[#09090b] dark:text-[#FAFAFA]">
                  {selfTestReport.metrics.heapUsedMb} MB
                </div>
                <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Heap Used</div>
              </div>
              <div className="p-2.5 rounded-lg bg-black/[0.02] dark:bg-[#0A0A0A] border border-black/[0.08] dark:border-white/10">
                <div className="font-mono text-base font-bold text-[#09090b] dark:text-[#FAFAFA]">
                  {selfTestReport.durationMs} ms
                </div>
                <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Duration</div>
              </div>
            </div>

            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08] border border-black/[0.08] dark:border-white/10 rounded-lg overflow-hidden">
              {selfTestReport.checks.map((check) => (
                <div key={check.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[#09090b] dark:text-[#FAFAFA] flex items-center gap-2">
                      {check.status === 'pass' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : check.status === 'warn' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                      )}
                      <span>{check.name}</span>
                      <span className="font-mono text-[10px] uppercase text-[#52525B] dark:text-[#A1A1AA]">
                        {check.module}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] mt-0.5 pl-5">
                      {check.detail}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-[11px] uppercase shrink-0 ${
                      check.status === 'pass'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : check.status === 'warn'
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {check.status}
                  </span>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] italic">
              {selfTestReport.disclaimer}
            </p>
          </div>
        )}

        {selfTestHistory.length > 0 && (
          <div className="pt-2 border-t border-black/[0.08] dark:border-white/10 space-y-2">
            <div className="text-xs font-medium text-[#09090b] dark:text-[#FAFAFA]">
              Recent Self-Test Runs ({selfTestHistory.length})
            </div>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08] border border-black/[0.08] dark:border-white/10 rounded-lg text-xs">
              {selfTestHistory.slice(0, 5).map((run) => (
                <div key={run.id} className="px-3.5 py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-mono text-[#09090b] dark:text-[#FAFAFA]">{run.id}</span>
                    <span className="ml-2 text-[#52525B] dark:text-[#A1A1AA]">
                      {run.findingsCount} finding(s)
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA] shrink-0">
                    {new Date(run.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Execution Safety & Governance */}
      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA] flex items-center gap-2 mb-3">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          Execution Safety &amp; Data Sovereignty Guarantees
        </h3>
        <ul className="space-y-2 text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
          <li>
            • <span className="font-medium text-[#09090b] dark:text-[#FAFAFA]">Fresh Session Isolation:</span>{' '}
            Every new session starts with an empty Short-Term Memory (STM) index so source files
            never bleed across repositories.
          </li>
          <li>
            • <span className="font-medium text-[#09090b] dark:text-[#FAFAFA]">1-Click Team Memory Sovereignty:</span>{' '}
            Connect your own Firebase project or HTTPS Company Database API once, then share a team
            setup link so teammates connect in a single click.
          </li>
          <li>
            • <span className="font-medium text-[#09090b] dark:text-[#FAFAFA]">No Automatic Patch Application:</span>{' '}
            Agents only generate patch proposals. Code changes apply strictly after explicit
            developer approval and include instant rollback.
          </li>
        </ul>
      </section>
    </div>
  );
}
