import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { getActiveDb, handleFirestoreError, OperationType } from './firebase';
import type {
  CloudSessionSummary,
  ConflictResolution,
  Finding,
  LtmExperience,
  ProjectFile,
  ProjectMetadata,
  SupportedModel,
  UserPreferences,
} from '../types/evotest';

function toIso(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  return clean || `id_${Date.now()}`;
}

export async function ensureUserProfile(
  user: User,
  defaults: UserPreferences
): Promise<UserPreferences> {
  const path = `users/${user.uid}`;
  const ref = doc(getActiveDb(), 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        theme: data.theme === 'dark' ? 'dark' : 'light',
        defaultModel:
          data.defaultModel === 'gemini-3.5-flash-lite' ||
          data.defaultModel === 'gemini-3.1-flash-lite'
            ? 'gemini-3.5-flash-lite'
            : 'gemini-4-hydrogen',
      };
    }

    const payload: Record<string, unknown> = {
      ownerId: user.uid,
      displayName: (user.displayName || user.email || 'Developer').slice(0, 120),
      email: (user.email || 'unknown@local').slice(0, 254),
      theme: defaults.theme,
      defaultModel: defaults.defaultModel,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL) {
      payload.photoURL = user.photoURL.slice(0, 512);
    }

    await setDoc(ref, payload);
    return defaults;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserPreferencesToCloud(
  userId: string,
  prefs: UserPreferences
): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(getActiveDb(), 'users', userId), {
      theme: prefs.theme,
      defaultModel: prefs.defaultModel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToCloudSessions(
  userId: string,
  onUpdate: (sessions: CloudSessionSummary[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'sessions';
  const q = query(
    collection(getActiveDb(), path),
    where('ownerId', '==', userId),
    orderBy('updatedAt', 'desc'),
    orderBy(documentId(), 'desc'),
    limit(25)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CloudSessionSummary[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          projectName: String(data.projectName || 'Untitled Project'),
          sourceType: data.sourceType || 'upload',
          repoUrl: data.repoUrl ? String(data.repoUrl) : undefined,
          branch: String(data.branch || 'main'),
          languages: Array.isArray(data.languages) ? data.languages : [],
          frameworks: Array.isArray(data.frameworks) ? data.frameworks : [],
          fileCount: Number(data.fileCount || 0),
          analysisSummary: data.analysisSummary ? String(data.analysisSummary) : undefined,
          status: data.status || 'idle',
          modelUsed: String(data.modelUsed || 'gemini-4-hydrogen'),
          findingsCount: Number(data.findingsCount || 0),
          criticalCount: Number(data.criticalCount || 0),
          highCount: Number(data.highCount || 0),
          mediumCount: Number(data.mediumCount || 0),
          lowCount: Number(data.lowCount || 0),
          appliedPatchesCount: Number(data.appliedPatchesCount || 0),
          conflictsResolvedCount: Number(data.conflictsResolvedCount || 0),
          conflicts: Array.isArray(data.conflicts) ? data.conflicts : [],
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      });
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToLtmExperiences(
  userId: string,
  onUpdate: (experiences: LtmExperience[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'ltmExperiences';
  const q = query(
    collection(getActiveDb(), path),
    where('ownerId', '==', userId),
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: LtmExperience[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          sessionId: String(data.sessionId || ''),
          agent: data.agent || 'security',
          issueCategory: String(data.issueCategory || ''),
          language: String(data.language || 'typescript'),
          strategyUsed: String(data.strategyUsed || ''),
          stateSignature: String(data.stateSignature || ''),
          actionTaken: String(data.actionTaken || ''),
          outcome: data.outcome || 'approved_pass',
          reward: Number(data.reward || 0),
          qValueBefore: Number(data.qValueBefore || 0),
          qValueAfter: Number(data.qValueAfter || 0),
          summary: String(data.summary || ''),
          createdAt: toIso(data.createdAt),
        };
      });
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/**
 * Persists a full session (session metadata + source files + findings) to Firestore
 * so it is seamlessly accessible across all signed-in devices.
 */
export async function syncSessionToCloud(params: {
  userId: string;
  sessionId: string;
  project: ProjectMetadata;
  files: ProjectFile[];
  findings: Finding[];
  conflicts: ConflictResolution[];
  status: 'idle' | 'running' | 'completed' | 'failed';
  modelUsed: SupportedModel;
  analysisSummary?: string;
}): Promise<void> {
  const sessionId = sanitizeId(params.sessionId);
  const sessionPath = `sessions/${sessionId}`;

  const criticalCount = params.findings.filter((f) => f.severity === 'critical').length;
  const highCount = params.findings.filter((f) => f.severity === 'high').length;
  const mediumCount = params.findings.filter((f) => f.severity === 'medium').length;
  const lowCount = params.findings.filter((f) => f.severity === 'low' || f.severity === 'info').length;
  const appliedPatchesCount = params.findings.filter((f) => f.patchStatus === 'applied').length;

  try {
    const activeDb = getActiveDb();
    const sessionRef = doc(activeDb, 'sessions', sessionId);
    const existingSnap = await getDoc(sessionRef);

    const boundedConflicts = params.conflicts.slice(0, 20).map((c) => ({
      id: c.id.slice(0, 60),
      filePath: c.filePath.slice(0, 300),
      lineRange: c.lineRange.slice(0, 40),
      agentsInvolved: c.agentsInvolved,
      summary: c.summary.slice(0, 400),
      resolution: c.resolution.slice(0, 500),
      winningPriority: c.winningPriority,
    }));

    if (!existingSnap.exists()) {
      const payload: Record<string, unknown> = {
        ownerId: params.userId,
        projectName: params.project.name.slice(0, 140),
        sourceType: params.project.sourceType,
        branch: (params.project.branch || 'main').slice(0, 120),
        languages: params.project.languages.slice(0, 12).map((l) => l.slice(0, 80)),
        frameworks: params.project.frameworks.slice(0, 12).map((f) => f.slice(0, 80)),
        fileCount: Math.min(500, params.files.length),
        status: params.status,
        modelUsed: params.modelUsed.slice(0, 80),
        findingsCount: Math.min(500, params.findings.length),
        criticalCount,
        highCount,
        mediumCount,
        lowCount,
        appliedPatchesCount,
        conflictsResolvedCount: Math.min(100, boundedConflicts.length),
        conflicts: boundedConflicts,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (params.project.repoUrl) {
        payload.repoUrl = params.project.repoUrl.slice(0, 500);
      }
      if (params.analysisSummary) {
        payload.analysisSummary = params.analysisSummary.slice(0, 4000);
      }
      await setDoc(sessionRef, payload);
    } else {
      await updateDoc(sessionRef, {
        status: params.status,
        modelUsed: params.modelUsed.slice(0, 80),
        analysisSummary: (params.analysisSummary || '').slice(0, 4000),
        findingsCount: Math.min(500, params.findings.length),
        criticalCount,
        highCount,
        mediumCount,
        lowCount,
        conflictsResolvedCount: Math.min(100, boundedConflicts.length),
        conflicts: boundedConflicts,
        updatedAt: serverTimestamp(),
      });
    }

    // Sync files in subcollection (capped cleanly for Firestore batch limits)
    const boundedFiles = params.files.slice(0, 40);
    const fileBatch = writeBatch(activeDb);
    for (const file of boundedFiles) {
      const fileId = sanitizeId(file.id);
      const fileRef = doc(activeDb, 'sessions', sessionId, 'files', fileId);
      const existingFile = await getDoc(fileRef);
      if (!existingFile.exists()) {
        fileBatch.set(fileRef, {
          ownerId: params.userId,
          sessionId,
          path: file.path.slice(0, 300),
          language: file.language.slice(0, 60),
          content: file.content.slice(0, 190000),
          originalContent: file.originalContent.slice(0, 190000),
          lineCount: Math.min(50000, file.lineCount),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (existingFile.data().content !== file.content) {
        fileBatch.update(fileRef, {
          content: file.content.slice(0, 190000),
          lineCount: Math.min(50000, file.lineCount),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await fileBatch.commit();

    // Sync findings in subcollection
    const boundedFindings = params.findings.slice(0, 80);
    if (boundedFindings.length > 0) {
      const findingBatch = writeBatch(activeDb);
      for (const finding of boundedFindings) {
        const findingId = sanitizeId(finding.id);
        const findingRef = doc(activeDb, 'sessions', sessionId, 'findings', findingId);
        const existingFinding = await getDoc(findingRef);
        if (!existingFinding.exists()) {
          const docData: Record<string, unknown> = {
            ownerId: params.userId,
            sessionId,
            issueCode: finding.issueCode.slice(0, 40),
            agent: finding.agent,
            title: finding.title.slice(0, 200),
            severity: finding.severity,
            filePath: finding.filePath.slice(0, 300),
            startLine: Math.max(1, finding.startLine),
            endLine: Math.max(finding.startLine, finding.endLine),
            description: finding.description.slice(0, 3000),
            evidence: finding.evidence.slice(0, 4000),
            impact: finding.impact.slice(0, 1500),
            recommendation: finding.recommendation.slice(0, 2500),
            originalSnippet: finding.originalSnippet.slice(0, 12000),
            proposedCode: finding.proposedCode.slice(0, 12000),
            verificationStatus: finding.verificationStatus,
            patchStatus: finding.patchStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (finding.editedCode !== undefined) docData.editedCode = finding.editedCode.slice(0, 12000);
          if (finding.reproductionSteps) docData.reproductionSteps = finding.reproductionSteps.slice(0, 2000);
          if (finding.expectedResult) docData.expectedResult = finding.expectedResult.slice(0, 1000);
          if (finding.actualResult) docData.actualResult = finding.actualResult.slice(0, 1000);
          if (finding.resourceImpact) docData.resourceImpact = finding.resourceImpact.slice(0, 1000);
          if (finding.orchestratorNotes) docData.orchestratorNotes = finding.orchestratorNotes.slice(0, 2000);
          if (finding.validationNotes) docData.validationNotes = finding.validationNotes.slice(0, 2000);
          if (finding.strategyUsed) docData.strategyUsed = finding.strategyUsed.slice(0, 120);
          findingBatch.set(findingRef, docData);
        }
      }
      await findingBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sessionPath);
  }
}

export async function syncPatchActionToCloud(params: {
  userId: string;
  sessionId: string;
  finding: Finding;
  updatedFile?: ProjectFile;
  appliedPatchesCount: number;
}): Promise<void> {
  const sessionId = sanitizeId(params.sessionId);
  const findingId = sanitizeId(params.finding.id);
  const findingPath = `sessions/${sessionId}/findings/${findingId}`;

  try {
    const activeDb = getActiveDb();
    const sessionRef = doc(activeDb, 'sessions', sessionId);
    const sessionSnap = await getDoc(sessionRef);
    if (!sessionSnap.exists()) return;

    const findingRef = doc(activeDb, 'sessions', sessionId, 'findings', findingId);
    const findingSnap = await getDoc(findingRef);
    if (findingSnap.exists()) {
      const updatePayload: Record<string, unknown> = {
        patchStatus: params.finding.patchStatus,
        validationNotes: (params.finding.validationNotes || '').slice(0, 2000),
        updatedAt: serverTimestamp(),
      };
      if (params.finding.editedCode !== undefined) {
        updatePayload.editedCode = params.finding.editedCode.slice(0, 12000);
      }
      await updateDoc(findingRef, updatePayload);
    }

    if (params.updatedFile) {
      const fileId = sanitizeId(params.updatedFile.id);
      const fileRef = doc(activeDb, 'sessions', sessionId, 'files', fileId);
      const fileSnap = await getDoc(fileRef);
      if (fileSnap.exists()) {
        await updateDoc(fileRef, {
          content: params.updatedFile.content.slice(0, 190000),
          lineCount: Math.min(50000, params.updatedFile.lineCount),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await updateDoc(sessionRef, {
      appliedPatchesCount: Math.max(0, params.appliedPatchesCount),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, findingPath);
  }
}

export async function saveLtmExperienceToCloud(
  userId: string,
  exp: LtmExperience
): Promise<void> {
  const expId = sanitizeId(exp.id);
  const path = `ltmExperiences/${expId}`;
  try {
    await setDoc(doc(getActiveDb(), 'ltmExperiences', expId), {
      ownerId: userId,
      sessionId: sanitizeId(exp.sessionId),
      agent: exp.agent,
      issueCategory: exp.issueCategory.slice(0, 100),
      language: exp.language.slice(0, 60),
      strategyUsed: exp.strategyUsed.slice(0, 120),
      stateSignature: exp.stateSignature.slice(0, 200),
      actionTaken: exp.actionTaken.slice(0, 120),
      outcome: exp.outcome,
      reward: Number(exp.reward),
      qValueBefore: Number(exp.qValueBefore),
      qValueAfter: Number(exp.qValueAfter),
      summary: exp.summary.slice(0, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadSessionFromCloud(
  userId: string,
  sessionId: string
): Promise<{
  session: CloudSessionSummary;
  files: ProjectFile[];
  findings: Finding[];
} | null> {
  const cleanSessionId = sanitizeId(sessionId);
  const sessionPath = `sessions/${cleanSessionId}`;

  try {
    const activeDb = getActiveDb();
    const sessionSnap = await getDoc(doc(activeDb, 'sessions', cleanSessionId));
    if (!sessionSnap.exists()) return null;
    const data = sessionSnap.data();

    const filesQuery = query(
      collection(activeDb, 'sessions', cleanSessionId, 'files'),
      where('ownerId', '==', userId),
      limit(60)
    );
    const findingsQuery = query(
      collection(activeDb, 'sessions', cleanSessionId, 'findings'),
      where('ownerId', '==', userId),
      limit(100)
    );

    const [filesSnap, findingsSnap] = await Promise.all([
      getDocs(filesQuery),
      getDocs(findingsQuery),
    ]);

    const files: ProjectFile[] = filesSnap.docs
      .map((d) => {
        const f = d.data();
        return {
          id: d.id,
          path: String(f.path),
          language: String(f.language || 'text'),
          content: String(f.content || ''),
          originalContent: String(f.originalContent || f.content || ''),
          lineCount: Number(f.lineCount || 0),
        };
      })
      .sort((a, b) => a.path.localeCompare(b.path));

    const findings: Finding[] = findingsSnap.docs.map((d) => {
      const f = d.data();
      return {
        id: d.id,
        issueCode: String(f.issueCode),
        agent: f.agent,
        title: String(f.title),
        severity: f.severity,
        filePath: String(f.filePath),
        startLine: Number(f.startLine || 1),
        endLine: Number(f.endLine || 1),
        description: String(f.description || ''),
        evidence: String(f.evidence || ''),
        impact: String(f.impact || ''),
        recommendation: String(f.recommendation || ''),
        originalSnippet: String(f.originalSnippet || ''),
        proposedCode: String(f.proposedCode || ''),
        editedCode: f.editedCode !== undefined ? String(f.editedCode) : undefined,
        verificationStatus: f.verificationStatus || 'verified',
        patchStatus: f.patchStatus || 'proposed',
        reproductionSteps: f.reproductionSteps ? String(f.reproductionSteps) : undefined,
        expectedResult: f.expectedResult ? String(f.expectedResult) : undefined,
        actualResult: f.actualResult ? String(f.actualResult) : undefined,
        resourceImpact: f.resourceImpact ? String(f.resourceImpact) : undefined,
        orchestratorNotes: f.orchestratorNotes ? String(f.orchestratorNotes) : undefined,
        validationNotes: f.validationNotes ? String(f.validationNotes) : undefined,
        strategyUsed: f.strategyUsed ? String(f.strategyUsed) : undefined,
      };
    });

    const session: CloudSessionSummary = {
      id: sessionSnap.id,
      projectName: String(data.projectName || 'Untitled Project'),
      sourceType: data.sourceType || 'upload',
      repoUrl: data.repoUrl ? String(data.repoUrl) : undefined,
      branch: String(data.branch || 'main'),
      languages: Array.isArray(data.languages) ? data.languages : [],
      frameworks: Array.isArray(data.frameworks) ? data.frameworks : [],
      fileCount: Number(data.fileCount || files.length),
      analysisSummary: data.analysisSummary ? String(data.analysisSummary) : undefined,
      status: data.status || 'completed',
      modelUsed: String(data.modelUsed || 'gemini-4-hydrogen'),
      findingsCount: Number(data.findingsCount || findings.length),
      criticalCount: Number(data.criticalCount || 0),
      highCount: Number(data.highCount || 0),
      mediumCount: Number(data.mediumCount || 0),
      lowCount: Number(data.lowCount || 0),
      appliedPatchesCount: Number(data.appliedPatchesCount || 0),
      conflictsResolvedCount: Number(data.conflictsResolvedCount || 0),
      conflicts: Array.isArray(data.conflicts) ? data.conflicts : [],
      createdAt: toIso(data.createdAt),
      updatedAt: toIso(data.updatedAt),
    };

    return { session, files, findings };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, sessionPath);
  }
}

export async function deleteCloudSession(userId: string, sessionId: string): Promise<void> {
  const cleanSessionId = sanitizeId(sessionId);
  const sessionPath = `sessions/${cleanSessionId}`;
  try {
    const activeDb = getActiveDb();
    const filesSnap = await getDocs(
      query(collection(activeDb, 'sessions', cleanSessionId, 'files'), where('ownerId', '==', userId), limit(100))
    );
    const findingsSnap = await getDocs(
      query(collection(activeDb, 'sessions', cleanSessionId, 'findings'), where('ownerId', '==', userId), limit(100))
    );
    const batch = writeBatch(activeDb);
    filesSnap.docs.forEach((d) => batch.delete(d.ref));
    findingsSnap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    await deleteDoc(doc(activeDb, 'sessions', cleanSessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, sessionPath);
  }
}
