import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static and structural verification suite for EvoTest Firestore Security Rules.
 * Verifies that all collections declared in firebase-blueprint.json are secured
 * and that every "Dirty Dozen" attack vector is blocked by explicit rule gates.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

function loadRules(): string {
  if (fs.existsSync(rulesPath)) return fs.readFileSync(rulesPath, 'utf8');
  return fs.readFileSync(draftPath, 'utf8');
}

test('all blueprint collections have explicit match blocks', () => {
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
  const rules = loadRules();
  assert.ok(rules.includes("rules_version = '2';"), 'Must use rules_version 2');
  assert.ok(rules.includes('match /{document=**} {\n      allow read, write: if false;'), 'Must start with default deny-all');

  const expectedMatchers = [
    'match /users/{userId}',
    'match /sessions/{sessionId}',
    'match /files/{fileId}',
    'match /findings/{findingId}',
    'match /ltmExperiences/{experienceId}',
  ];
  for (const matcher of expectedMatchers) {
    assert.ok(rules.includes(matcher), `Missing rule matcher: ${matcher}`);
  }
  assert.equal(Object.keys(blueprint.firestore).length, 5);
});

test('Dirty Dozen 1-6: Identity, shadow fields, email verification, PII, ID poisoning, timestamps', () => {
  const rules = loadRules();
  assert.ok(rules.includes('request.auth.token.email_verified == true'), 'Must require verified email');
  assert.ok(rules.includes('allow list: if false;'), 'Users collection must deny list (PII isolation)');
  assert.ok(rules.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"), 'Must harden path IDs against poisoning');
  assert.ok(rules.includes('incoming().createdAt == request.time'), 'Must enforce server timestamp on create');
  assert.ok(rules.includes('incoming().updatedAt == request.time'), 'Must enforce server timestamp on update');
  assert.ok(rules.includes('incoming().keys().hasOnly('), 'Must block shadow fields on create');
});

test('Dirty Dozen 7-12: Master gate, terminal state, immutability, action-based updates, secure list queries', () => {
  const rules = loadRules();
  assert.ok(rules.includes('sessionOwnedByCaller(sessionId)'), 'Subcollections must enforce parent Master Gate');
  assert.ok(rules.includes("existing().status != 'archived'"), 'Archived sessions must be terminally locked');
  assert.ok(rules.includes('incoming().ownerId == existing().ownerId'), 'ownerId must be immutable');
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'), 'createdAt must be immutable');
  assert.ok(rules.includes('incoming().diff(existing()).affectedKeys().hasOnly('), 'Updates must use action-based affectedKeys allowlists');
  assert.ok(!rules.includes('allow list: if isSignedIn();'), 'Must never allow blanket unscoped list queries');
  assert.ok(!rules.includes('allow list: if isVerifiedUser();'), 'Must scope list queries to existing().ownerId');
});
