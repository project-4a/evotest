import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { CheckCircle2, Loader2, LogOut, X } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { OverviewView } from './components/OverviewView';
import { ProjectsView, type UrlAuditCompletedPayload } from './components/ProjectsView';
import { TestingRunsView } from './components/TestingRunsView';
import { FindingsWorkspace } from './components/FindingsWorkspace';
import { PatchReviewModal } from './components/PatchReviewModal';
import { MemoryHistoryView } from './components/MemoryHistoryView';
import { ReportsView } from './components/ReportsView';
import { SettingsView, type SystemHealthStatus } from './components/SettingsView';
import { OnboardingGate, type UserSession } from './components/OnboardingGate';
import IntroSequence, { shouldPlayIntro } from './components/IntroSequence';
import { Floating3DParticles } from './components/Floating3DParticles';
import { apiUrl } from './lib/apiClient';
import {
  configureActiveFirebase,
  getActiveAuth,
  getDefaultFirebaseProjectId,
  githubProvider,
  googleProvider,
  testFirestoreConnection,
} from './lib/firebase';
import {
  deleteCompanySession,
  fetchCompanyLtm,
  fetchCompanySessions,
  getMemoryBackendLabel,
  loadCompanySession,
  loadMemoryBackendConfig,
  parseTeamInviteHash,
  resetMemoryBackendConfig,
  saveCompanyLtm,
  saveMemoryBackendConfig,
  syncCompanySession,
} from './lib/memoryBackend';
import {
  deleteCloudSession,
  ensureUserProfile,
  loadSessionFromCloud,
  saveLtmExperienceToCloud,
  saveUserPreferencesToCloud,
  subscribeToCloudSessions,
  subscribeToLtmExperiences,
  syncPatchActionToCloud,
  syncSessionToCloud,
} from './lib/cloudSync';
import {
  buildStmIndex,
  createRlExperience,
  createStmRetrievalLog,
  retrieveStmChunks,
  selectOptimalStrategy,
} from './lib/memoryEngine';
import {
  analyzeProjectStructure,
  applyPatchToFile,
  orchestrateFindings,
  runStaticAgentScan,
  validateAppliedPatch,
} from './lib/staticAnalyzers';
import { downloadBugReport, type BugReportFormat } from './lib/bugReport';
import { createSampleProjectFiles, SAMPLE_PROJECT_NAME } from './lib/sampleProject';
import type {
  AgentProgress,
  AgentType,
  CloudSessionSummary,
  ConflictResolution,
  Finding,
  HistoricalComparisonSummary,
  LtmExperience,
  MemoryBackendConfig,
  ProjectFile,
  ProjectMetadata,
  StmChunk,
  StmRetrievalLog,
  SupportedModel,
  UrlScanTelemetry,
  UserPreferences,
  ValidationResult,
  WorkspaceSection,
} from './types/evotest';

const USER_SESSION_STORAGE_KEY = 'evotest_user_session_v1';

function loadStoredUserSession(): UserSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserSession>;
    if (
      (parsed.mode === 'google' || parsed.mode === 'github' || parsed.mode === 'guest') &&
      typeof parsed.name === 'string' &&
      parsed.name.trim().length > 0
    ) {
      return {
        mode: parsed.mode,
        name: parsed.name,
        email: typeof parsed.email === 'string' ? parsed.email : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

const ACTIVE_SECTION_STORAGE_KEY = 'evotest_active_section_v1';
const VALID_WORKSPACE_SECTIONS: ReadonlySet<WorkspaceSection> = new Set<WorkspaceSection>([
  'overview',
  'projects',
  'runs',
  'findings',
  'security',
  'green',
  'qa',
  'memory',
  'reports',
  'settings',
]);

function loadStoredActiveSection(): WorkspaceSection {
  if (typeof window === 'undefined') return 'overview';
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_SECTION_STORAGE_KEY);
    if (raw && VALID_WORKSPACE_SECTIONS.has(raw as WorkspaceSection)) {
      return raw as WorkspaceSection;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'overview';
}

function createFreshSessionId(): string {
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createInitialAgentStates(): Record<AgentType | 'orchestrator', AgentProgress> {
  return {
    security: {
      agent: 'security',
      label: 'Security Agent',
      status: 'waiting',
      message: 'Ready to inspect source code for vulnerabilities',
      findingsCount: 0,
    },
    green: {
      agent: 'green',
      label: 'Green Computing Agent',
      status: 'waiting',
      message: 'Ready to evaluate resource efficiency and bottlenecks',
      findingsCount: 0,
    },
    qa: {
      agent: 'qa',
      label: 'Functional QA Agent',
      status: 'waiting',
      message: 'Ready to audit logic boundaries and runtime reliability',
      findingsCount: 0,
    },
    orchestrator: {
      agent: 'orchestrator',
      label: 'Central Orchestrator',
      status: 'waiting',
      message: 'Ready to verify, deduplicate, and resolve inter-agent conflicts',
      findingsCount: 0,
    },
  };
}

export default function App() {
  // First-visit onboarding session persisted in localStorage
  const [userSession, setUserSession] = useState<UserSession | null>(() => loadStoredUserSession());

  // Startup loading-screen intro: decide ONCE on first render (plays on every load, logged in or out)
  const [playIntro] = useState(() => shouldPlayIntro());
  const [introDone, setIntroDone] = useState(!playIntro);
  const [dashboardIntroRevealing, setDashboardIntroRevealing] = useState(false);
  const activeNavItemRef = useRef<HTMLButtonElement | null>(null);

  // Active session state — restore selected workspace page across refreshes in this tab session
  const [sessionId, setSessionId] = useState<string>(() => createFreshSessionId());
  const [activeSection, setActiveSection] = useState<WorkspaceSection>(() =>
    loadStoredActiveSection()
  );
  const [navHistory, setNavHistory] = useState<
    Array<{ section: WorkspaceSection; findingId: string | null }>
  >([]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [project, setProject] = useState<ProjectMetadata | null>(null);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [conflicts, setConflicts] = useState<ConflictResolution[]>([]);
  const [analysisSummary, setAnalysisSummary] = useState('');
  const [historicalComparison, setHistoricalComparison] =
    useState<HistoricalComparisonSummary | null>(null);
  const [urlTelemetry, setUrlTelemetry] = useState<UrlScanTelemetry | null>(null);

  // Dual-memory state (STM strictly session-scoped, LTM cloud-synced when signed in)
  const [stmChunks, setStmChunks] = useState<StmChunk[]>([]);
  const [stmRetrievals, setStmRetrievals] = useState<StmRetrievalLog[]>([]);
  const [localLtmExperiences, setLocalLtmExperiences] = useState<LtmExperience[]>([]);
  const [cloudLtmExperiences, setCloudLtmExperiences] = useState<LtmExperience[]>([]);

  // Testing run controls
  const [enabledAgents, setEnabledAgents] = useState<Record<AgentType, boolean>>({
    security: true,
    green: true,
    qa: true,
  });
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [agentStates, setAgentStates] = useState<Record<AgentType | 'orchestrator', AgentProgress>>(
    () => createInitialAgentStates()
  );

  // Code inspector & patch review modal
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [patchReviewFinding, setPatchReviewFinding] = useState<Finding | null>(null);
  const [isApplyingPatch, setIsApplyingPatch] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [signOutDialogOpen, setSignOutDialogOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  // Memory storage backend (Built-in EvoTest Cloud, Own Firebase Project, or Company DB API)
  const [memoryBackend, setMemoryBackend] = useState<MemoryBackendConfig>(() =>
    loadMemoryBackendConfig()
  );
  const [backendRevision, setBackendRevision] = useState(0);
  const [backendReady, setBackendReady] = useState(false);
  const [pendingTeamInvite, setPendingTeamInvite] = useState<MemoryBackendConfig | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseTeamInviteHash(window.location.hash);
  });

  // Cloud Sync (Firebase Auth + Firestore OR Company Database API)
  const [authReady, setAuthReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudSessions, setCloudSessions] = useState<CloudSessionSummary[]>([]);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>(
    'idle'
  );
  const [cloudError, setCloudError] = useState<string | null>(null);

  // Preferences & backend health (default to deep-black monochrome dark mode)
  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    let savedTheme: 'light' | 'dark' = 'dark';
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem('evotest_theme_v1');
      if (stored === 'dark' || stored === 'light') {
        savedTheme = stored;
      }
    }
    return {
      theme: savedTheme,
      defaultModel: 'gemini-4-hydrogen',
    };
  });
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [systemHealth, setSystemHealth] = useState<SystemHealthStatus | null>(null);

  const defaultFirebaseProjectId = getDefaultFirebaseProjectId();
  const backendMeta = useMemo(
    () => getMemoryBackendLabel(memoryBackend, defaultFirebaseProjectId),
    [memoryBackend, defaultFirebaseProjectId]
  );
  const isCompanyDbActive =
    memoryBackend.mode === 'company_api' && Boolean(memoryBackend.companyDb?.baseUrl);
  const effectiveCloudIdentity = isCompanyDbActive
    ? backendMeta.shortLabel
    : cloudUser?.email ?? null;

  const ltmExperiences = useMemo(() => {
    if (!cloudUser && !isCompanyDbActive) return localLtmExperiences;
    const seen = new Set<string>();
    const merged: LtmExperience[] = [];
    for (const exp of [...cloudLtmExperiences, ...localLtmExperiences]) {
      if (!seen.has(exp.id)) {
        seen.add(exp.id);
        merged.push(exp);
      }
    }
    return merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [cloudUser, isCompanyDbActive, cloudLtmExperiences, localLtmExperiences]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const navigateTo = useCallback(
    (nextSection: WorkspaceSection, nextFindingId?: string | null) => {
      const isFindingsScope =
        nextSection === 'findings' ||
        nextSection === 'security' ||
        nextSection === 'green' ||
        nextSection === 'qa';
      const resolvedFindingId =
        nextFindingId !== undefined
          ? nextFindingId
          : isFindingsScope
            ? selectedFindingId
            : null;

      if (nextSection === activeSection && resolvedFindingId === selectedFindingId) {
        return;
      }

      setNavHistory((prev) => [
        ...prev.slice(-49),
        { section: activeSection, findingId: selectedFindingId },
      ]);
      setActiveSection(nextSection);
      setSelectedFindingId(resolvedFindingId);
    },
    [activeSection, selectedFindingId]
  );

  const handleGoBack = useCallback(() => {
    if (navHistory.length > 0) {
      const previous = navHistory[navHistory.length - 1];
      setNavHistory((prev) => prev.slice(0, -1));
      setActiveSection(previous.section);
      setSelectedFindingId(previous.findingId);
      return;
    }
    if (selectedFindingId !== null) {
      setSelectedFindingId(null);
      return;
    }
    if (activeSection !== 'overview') {
      setActiveSection('overview');
    }
  }, [navHistory, selectedFindingId, activeSection]);

  const canGoBack =
    navHistory.length > 0 || selectedFindingId !== null || activeSection !== 'overview';

  const handleDownloadBugReport = useCallback(
    (format: BugReportFormat = 'markdown') => {
      if (findings.length === 0) {
        showToast('Run verification first to generate a downloadable bug report.');
        return;
      }
      const filename = downloadBugReport(format, {
        sessionId,
        project,
        files,
        findings,
        conflicts,
        analysisSummary,
        historicalComparison,
      });
      showToast(
        format === 'pdf'
          ? `Opened print dialog for ${filename}`
          : `Downloaded bug report: ${filename}`
      );
    },
    [sessionId, project, files, findings, conflicts, analysisSummary, historicalComparison, showToast]
  );

  // Persist selected workspace page for the current browser session so refresh restores it
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(ACTIVE_SECTION_STORAGE_KEY, activeSection);
    } catch {
      // Ignore storage access errors
    }
  }, [activeSection]);

  // Sync Tailwind dark class on <html> and persist locally
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('evotest_theme_v1', preferences.theme);
    }
  }, [preferences.theme]);

  // Detect 1-click team invite links even if the hash changes in an already-open tab
  useEffect(() => {
    const handleHashChange = () => {
      const invite = parseTeamInviteHash(window.location.hash);
      if (invite) {
        setPendingTeamInvite(invite);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Configure active Firebase instance when memoryBackend changes
  useEffect(() => {
    let cancelled = false;
    setBackendReady(false);
    const applyBackend = async () => {
      try {
        if (memoryBackend.mode === 'custom_firebase' && memoryBackend.customFirebase) {
          await configureActiveFirebase(memoryBackend.customFirebase);
        } else {
          await configureActiveFirebase(null);
        }
      } catch (err) {
        if (!cancelled) {
          setCloudError(
            err instanceof Error ? err.message : 'Failed to initialize custom Firebase config.'
          );
        }
      } finally {
        if (!cancelled) {
          setBackendReady(true);
          setBackendRevision((r) => r + 1);
        }
      }
    };
    applyBackend();
    return () => {
      cancelled = true;
    };
  }, [memoryBackend]);

  // Check backend health & test Firestore connectivity on boot
  useEffect(() => {
    testFirestoreConnection();
    fetch(apiUrl('/api/health'))
      .then((res) => res.json())
      .then((data) => {
        if (typeof data.geminiConfigured === 'boolean') {
          setGeminiConfigured(data.geminiConfigured);
        }
        if (data.zeroCost && data.localAi && data.externalAiQuota) {
          setSystemHealth({
            zeroCost: data.zeroCost,
            externalAiQuota: data.externalAiQuota,
            localAi: data.localAi,
            historyStats: data.historyStats,
          });
        }
      })
      .catch(() => {
        setGeminiConfigured(false);
      });
  }, []);

  // Load sessions & LTM from Company Database API when active
  const refreshCompanyDbData = useCallback(async () => {
    if (memoryBackend.mode !== 'company_api' || !memoryBackend.companyDb) return;
    setCloudError(null);
    setCloudSyncStatus('syncing');
    try {
      const [sessions, experiences] = await Promise.all([
        fetchCompanySessions(memoryBackend.companyDb),
        fetchCompanyLtm(memoryBackend.companyDb),
      ]);
      setCloudSessions(sessions);
      setCloudLtmExperiences(experiences);
      setCloudSyncStatus('synced');
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudError(
        err instanceof Error ? err.message : 'Failed to fetch data from company database API.'
      );
    }
  }, [memoryBackend]);

  // Auth state observer (for Built-in or Own Firebase Project) OR Company DB pull
  useEffect(() => {
    if (!backendReady) return;

    if (memoryBackend.mode === 'company_api') {
      setCloudUser(null);
      setAuthReady(true);
      refreshCompanyDbData();
      return;
    }

    const activeAuth = getActiveAuth();
    const unsub = onAuthStateChanged(activeAuth, async (user) => {
      setCloudUser(user);
      setAuthReady(true);
      setCloudError(null);

      if (user) {
        try {
          setCloudSyncStatus('syncing');
          const cloudPrefs = await ensureUserProfile(user, {
            theme: preferences.theme,
            defaultModel: preferences.defaultModel,
          });
          setPreferences(cloudPrefs);
          setCloudSyncStatus('synced');
        } catch (err) {
          setCloudSyncStatus('error');
          setCloudError(err instanceof Error ? err.message : 'Unable to sync profile.');
        }
      } else {
        setCloudSessions([]);
        setCloudLtmExperiences([]);
        setCloudSyncStatus('idle');
      }
    });
    return unsub;
  }, [backendReady, backendRevision, memoryBackend.mode, refreshCompanyDbData]);

  // Live Firestore subscriptions for cross-device sessions and LTM RL experiences
  const uid = cloudUser?.uid;
  useEffect(() => {
    if (!backendReady || !authReady || !uid || memoryBackend.mode === 'company_api') return;

    const unsubSessions = subscribeToCloudSessions(
      uid,
      (items) => {
        setCloudSessions(items);
      },
      (err) => {
        setCloudSyncStatus('error');
        setCloudError(err.message);
      }
    );

    const unsubLtm = subscribeToLtmExperiences(
      uid,
      (items) => {
        setCloudLtmExperiences(items);
      },
      (err) => {
        setCloudSyncStatus('error');
        setCloudError(err.message);
      }
    );

    return () => {
      unsubSessions();
      unsubLtm();
    };
  }, [backendReady, backendRevision, authReady, uid, memoryBackend.mode]);

  const handleOnboardingComplete = useCallback((nextSession: UserSession) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(USER_SESSION_STORAGE_KEY, JSON.stringify(nextSession));
    }
    setUserSession(nextSession);
  }, []);

  const handleGoogleOnboardingLogin = async () => {
    setCloudError(null);
    const result = await signInWithPopup(getActiveAuth(), googleProvider);
    const nextSession: UserSession = {
      mode: 'google',
      name: result.user.displayName || result.user.email || 'Google User',
      email: result.user.email || undefined,
    };
    handleOnboardingComplete(nextSession);
    showToast(
      memoryBackend.mode === 'custom_firebase'
        ? `Signed in to ${memoryBackend.customFirebase?.projectId}.`
        : 'Signed in with Google — cloud sync enabled.'
    );
  };

  const handleGitHubOnboardingLogin = async () => {
    setCloudError(null);
    const result = await signInWithPopup(getActiveAuth(), githubProvider);
    const nextSession: UserSession = {
      mode: 'github',
      name: result.user.displayName || result.user.email || 'GitHub User',
      email: result.user.email || undefined,
    };
    handleOnboardingComplete(nextSession);
    showToast('Signed in with GitHub — cloud sync enabled.');
  };

  const handleSignIn = async () => {
    if (memoryBackend.mode === 'company_api') {
      navigateTo('settings', null);
      return;
    }
    setCloudError(null);
    try {
      const result = await signInWithPopup(getActiveAuth(), googleProvider);
      handleOnboardingComplete({
        mode: 'google',
        name: result.user.displayName || result.user.email || 'Google User',
        email: result.user.email || undefined,
      });
      showToast(
        memoryBackend.mode === 'custom_firebase'
          ? `Signed in to ${memoryBackend.customFirebase?.projectId}.`
          : 'Signed in — cross-device cloud sync enabled.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setCloudError(msg);
      showToast('Sign-in was cancelled or failed.');
    }
  };

  const handleRequestSignOut = () => {
    setSignOutDialogOpen(true);
  };

  const handleConfirmSignOut = async () => {
    setIsSigningOut(true);
    const signedOutIdentity =
      userSession?.mode === 'guest'
        ? 'Guest session ended.'
        : `Signed out${userSession?.email ? ` of ${userSession.email}` : ''}.`;
    try {
      if (cloudUser) {
        await signOut(getActiveAuth());
      }
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Sign-out failed.');
    } finally {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(USER_SESSION_STORAGE_KEY);
      }
      setIsSigningOut(false);
      setSignOutDialogOpen(false);
      setIntroDone(true);
      setUserSession(null);
      showToast(signedOutIdentity);
    }
  };

  const handleUpdatePreferences = useCallback(
    async (next: UserPreferences) => {
      setPreferences(next);
      if (cloudUser && memoryBackend.mode !== 'company_api') {
        try {
          await saveUserPreferencesToCloud(cloudUser.uid, next);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Failed to save preferences.');
        }
      }
    },
    [cloudUser, memoryBackend.mode]
  );

  const handleToggleTheme = useCallback(() => {
    setPreferences((prev) => {
      const nextTheme: 'light' | 'dark' = prev.theme === 'dark' ? 'light' : 'dark';
      const next: UserPreferences = { ...prev, theme: nextTheme };
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('evotest_theme_v1', nextTheme);
      }
      if (cloudUser && memoryBackend.mode !== 'company_api') {
        saveUserPreferencesToCloud(cloudUser.uid, next).catch((err) => {
          setCloudError(err instanceof Error ? err.message : 'Failed to save preferences.');
        });
      }
      return next;
    });
  }, [cloudUser, memoryBackend.mode]);

  const handleSaveMemoryBackend = async (next: MemoryBackendConfig) => {
    saveMemoryBackendConfig(next);
    setCloudError(null);
    setCloudSessions([]);
    setCloudLtmExperiences([]);
    setMemoryBackend(next);
    showToast(
      next.mode === 'company_api'
        ? `Connected to Company Database API.`
        : next.mode === 'custom_firebase'
          ? `Switched to Firebase project "${next.customFirebase?.projectId}".`
          : 'Switched to built-in EvoTest Cloud.'
    );
  };

  const handleResetMemoryBackend = async () => {
    const next = resetMemoryBackendConfig();
    setCloudError(null);
    setCloudSessions([]);
    setCloudLtmExperiences([]);
    setMemoryBackend(next);
    showToast('Reset memory backend to built-in EvoTest Cloud.');
  };

  const handleStartFreshSession = () => {
    setSessionId(createFreshSessionId());
    setProject(null);
    setFiles([]);
    setFindings([]);
    setConflicts([]);
    setAnalysisSummary('');
    setHistoricalComparison(null);
    setUrlTelemetry(null);
    setStmChunks([]);
    setStmRetrievals([]);
    setSelectedFindingId(null);
    setPatchReviewFinding(null);
    setRunError(null);
    setAgentStates(createInitialAgentStates());
    setNavHistory([]);
    setActiveSection('overview');
    showToast('Started a fresh verification session with clean Short-Term Memory.');
  };

  const handleProjectImported = useCallback(
    (
      nextProject: ProjectMetadata,
      nextFiles: ProjectFile[],
      targetSection: WorkspaceSection = 'overview'
    ) => {
      const newSessionId = createFreshSessionId();
      const chunks = buildStmIndex(nextFiles, 45, 6);

      setSessionId(newSessionId);
      setProject(nextProject);
      setFiles(nextFiles);
      setFindings([]);
      setConflicts([]);
      setAnalysisSummary('');
      setHistoricalComparison(null);
      setUrlTelemetry(null);
      setStmChunks(chunks);
      setStmRetrievals([]);
      setSelectedFindingId(null);
      setPatchReviewFinding(null);
      setRunError(null);
      setAgentStates(createInitialAgentStates());
      navigateTo(targetSection, null);
      showToast(`Imported ${nextProject.name} (${nextFiles.length} files, ${chunks.length} STM chunks).`);

      if (memoryBackend.mode === 'company_api' && memoryBackend.companyDb) {
        setCloudSyncStatus('syncing');
        syncCompanySession(memoryBackend.companyDb, {
          sessionId: newSessionId,
          project: nextProject,
          files: nextFiles,
          findings: [],
          conflicts: [],
          status: 'idle',
          modelUsed: preferences.defaultModel,
        })
          .then(() => {
            setCloudSyncStatus('synced');
            refreshCompanyDbData();
          })
          .catch((err) => {
            setCloudSyncStatus('error');
            setCloudError(err instanceof Error ? err.message : 'Company DB sync failed.');
          });
      } else if (cloudUser) {
        setCloudSyncStatus('syncing');
        syncSessionToCloud({
          userId: cloudUser.uid,
          sessionId: newSessionId,
          project: nextProject,
          files: nextFiles,
          findings: [],
          conflicts: [],
          status: 'idle',
          modelUsed: preferences.defaultModel,
        })
          .then(() => setCloudSyncStatus('synced'))
          .catch((err) => {
            setCloudSyncStatus('error');
            setCloudError(err instanceof Error ? err.message : 'Cloud sync failed.');
          });
      }
    },
    [cloudUser, memoryBackend, refreshCompanyDbData, preferences.defaultModel, navigateTo, showToast]
  );

  const handleLoadSampleProject = useCallback(
    (targetSection: WorkspaceSection = 'overview') => {
      const sampleFiles = createSampleProjectFiles();
      const meta = analyzeProjectStructure(sampleFiles, SAMPLE_PROJECT_NAME, 'sample', 'main');
      handleProjectImported(meta, sampleFiles, targetSection);
    },
    [handleProjectImported]
  );

  const handleUrlAuditCompleted = useCallback(
    (payload: UrlAuditCompletedPayload) => {
      const chunks = buildStmIndex(payload.files, 45, 6);
      setSessionId(payload.sessionId);
      setProject(payload.project);
      setFiles(payload.files);
      setFindings(payload.findings);
      setConflicts(payload.conflicts);
      setAnalysisSummary(payload.analysisSummary);
      setHistoricalComparison(payload.historicalComparison);
      setUrlTelemetry(payload.telemetry);
      setStmChunks(chunks);
      setStmRetrievals([]);
      setSelectedFindingId(null);
      setPatchReviewFinding(null);
      setRunError(null);
      setAgentStates(createInitialAgentStates());
      navigateTo('findings', null);
      showToast(
        `Website audit complete for ${payload.project.name}: ${payload.findings.length} finding(s) recorded.`
      );
    },
    [navigateTo, showToast]
  );

  const handleResumeCloudSession = async (targetSessionId: string) => {
    if (!cloudUser && !(memoryBackend.mode === 'company_api' && memoryBackend.companyDb)) return;
    try {
      setCloudSyncStatus('syncing');
      const loaded =
        memoryBackend.mode === 'company_api' && memoryBackend.companyDb
          ? await loadCompanySession(memoryBackend.companyDb, targetSessionId)
          : await loadSessionFromCloud(cloudUser!.uid, targetSessionId);
      if (!loaded) {
        showToast('Cloud session could not be found.');
        setCloudSyncStatus('synced');
        return;
      }

      const meta: ProjectMetadata = {
        name: loaded.session.projectName,
        sourceType: loaded.session.sourceType,
        repoUrl: loaded.session.repoUrl,
        branch: loaded.session.branch,
        languages: loaded.session.languages,
        frameworks: loaded.session.frameworks,
        entryPoints: loaded.files.slice(0, 5).map((f) => f.path),
        fileCount: loaded.files.length,
        totalLines: loaded.files.reduce((sum, f) => sum + f.lineCount, 0),
        importedAt: loaded.session.createdAt,
      };

      setSessionId(loaded.session.id);
      setProject(meta);
      setFiles(loaded.files);
      setFindings(loaded.findings);
      setConflicts(loaded.session.conflicts || []);
      setAnalysisSummary(loaded.session.analysisSummary || '');
      setStmChunks(buildStmIndex(loaded.files, 45, 6));
      setStmRetrievals([]);
      setSelectedFindingId(null);
      setPatchReviewFinding(null);
      setAgentStates(createInitialAgentStates());
      setActiveSection(loaded.findings.length > 0 ? 'findings' : 'overview');
      setCloudSyncStatus('synced');
      showToast(`Loaded session "${meta.name}".`);
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudError(err instanceof Error ? err.message : 'Failed to load cloud session.');
    }
  };

  const handleDeleteCloudSession = async (targetSessionId: string) => {
    if (!cloudUser && !(memoryBackend.mode === 'company_api' && memoryBackend.companyDb)) return;
    try {
      if (memoryBackend.mode === 'company_api' && memoryBackend.companyDb) {
        await deleteCompanySession(memoryBackend.companyDb, targetSessionId);
        await refreshCompanyDbData();
      } else if (cloudUser) {
        await deleteCloudSession(cloudUser.uid, targetSessionId);
      }
      showToast('Deleted synced session.');
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Failed to delete session.');
    }
  };

  const handleStartTestingRun = async () => {
    if (!project || files.length === 0) {
      navigateTo('projects', null);
      return;
    }

    const activeAgents = (['security', 'green', 'qa'] as AgentType[]).filter(
      (a) => enabledAgents[a]
    );
    if (activeAgents.length === 0) {
      setRunError('Enable at least one verification agent to start a run.');
      return;
    }

    navigateTo('runs', null);
    setIsRunning(true);
    setRunError(null);
    setFindings([]);
    setConflicts([]);
    setStmRetrievals([]);
    setSelectedFindingId(null);
    setAgentStates(createInitialAgentStates());

    try {
      let finalFindings: Finding[] = [];
      let finalConflicts: ConflictResolution[] = [];
      let finalSummary = '';
      let usedStaticFallback = false;

      let response: Response | null = null;
      try {
        response = await fetch(apiUrl('/api/testing/run'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            project,
            files,
            enabledAgents: activeAgents,
            model: preferences.defaultModel,
            ltmExperiences: ltmExperiences.slice(0, 60),
          }),
        });
      } catch {
        response = null;
      }

      const contentType = response?.headers.get('content-type') || '';
      if (
        !response ||
        response.status === 404 ||
        response.status === 405 ||
        contentType.includes('text/html')
      ) {
        // Static hosting fallback (e.g. GitHub Pages): run full STM + RL + Multi-Agent + Orchestrator in browser
        usedStaticFallback = true;
        const localChunks = buildStmIndex(files, 45, 6);
        setStmChunks(localChunks);
        const nextStates = createInitialAgentStates();
        const localRetrievals: StmRetrievalLog[] = [];
        const rawFindings: Finding[] = [];
        const primaryLang = project.languages[0] || 'typescript';

        const agentQueries: Record<AgentType, string> = {
          security: 'sql query exec eval token secret password md5 path readFile dangerouslySetInnerHTML',
          green: 'for loop await query readFileSync filter find nested complexity performance',
          qa: 'length <= >= divide zero null undefined jwt verify catch error boundary return',
        };

        for (const agent of ['security', 'green', 'qa'] as AgentType[]) {
          if (!enabledAgents[agent]) {
            nextStates[agent] = { ...nextStates[agent], status: 'skipped', message: 'Disabled for this run' };
            continue;
          }
          const strat = selectOptimalStrategy(ltmExperiences, agent, primaryLang);
          nextStates[agent] = {
            ...nextStates[agent],
            status: 'running',
            strategyUsed: strat.strategy,
            message: `Scanning codebase (${strat.strategy})...`,
          };
          setAgentStates({ ...nextStates });

          const matched = retrieveStmChunks(localChunks, agentQueries[agent], 5);
          const log = createStmRetrievalLog(agent, agentQueries[agent], matched);
          localRetrievals.push(log);
          setStmRetrievals([...localRetrievals]);

          const found = runStaticAgentScan(files, agent, strat.strategy);
          rawFindings.push(...found);
          nextStates[agent] = {
            ...nextStates[agent],
            status: 'completed',
            findingsCount: found.length,
            message: `Completed static inspection (${found.length} findings)`,
          };
          setAgentStates({ ...nextStates });
        }

        nextStates.orchestrator = {
          ...nextStates.orchestrator,
          status: 'running',
          message: 'Deduplicating findings and resolving inter-agent conflicts...',
        };
        setAgentStates({ ...nextStates });

        const orchestrated = orchestrateFindings(files, rawFindings);
        finalFindings = orchestrated.findings;
        finalConflicts = orchestrated.conflicts;
        finalSummary = `Browser static verification completed on ${project.name}: ${finalFindings.length} consolidated findings (${orchestrated.conflicts.length} conflicts resolved).`;

        nextStates.orchestrator = {
          ...nextStates.orchestrator,
          status: 'completed',
          findingsCount: finalFindings.length,
          message: `Consolidated ${finalFindings.length} verified findings`,
        };
        setAgentStates({ ...nextStates });
        setFindings(finalFindings);
        setConflicts(finalConflicts);
        setAnalysisSummary(finalSummary);
      } else {
        if (!response.ok || !response.body) {
          const errPayload = await response
            .json()
            .catch(() => ({ error: 'Verification request failed.' }));
          throw new Error(errPayload.error || `Server error (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const trimmed = rawLine.trim();
            if (!trimmed) continue;
            const event = JSON.parse(trimmed) as Record<string, unknown>;

            if (event.type === 'stm_indexed' && Array.isArray(event.chunks)) {
              setStmChunks(event.chunks as StmChunk[]);
            } else if (event.type === 'progress' && event.agentStates) {
              setAgentStates(event.agentStates as Record<AgentType | 'orchestrator', AgentProgress>);
            } else if (event.type === 'stm_retrieval' && event.log) {
              setStmRetrievals((prev) => [...prev, event.log as StmRetrievalLog]);
            } else if (event.type === 'complete') {
              finalFindings = (event.findings as Finding[]) || [];
              finalConflicts = (event.conflicts as ConflictResolution[]) || [];
              finalSummary = String(event.analysisSummary || '');
              setFindings(finalFindings);
              setConflicts(finalConflicts);
              setAnalysisSummary(finalSummary);
              if (event.historicalComparison) {
                setHistoricalComparison(event.historicalComparison as HistoricalComparisonSummary);
              }
              if (Array.isArray(event.stmChunks)) setStmChunks(event.stmChunks as StmChunk[]);
              if (Array.isArray(event.stmRetrievals)) {
                setStmRetrievals(event.stmRetrievals as StmRetrievalLog[]);
              }
              if (event.agentStates) {
                setAgentStates(event.agentStates as Record<AgentType | 'orchestrator', AgentProgress>);
              }
            } else if (event.type === 'error') {
              throw new Error(String(event.error || 'Verification run failed.'));
            }
          }
        }
      }

      void usedStaticFallback;

      if (memoryBackend.mode === 'company_api' && memoryBackend.companyDb) {
        setCloudSyncStatus('syncing');
        syncCompanySession(memoryBackend.companyDb, {
          sessionId,
          project,
          files,
          findings: finalFindings,
          conflicts: finalConflicts,
          status: 'completed',
          modelUsed: preferences.defaultModel,
          analysisSummary: finalSummary,
        })
          .then(() => {
            setCloudSyncStatus('synced');
            refreshCompanyDbData();
          })
          .catch((err) => {
            setCloudSyncStatus('error');
            setCloudError(err instanceof Error ? err.message : 'Company DB sync failed.');
          });
      } else if (cloudUser) {
        setCloudSyncStatus('syncing');
        syncSessionToCloud({
          userId: cloudUser.uid,
          sessionId,
          project,
          files,
          findings: finalFindings,
          conflicts: finalConflicts,
          status: 'completed',
          modelUsed: preferences.defaultModel,
          analysisSummary: finalSummary,
        })
          .then(() => setCloudSyncStatus('synced'))
          .catch((err) => {
            setCloudSyncStatus('error');
            setCloudError(err instanceof Error ? err.message : 'Cloud sync failed.');
          });
      }

      showToast(`Verification complete: ${finalFindings.length} consolidated findings.`);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Testing run failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const recordRlAndSync = async (
    finding: Finding,
    outcome: 'approved_pass' | 'approved_fail' | 'rejected' | 'rolled_back',
    summary: string,
    patchAction?: {
      action: 'applied' | 'approved' | 'rejected' | 'rolled_back';
      patchCode?: string;
      validationPassed: boolean;
    }
  ) => {
    const primaryLanguage = project?.languages[0] || 'typescript';
    const exp = createRlExperience({
      sessionId,
      agent: finding.agent,
      issueCategory: finding.issueCode.split('-')[0] || finding.agent,
      language: primaryLanguage,
      strategyUsed: finding.strategyUsed || 'default-strategy',
      outcome,
      summary,
      existingExperiences: ltmExperiences,
    });

    setLocalLtmExperiences((prev) => [exp, ...prev]);

    if (project && patchAction) {
      fetch(apiUrl('/api/history/patch-decision'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          findingId: finding.id,
          project,
          sessionId,
          finding,
          action: patchAction.action,
          patchCode: patchAction.patchCode,
          validationPassed: patchAction.validationPassed,
          validationSummary: summary,
          rlExperience: exp,
        }),
      }).catch(() => {
        // Non-fatal in static-only preview
      });
    }

    if (memoryBackend.mode === 'company_api' && memoryBackend.companyDb) {
      try {
        await saveCompanyLtm(memoryBackend.companyDb, exp);
      } catch (err) {
        setCloudError(
          err instanceof Error ? err.message : 'Failed to sync LTM experience to company DB.'
        );
      }
    } else if (cloudUser) {
      try {
        await saveLtmExperienceToCloud(cloudUser.uid, exp);
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Failed to sync LTM experience.');
      }
    }
  };

  const handleApproveAndApplyPatch = async (finding: Finding, finalCode: string) => {
    const targetFile = files.find((f) => f.path === finding.filePath);
    if (!targetFile) {
      showToast('Target source file not found in working copy.');
      return;
    }

    setIsApplyingPatch(true);
    try {
      const updatedFile = applyPatchToFile(targetFile, finding, finalCode);

      let validation: ValidationResult;
      try {
        const valRes = await fetch(apiUrl('/api/patches/validate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            beforeFile: targetFile,
            afterFile: updatedFile,
            finding,
          }),
        });
        if (valRes.ok && (valRes.headers.get('content-type') || '').includes('application/json')) {
          validation = (await valRes.json()) as ValidationResult;
        } else {
          validation = validateAppliedPatch(targetFile, updatedFile, finding);
        }
      } catch {
        validation = validateAppliedPatch(targetFile, updatedFile, finding);
      }

      const updatedFinding: Finding = {
        ...finding,
        editedCode: finalCode,
        patchStatus: 'applied',
        validationNotes: `${validation.summary} ${validation.details.join(' ')}`,
      };

      const nextFiles = files.map((f) => (f.id === updatedFile.id ? updatedFile : f));
      const nextFindings = findings.map((f) => (f.id === finding.id ? updatedFinding : f));

      setFiles(nextFiles);
      setFindings(nextFindings);
      setStmChunks(buildStmIndex(nextFiles, 45, 6));
      setPatchReviewFinding(null);

      await recordRlAndSync(
        updatedFinding,
        validation.passed ? 'approved_pass' : 'approved_fail',
        `${finding.issueCode} applied to ${finding.filePath}: ${validation.summary}`,
        {
          action: 'applied',
          patchCode: finalCode,
          validationPassed: validation.passed,
        }
      );

      if (memoryBackend.mode === 'company_api' && memoryBackend.companyDb && project) {
        setCloudSyncStatus('syncing');
        await syncCompanySession(memoryBackend.companyDb, {
          sessionId,
          project,
          files: nextFiles,
          findings: nextFindings,
          conflicts,
          status: 'completed',
          modelUsed: preferences.defaultModel,
          analysisSummary,
        }).catch(() => {});
        setCloudSyncStatus('synced');
      } else if (cloudUser) {
        setCloudSyncStatus('syncing');
        await syncPatchActionToCloud({
          userId: cloudUser.uid,
          sessionId,
          finding: updatedFinding,
          updatedFile,
          appliedPatchesCount: nextFindings.filter((f) => f.patchStatus === 'applied').length,
        });
        setCloudSyncStatus('synced');
      }

      showToast(
        validation.passed
          ? `Patch ${finding.issueCode} applied & verified (RL reward +1.0).`
          : `Patch ${finding.issueCode} applied with re-test warnings (RL reward -0.6).`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to apply patch.');
    } finally {
      setIsApplyingPatch(false);
    }
  };

  const handleRejectPatch = async (finding: Finding) => {
    const updatedFinding: Finding = {
      ...finding,
      patchStatus: 'rejected',
      validationNotes: 'Rejected by developer during patch review.',
    };
    const nextFindings = findings.map((f) => (f.id === finding.id ? updatedFinding : f));
    setFindings(nextFindings);
    setPatchReviewFinding(null);

    await recordRlAndSync(
      updatedFinding,
      'rejected',
      `${finding.issueCode} rejected by developer on ${finding.filePath}`,
      {
        action: 'rejected',
        validationPassed: false,
      }
    );

    if (memoryBackend.mode === 'company_api' && memoryBackend.companyDb && project) {
      setCloudSyncStatus('syncing');
      await syncCompanySession(memoryBackend.companyDb, {
        sessionId,
        project,
        files,
        findings: nextFindings,
        conflicts,
        status: 'completed',
        modelUsed: preferences.defaultModel,
        analysisSummary,
      }).catch(() => {});
      setCloudSyncStatus('synced');
    } else if (cloudUser) {
      setCloudSyncStatus('syncing');
      await syncPatchActionToCloud({
        userId: cloudUser.uid,
        sessionId,
        finding: updatedFinding,
        appliedPatchesCount: nextFindings.filter((f) => f.patchStatus === 'applied').length,
      }).catch(() => {});
      setCloudSyncStatus('synced');
    }

    showToast(`Patch ${finding.issueCode} rejected (RL reward -0.5).`);
  };

  const handleRollbackPatch = async (finding: Finding) => {
    const targetFile = files.find((f) => f.path === finding.filePath);
    if (!targetFile) return;

    // Restore original content and cleanly re-apply any other still-applied patches on this file
    const remainingAppliedOnFile = findings.filter(
      (f) => f.id !== finding.id && f.filePath === finding.filePath && f.patchStatus === 'applied'
    );

    let restoredFile: ProjectFile = {
      ...targetFile,
      content: targetFile.originalContent,
      lineCount: targetFile.originalContent.split('\n').length,
    };
    for (const other of remainingAppliedOnFile) {
      restoredFile = applyPatchToFile(restoredFile, other, other.editedCode ?? other.proposedCode);
    }

    const updatedFinding: Finding = {
      ...finding,
      patchStatus: 'rolled_back',
      validationNotes: 'Rolled back by developer to original source state.',
    };

    const nextFiles = files.map((f) => (f.id === restoredFile.id ? restoredFile : f));
    const nextFindings = findings.map((f) => (f.id === finding.id ? updatedFinding : f));
    setFiles(nextFiles);
    setFindings(nextFindings);
    setStmChunks(buildStmIndex(nextFiles, 45, 6));

    await recordRlAndSync(
      updatedFinding,
      'rolled_back',
      `${finding.issueCode} rolled back on ${finding.filePath}`,
      {
        action: 'rolled_back',
        validationPassed: false,
      }
    );

    if (memoryBackend.mode === 'company_api' && memoryBackend.companyDb && project) {
      setCloudSyncStatus('syncing');
      await syncCompanySession(memoryBackend.companyDb, {
        sessionId,
        project,
        files: nextFiles,
        findings: nextFindings,
        conflicts,
        status: 'completed',
        modelUsed: preferences.defaultModel,
        analysisSummary,
      }).catch(() => {});
      setCloudSyncStatus('synced');
    } else if (cloudUser) {
      setCloudSyncStatus('syncing');
      await syncPatchActionToCloud({
        userId: cloudUser.uid,
        sessionId,
        finding: updatedFinding,
        updatedFile: restoredFile,
        appliedPatchesCount: nextFindings.filter((f) => f.patchStatus === 'applied').length,
      }).catch(() => {});
      setCloudSyncStatus('synced');
    }

    showToast(`Rolled back ${finding.issueCode} on ${finding.filePath} (RL reward -0.8).`);
  };

  const handleForceSync = async () => {
    if (!project) {
      showToast('Load a project to sync the active session.');
      return;
    }
    if (memoryBackend.mode === 'company_api' && memoryBackend.companyDb) {
      try {
        setCloudSyncStatus('syncing');
        await syncCompanySession(memoryBackend.companyDb, {
          sessionId,
          project,
          files,
          findings,
          conflicts,
          status: findings.length > 0 ? 'completed' : 'idle',
          modelUsed: preferences.defaultModel,
          analysisSummary,
        });
        await refreshCompanyDbData();
        setCloudSyncStatus('synced');
        showToast('Active session synced to company database.');
      } catch (err) {
        setCloudSyncStatus('error');
        setCloudError(err instanceof Error ? err.message : 'Manual sync failed.');
      }
      return;
    }
    if (!cloudUser) {
      showToast('Sign in first to sync the active session.');
      return;
    }
    try {
      setCloudSyncStatus('syncing');
      await syncSessionToCloud({
        userId: cloudUser.uid,
        sessionId,
        project,
        files,
        findings,
        conflicts,
        status: findings.length > 0 ? 'completed' : 'idle',
        modelUsed: preferences.defaultModel,
        analysisSummary,
      });
      setCloudSyncStatus('synced');
      showToast('Active session synced to cloud.');
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudError(err instanceof Error ? err.message : 'Manual sync failed.');
    }
  };

  const counts = useMemo(
    () => ({
      all: findings.length,
      security: findings.filter((f) => f.agent === 'security').length,
      green: findings.filter((f) => f.agent === 'green').length,
      qa: findings.filter((f) => f.agent === 'qa').length,
    }),
    [findings]
  );

  const scopeAgent: AgentType | 'all' =
    activeSection === 'security'
      ? 'security'
      : activeSection === 'green'
        ? 'green'
        : activeSection === 'qa'
          ? 'qa'
          : 'all';

  if (!userSession) {
    return (
      <>
        <OnboardingGate
          theme={preferences.theme}
          onToggleTheme={handleToggleTheme}
          onComplete={handleOnboardingComplete}
          onGoogleLogin={handleGoogleOnboardingLogin}
          onGitHubLogin={handleGitHubOnboardingLogin}
          playIntro={playIntro}
          introDone={introDone}
          onIntroDone={() => setIntroDone(true)}
        />
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 max-w-sm px-4 py-2.5 text-xs font-medium text-white dark:text-[#09090b] bg-[#09090b] dark:bg-white border border-black/10 dark:border-white/20 rounded-xl shadow-lg"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 opacity-85" />
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Dismiss notification"
              className="ml-1 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </>
    );
  }

  const dashboardIntroActive = playIntro && !introDone;
  const dashboardRevealStyle: React.CSSProperties | undefined = !dashboardIntroActive
    ? undefined
    : !dashboardIntroRevealing
      ? {
          opacity: 0,
          transform: 'translate3d(0, 14px, 0)',
          filter: 'blur(6px)',
          pointerEvents: 'none',
        }
      : {
          opacity: 1,
          transform: 'translate3d(0, 0, 0)',
          filter: 'blur(0px)',
          transition: 'opacity 0.85s ease-out, transform 0.85s ease-out, filter 0.85s ease-out',
          transitionDelay: '100ms',
        };

  return (
    <div className="min-h-screen flex bg-[#FAF9F6] dark:bg-[#09090b] text-[#09090b] dark:text-[#FAFAFA]">
      {dashboardIntroActive && (
        <div
          aria-hidden="true"
          className={`fixed inset-0 z-[9998] overflow-hidden bg-[#FAF9F6] dark:bg-[#09090b] transition-opacity duration-700 ease-out ${
            dashboardIntroRevealing ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <Floating3DParticles
            color={preferences.theme === 'dark' ? '#FFFFFF' : '#09090b'}
            count={180}
          />
        </div>
      )}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(sec) => {
          navigateTo(sec, null);
        }}
        counts={counts}
        onStartFreshSession={handleStartFreshSession}
        cloudUserEmail={effectiveCloudIdentity}
        cloudSyncStatus={cloudSyncStatus}
        memoryBackendLabel={backendMeta.shortLabel}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        activeItemRef={activeNavItemRef}
        introRevealState={
          dashboardIntroActive ? (dashboardIntroRevealing ? 'revealing' : 'hidden') : 'idle'
        }
      />

      <div className="flex-1 flex flex-col min-w-0" style={dashboardRevealStyle}>
        <TopBar
          activeSection={activeSection}
          project={project}
          isRunning={isRunning}
          canGoBack={canGoBack}
          onGoBack={handleGoBack}
          onPrimaryAction={() => {
            if (project) {
              handleStartTestingRun();
            } else {
              navigateTo('projects', null);
            }
          }}
          userSession={userSession}
          cloudUser={
            cloudUser
              ? { email: cloudUser.email, displayName: cloudUser.displayName }
              : null
          }
          cloudSyncStatus={cloudSyncStatus}
          memoryBackendMode={memoryBackend.mode}
          memoryBackendShortLabel={backendMeta.shortLabel}
          onSignIn={handleSignIn}
          onSignOut={handleRequestSignOut}
          onOpenSettings={() => navigateTo('settings', null)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />

        {pendingTeamInvite && (
          <div className="px-4 lg:px-6 py-3 bg-zinc-100 dark:bg-[#111113] border-b border-black/[0.08] dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#09090b] dark:text-[#FAFAFA]">
              <span className="font-semibold">Team Memory Setup Ready:</span> Connect this browser
              to{' '}
              <span className="font-mono font-semibold">
                {getMemoryBackendLabel(pendingTeamInvite, defaultFirebaseProjectId).shortLabel}
              </span>
              ?
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const invite = pendingTeamInvite;
                  setPendingTeamInvite(null);
                  if (typeof window !== 'undefined' && window.location.hash.startsWith('#connect=')) {
                    window.history.replaceState(null, '', window.location.pathname + window.location.search);
                  }
                  handleSaveMemoryBackend(invite);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 rounded-lg transition-colors"
              >
                Connect in 1 Click
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingTeamInvite(null);
                  if (typeof window !== 'undefined' && window.location.hash.startsWith('#connect=')) {
                    window.history.replaceState(null, '', window.location.pathname + window.location.search);
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090b] dark:hover:text-[#FAFAFA] hover:bg-black/[0.05] dark:hover:bg-white/10 rounded-lg transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 min-w-0 overflow-y-auto">
          {activeSection === 'overview' && (
            <OverviewView
              project={project}
              files={files}
              findings={findings}
              conflicts={conflicts}
              analysisSummary={analysisSummary}
              cloudSessions={cloudSessions}
              cloudUserEmail={effectiveCloudIdentity}
              onNavigate={(sec) => navigateTo(sec, null)}
              onLoadSampleProject={() => handleLoadSampleProject('overview')}
              onResumeCloudSession={handleResumeCloudSession}
              onSelectFinding={(f) => {
                navigateTo('findings', f.id);
              }}
              onDownloadBugReport={handleDownloadBugReport}
              onSignIn={handleSignIn}
            />
          )}

          {activeSection === 'projects' && (
            <ProjectsView
              project={project}
              files={files}
              stmChunksCount={stmChunks.length}
              cloudSessions={cloudSessions}
              cloudUserEmail={effectiveCloudIdentity}
              defaultModel={preferences.defaultModel}
              onProjectImported={(nextProj, nextFiles) =>
                handleProjectImported(nextProj, nextFiles, 'overview')
              }
              onUrlAuditCompleted={handleUrlAuditCompleted}
              onLoadSampleProject={() => handleLoadSampleProject('overview')}
              onResumeCloudSession={handleResumeCloudSession}
              onDeleteCloudSession={handleDeleteCloudSession}
              onGoToRuns={() => navigateTo('runs', null)}
            />
          )}

          {activeSection === 'runs' && (
            <TestingRunsView
              project={project}
              enabledAgents={enabledAgents}
              onToggleAgent={(agent) =>
                setEnabledAgents((prev) => ({ ...prev, [agent]: !prev[agent] }))
              }
              selectedModel={preferences.defaultModel}
              onChangeModel={(model) =>
                handleUpdatePreferences({ ...preferences, defaultModel: model })
              }
              isRunning={isRunning}
              runError={runError}
              agentStates={agentStates}
              stmRetrievals={stmRetrievals}
              conflicts={conflicts}
              onStartRun={handleStartTestingRun}
              onGoToProjects={() => navigateTo('projects', null)}
              onGoToFindings={() => navigateTo('findings', null)}
            />
          )}

          {(activeSection === 'findings' ||
            activeSection === 'security' ||
            activeSection === 'green' ||
            activeSection === 'qa') && (
            <FindingsWorkspace
              scopeAgent={scopeAgent}
              findings={findings}
              files={files}
              selectedFindingId={selectedFindingId}
              onSelectFinding={(id) => navigateTo(activeSection, id)}
              onOpenPatchReview={(f) => setPatchReviewFinding(f)}
              onRollbackPatch={handleRollbackPatch}
              onDownloadBugReport={handleDownloadBugReport}
              onGoToRuns={() => navigateTo('runs', null)}
            />
          )}

          {activeSection === 'memory' && (
            <MemoryHistoryView
              stmChunks={stmChunks}
              stmRetrievals={stmRetrievals}
              ltmExperiences={ltmExperiences}
              cloudUserEmail={effectiveCloudIdentity}
              memoryBackendLabel={backendMeta.shortLabel}
            />
          )}

          {activeSection === 'reports' && (
            <ReportsView
              project={project}
              files={files}
              findings={findings}
              conflicts={conflicts}
              analysisSummary={analysisSummary}
              historicalComparison={historicalComparison}
              urlTelemetry={urlTelemetry}
              onDownloadBugReport={handleDownloadBugReport}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              preferences={preferences}
              onUpdatePreferences={handleUpdatePreferences}
              onToggleTheme={handleToggleTheme}
              memoryBackend={memoryBackend}
              defaultFirebaseProjectId={defaultFirebaseProjectId}
              onSaveMemoryBackend={handleSaveMemoryBackend}
              onResetMemoryBackend={handleResetMemoryBackend}
              cloudUser={
                cloudUser
                  ? {
                      uid: cloudUser.uid,
                      email: cloudUser.email,
                      displayName: cloudUser.displayName,
                    }
                  : null
              }
              cloudSyncStatus={cloudSyncStatus}
              cloudError={cloudError}
              syncedSessionsCount={cloudSessions.length}
              ltmCount={ltmExperiences.length}
              geminiConfigured={geminiConfigured}
              systemHealth={systemHealth}
              onSignIn={handleSignIn}
              onSignOut={handleRequestSignOut}
              onForceSync={handleForceSync}
              onRefreshCompanyDb={refreshCompanyDbData}
            />
          )}
        </main>
      </div>

      {patchReviewFinding && (
        <PatchReviewModal
          finding={patchReviewFinding}
          isApplying={isApplyingPatch}
          onApproveAndApply={handleApproveAndApplyPatch}
          onReject={handleRejectPatch}
          onClose={() => setPatchReviewFinding(null)}
        />
      )}

      {signOutDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-dialog-title"
          onClick={() => {
            if (!isSigningOut) setSignOutDialogOpen(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !isSigningOut) setSignOutDialogOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-black/[0.08] bg-white/95 p-6 shadow-2xl backdrop-blur-md dark:border-white/10 dark:bg-[#111113]/95"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/[0.08] bg-black/[0.03] text-[#09090b] dark:border-white/10 dark:bg-white/[0.05] dark:text-[#FAFAFA]">
                  <LogOut className="h-4 w-4" />
                </span>
                <h2
                  id="signout-dialog-title"
                  className="font-display text-base font-semibold text-[#09090b] dark:text-[#FAFAFA]"
                >
                  Sign out of EvoTest?
                </h2>
              </div>
              <button
                type="button"
                disabled={isSigningOut}
                onClick={() => setSignOutDialogOpen(false)}
                aria-label="Close sign out dialog"
                className="rounded-lg p-1 text-[#52525B] hover:text-[#09090b] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
              {userSession.mode === 'guest'
                ? 'Your current guest session will end and you will return to the welcome screen.'
                : `You will be signed out of ${userSession.email || userSession.name}. Cloud-synced sessions stay safely saved for your next sign-in.`}
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isSigningOut}
                onClick={() => setSignOutDialogOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[#09090b] dark:text-[#FAFAFA] bg-white dark:bg-[#111113] hover:bg-black/[0.04] dark:hover:bg-white/10 border border-black/10 dark:border-white/15 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSigningOut}
                onClick={handleConfirmSignOut}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#09090b] hover:bg-zinc-800 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isSigningOut && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isSigningOut ? 'Signing Out...' : 'Sign Out'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 max-w-sm px-4 py-2.5 text-xs font-medium text-white dark:text-[#09090b] bg-[#09090b] dark:bg-white border border-black/10 dark:border-white/20 rounded-xl shadow-lg"
        >
          <span>{toastMessage}</span>
        </div>
      )}

      {dashboardIntroActive && (
        <IntroSequence
          buttonRef={activeNavItemRef}
          targetSelector='aside [aria-current="page"]'
          onReveal={() => setDashboardIntroRevealing(true)}
          onDone={() => setIntroDone(true)}
        />
      )}
    </div>
  );
}
