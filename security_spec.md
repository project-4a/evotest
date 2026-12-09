# EvoTest Firestore Security Specification (Phase 0)

## Data Invariants
1. **User Profile Privacy (PII Isolation)**: `/users/{userId}` stores email and profile metadata and is readable/writable strictly by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`). Collection listing is permanently denied (`allow list: if false`).
2. **Session Ownership & Immutability**: `/sessions/{sessionId}` belongs strictly to `ownerId == request.auth.uid`. `ownerId` and `createdAt` are immutable after creation. Once `status == 'archived'`, no further updates are permitted (Terminal State Locking).
3. **Master Gate Relational Integrity**: Subcollections `/sessions/{sessionId}/files/{fileId}` and `/sessions/{sessionId}/findings/{findingId}` verify parent session existence and ownership via `get(/databases/$(database)/documents/sessions/$(sessionId)).data.ownerId == request.auth.uid` on writes, and require `sessionId` and `ownerId` to match path and caller UID.
4. **Long-Term Memory RL Auditability**: `/ltmExperiences/{experienceId}` records immutable RL state-action-reward transitions scoped to `ownerId == request.auth.uid`. Updates are forbidden (`allow update: if false`).
5. **Temporal & Volumetric Integrity**: All `createdAt` and `updatedAt` fields must strictly equal `request.time`. All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), and every string and list enforces explicit `.size()` bounds.

## The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Session Create**: Creating `/sessions/sess-1` with `ownerId: "victim-uid"` while authenticated as `"attacker-uid"`. -> Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection on User Profile**: Creating `/users/attacker-uid` with extra ghost key `isAdmin: true`. -> Expected: `PERMISSION_DENIED`.
3. **Unverified Email Write**: Creating a session with `email_verified: false` in token. -> Expected: `PERMISSION_DENIED`.
4. **PII Blanket Read / List**: Calling `get(/users/victim-uid)` or `list(/users)` as `"attacker-uid"`. -> Expected: `PERMISSION_DENIED`.
5. **Path ID Poisoning**: Creating `/sessions/..%2Fevil` or a 200-char document ID. -> Expected: `PERMISSION_DENIED`.
6. **Timestamp Forgery**: Creating `/sessions/sess-2` with a client-supplied past timestamp instead of `serverTimestamp()` (`request.time`). -> Expected: `PERMISSION_DENIED`.
7. **Orphan Subcollection Write**: Creating `/sessions/nonexistent/findings/f-1` without an existing parent session owned by the caller. -> Expected: `PERMISSION_DENIED`.
8. **Cross-Tenant Finding Injection**: Creating `/sessions/victim-session/findings/f-2` as `"attacker-uid"`. -> Expected: `PERMISSION_DENIED`.
9. **Terminal State Violation**: Updating a session whose `status` is already `'archived'`. -> Expected: `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Updating a session to change `ownerId` or `createdAt`. -> Expected: `PERMISSION_DENIED`.
11. **Value Poisoning on Finding Update**: Updating `patchStatus` to an invalid string `"auto_hacked"` or injecting a 500KB string into `validationNotes`. -> Expected: `PERMISSION_DENIED`.
12. **Unscoped List Query Scraping**: Listing `/sessions` or `/ltmExperiences` without filtering `ownerId == request.auth.uid`. -> Expected: `PERMISSION_DENIED`.
