import React from 'react';
import {
  ArrowLeft,
  Cloud,
  CloudOff,
  Database,
  Loader2,
  LogOut,
  Menu,
  Play,
  Upload,
  User,
} from 'lucide-react';
import type { MemoryBackendMode, ProjectMetadata, WorkspaceSection } from '../types/evotest';
import type { UserSession } from './OnboardingGate';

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
  userSession: UserSession;
  cloudUser: { email: string | null; displayName: string | null } | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  memoryBackendMode: MemoryBackendMode;
  memoryBackendShortLabel: string;
  onSignIn: () => void;
  onSignOut: () => void;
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
  userSession,
  cloudUser,
  cloudSyncStatus,
  memoryBackendMode,
  memoryBackendShortLabel,
  onSignIn,
  onSignOut,
  onOpenSettings,
  onOpenMobileNav,
}: TopBarProps) {
  const isCompanyDb = memoryBackendMode === 'company_api';
  const isConnected = isCompanyDb || Boolean(cloudUser);

  const sessionModeLabel =
    userSession.mode === 'google'
      ? 'Google'
      : userSession.mode === 'github'
        ? 'GitHub'
        : 'Guest';

  return (
    <header className="h-14 bg-white dark:bg-[#0A0A0A] border-b border-black/[0.08] dark:border-white/10 px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 text-[#52525B] hover:text-[#09090b] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA] rounded-lg"
        >
          <Menu className="w-5 h-5" />
        </button>

        {canGoBack && (
          <button
            type="button"
            onClick={onGoBack}
            aria-label="Go back"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] hover:bg-black/[0.05] dark:hover:bg-white/10 border border-black/[0.08] dark:border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#09090b] dark:focus-visible:ring-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back</span>
          </button>
        )}

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline font-medium text-[#52525B] dark:text-[#A1A1AA] truncate max-w-[140px] md:max-w-[220px]">
            {project ? project.name : 'Fresh Session'}
          </span>
          <span className="hidden sm:inline text-zinc-300 dark:text-zinc-700" aria-hidden="true">
            /
          </span>
          <h1 className="font-display font-semibold text-[#09090b] dark:text-[#FAFAFA] whitespace-nowrap truncate">
            {SECTION_TITLES[activeSection]}
          </h1>
          {project && (
            <span className="hidden md:inline text-xs font-mono text-[#52525B] dark:text-zinc-500 whitespace-nowrap">
              · {project.branch}
            </span>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Session indicator */}
        <button
          type="button"
          onClick={isConnected ? onOpenSettings : onSignIn}
          title={
            isConnected
              ? `Signed in as ${userSession.name} (${sessionModeLabel}) · ${memoryBackendShortLabel}`
              : `${userSession.name} (${sessionModeLabel}) · Click to enable cloud sync`
          }
          className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-black/[0.03] dark:bg-[#111113] hover:bg-black/[0.06] dark:hover:bg-white/10 border border-black/[0.08] dark:border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isConnected ? (
            cloudSyncStatus === 'syncing' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#09090b] dark:text-white" />
            ) : cloudSyncStatus === 'error' ? (
              <CloudOff className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            ) : isCompanyDb ? (
              <Database className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            )
          ) : (
            <User className="w-3.5 h-3.5 text-[#52525B] dark:text-[#A1A1AA]" />
          )}
          <span className="max-w-[150px] truncate">
            {cloudSyncStatus === 'syncing'
              ? 'Syncing...'
              : isCompanyDb
                ? memoryBackendShortLabel
                : cloudUser?.displayName || cloudUser?.email || userSession.name}
          </span>
          <span className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] font-normal">
            · {sessionModeLabel}
          </span>
        </button>

        {/* Sign Out button */}
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA] hover:bg-black/[0.05] dark:hover:bg-white/10 border border-black/[0.08] dark:border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>

        {(project || activeSection !== 'overview') && (
          <button
            type="button"
            onClick={onPrimaryAction}
            disabled={isRunning}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
