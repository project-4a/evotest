import React from 'react';
import {
  ArrowLeft,
  Cloud,
  CloudOff,
  Database,
  Loader2,
  LogIn,
  Menu,
  Play,
  Upload,
} from 'lucide-react';
import type { MemoryBackendMode, ProjectMetadata, WorkspaceSection } from '../types/evotest';

const SECTION_TITLES: Record<WorkspaceSection, string> = {
  overview: 'Overview',
  projects: 'Projects',
  runs: 'Testing Runs',
  findings: 'Findings',
  security: 'Security',
  green: 'Code Optimisation',
  qa: 'Functional QA',
  memory: 'Memory & History',
  reports: 'Reports',
  settings: 'Settings',
};

interface TopBarProps {
  activeSection: WorkspaceSection;
  project: ProjectMetadata | null;
  isRunning: boolean;
  canGoBack: boolean;
  onGoBack: () => void;
  onPrimaryAction: () => void;
  cloudUser: { email: string | null; displayName: string | null } | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  memoryBackendMode: MemoryBackendMode;
  memoryBackendShortLabel: string;
  onSignIn: () => void;
  onOpenSettings: () => void;
  onOpenMobileNav: () => void;
}

export function TopBar({
  activeSection,
  project,
  isRunning,
  canGoBack,
  onGoBack,
  onPrimaryAction,
  cloudUser,
  cloudSyncStatus,
  memoryBackendMode,
  memoryBackendShortLabel,
  onSignIn,
  onOpenSettings,
  onOpenMobileNav,
}: TopBarProps) {
  const isCompanyDb = memoryBackendMode === 'company_api';
  const isConnected = isCompanyDb || Boolean(cloudUser);

  return (
    <header className="h-14 bg-white dark:bg-[#0F1420] border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md"
        >
          <Menu className="w-5 h-5" />
        </button>

        {canGoBack && (
          <button
            type="button"
            onClick={onGoBack}
            aria-label="Go back"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back</span>
          </button>
        )}

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline font-medium text-slate-500 dark:text-slate-400 truncate max-w-[140px] md:max-w-[220px]">
            {project ? project.name : 'Fresh Session'}
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
            /
          </span>
          <h1 className="font-display font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            {SECTION_TITLES[activeSection]}
          </h1>
          {project && (
            <span className="hidden md:inline text-xs font-mono text-slate-400 dark:text-slate-500 whitespace-nowrap">
              · {project.branch}
            </span>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {isConnected ? (
          <button
            type="button"
            onClick={onOpenSettings}
            title={`Memory backend: ${memoryBackendShortLabel}`}
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {cloudSyncStatus === 'syncing' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400" />
            ) : cloudSyncStatus === 'error' ? (
              <CloudOff className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            ) : isCompanyDb ? (
              <Database className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
            <span className="max-w-[170px] truncate">
              {cloudSyncStatus === 'syncing'
                ? 'Syncing'
                : isCompanyDb
                  ? memoryBackendShortLabel
                  : memoryBackendMode === 'custom_firebase'
                    ? memoryBackendShortLabel
                    : cloudUser?.displayName || cloudUser?.email}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {memoryBackendMode === 'custom_firebase'
                ? `Sign in (${memoryBackendShortLabel})`
                : 'Sign in to Sync'}
            </span>
            <span className="sm:hidden">Sync</span>
          </button>
        )}

        {(project || activeSection !== 'overview') && (
          <button
            type="button"
            onClick={onPrimaryAction}
            disabled={isRunning}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="hidden sm:inline">Running Agents</span>
                <span className="sm:hidden">Running</span>
              </>
            ) : project ? (
              <>
                <Play className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Run Verification</span>
                <span className="sm:hidden">Run</span>
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Import Project</span>
                <span className="sm:hidden">Import</span>
              </>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
