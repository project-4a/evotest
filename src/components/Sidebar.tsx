import React from 'react';
import {
  Activity,
  Brain,
  CheckCircle2,
  Cloud,
  FileBarChart2,
  FolderGit2,
  LayoutGrid,
  Leaf,
  ListChecks,
  Plus,
  Settings,
  Shield,
  X,
} from 'lucide-react';
import type { WorkspaceSection } from '../types/evotest';

interface SidebarProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  counts: {
    all: number;
    security: number;
    green: number;
    qa: number;
  };
  onStartFreshSession: () => void;
  cloudUserEmail: string | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  memoryBackendLabel?: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activeItemRef?: React.RefObject<HTMLButtonElement | null>;
  introRevealState?: 'idle' | 'hidden' | 'revealing';
}

interface NavItem {
  id: WorkspaceSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
  group: 'workspace' | 'agents' | 'system';
}

export function Sidebar({
  activeSection,
  onSelectSection,
  counts,
  onStartFreshSession,
  cloudUserEmail,
  cloudSyncStatus,
  memoryBackendLabel,
  mobileOpen,
  onCloseMobile,
  activeItemRef,
  introRevealState = 'idle',
}: SidebarProps) {
  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid, group: 'workspace' },
    { id: 'projects', label: 'Projects', icon: FolderGit2, group: 'workspace' },
    { id: 'runs', label: 'Testing Runs', icon: Activity, group: 'workspace' },
    { id: 'findings', label: 'Findings', icon: ListChecks, count: counts.all, group: 'workspace' },
    { id: 'security', label: 'Security', icon: Shield, count: counts.security, group: 'agents' },
    { id: 'green', label: 'Code Optimisation', icon: Leaf, count: counts.green, group: 'agents' },
    { id: 'qa', label: 'Functional QA', icon: CheckCircle2, count: counts.qa, group: 'agents' },
    { id: 'memory', label: 'Memory & History', icon: Brain, group: 'system' },
    { id: 'reports', label: 'Reports', icon: FileBarChart2, group: 'system' },
    { id: 'settings', label: 'Settings', icon: Settings, group: 'system' },
  ];

  const handleNav = (id: WorkspaceSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const getRevealStyle = (delayMs: number): React.CSSProperties | undefined => {
    if (introRevealState === 'idle') return undefined;
    if (introRevealState === 'hidden') {
      return {
        opacity: 0,
        transform: 'translate3d(0, 12px, 0)',
        filter: 'blur(5px)',
        pointerEvents: 'none',
      };
    }
    return {
      opacity: 1,
      transform: 'translate3d(0, 0, 0)',
      filter: 'blur(0px)',
      transition: 'opacity 0.85s ease-out, transform 0.85s ease-out, filter 0.85s ease-out',
      transitionDelay: `${delayMs}ms`,
    };
  };

  const renderGroup = (
    title: string,
    group: NavItem['group'],
    attachActiveRef: boolean,
    groupDelayMs: number
  ) => {
    const items = navItems.filter((item) => item.group === group);
    return (
      <div className="mb-5">
        <div
          style={attachActiveRef ? getRevealStyle(groupDelayMs) : undefined}
          className="px-3 mb-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500"
        >
          {title}
        </div>
        <ul className="space-y-0.5">
          {items.map((item, idx) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <li
                key={item.id}
                style={attachActiveRef && !active ? getRevealStyle(groupDelayMs + idx * 25) : undefined}
              >
                <button
                  ref={attachActiveRef && active ? activeItemRef : undefined}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-[13px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#09090b] text-white dark:bg-white dark:text-[#09090b]'
                      : 'text-[#52525B] hover:text-[#09090b] hover:bg-black/[0.04] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active
                          ? 'text-white dark:text-[#09090b]'
                          : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && item.count > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        active
                          ? 'text-zinc-300 dark:text-zinc-600'
                          : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  const renderSidebarContent = (attachActiveRef: boolean) => (
    <div className="flex flex-col h-full bg-white dark:bg-[#0A0A0A] border-r border-black/[0.08] dark:border-white/10 w-60">
      <div
        style={attachActiveRef ? getRevealStyle(0) : undefined}
        className="h-14 px-4 flex items-center justify-between border-b border-black/[0.08] dark:border-white/10 shrink-0"
      >
        <button
          type="button"
          onClick={() => handleNav('overview')}
          className="font-display text-base font-bold tracking-tight text-[#09090b] dark:text-[#FAFAFA] whitespace-nowrap cursor-pointer"
        >
          EvoTest
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-[#52525B] hover:text-[#09090b] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA] rounded-lg"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav aria-label="Primary workspace navigation" className="flex-1 overflow-y-auto px-2.5 py-4">
        {renderGroup('Workspace', 'workspace', attachActiveRef, 30)}
        {renderGroup('Verification Agents', 'agents', attachActiveRef, 90)}
        {renderGroup('Intelligence & Reports', 'system', attachActiveRef, 140)}
      </nav>

      <div
        style={attachActiveRef ? getRevealStyle(180) : undefined}
        className="p-3 border-t border-black/[0.08] dark:border-white/10 space-y-2 shrink-0"
      >
        <button
          type="button"
          onClick={() => {
            onStartFreshSession();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-black/[0.03] hover:bg-black/[0.07] dark:bg-[#111113] dark:hover:bg-white/10 border border-black/[0.08] dark:border-white/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Fresh Session
        </button>

        <button
          type="button"
          onClick={() => handleNav('settings')}
          className="w-full flex items-center gap-2 px-2 py-1.5 text-left text-xs text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer"
        >
          <Cloud className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {memoryBackendLabel && memoryBackendLabel !== 'EvoTest Cloud'
              ? cloudSyncStatus === 'syncing'
                ? 'Syncing memory...'
                : cloudSyncStatus === 'error'
                  ? `Issue · ${memoryBackendLabel}`
                  : memoryBackendLabel
              : cloudUserEmail
                ? cloudSyncStatus === 'syncing'
                  ? 'Syncing to cloud...'
                  : cloudSyncStatus === 'error'
                    ? 'Cloud sync issue'
                    : `Synced · ${cloudUserEmail}`
                : 'Local session · Sign in to sync'}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{renderSidebarContent(true)}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{renderSidebarContent(false)}</div>
        </div>
      )}
    </>
  );
}
