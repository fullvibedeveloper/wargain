/**
 * Phase 0 Security Test Specification for TawarLab Firestore Rules.
 * Verifies the 12 Dirty Dozen adversarial payloads against firestore.rules expectations.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  collection: 'users' | 'analyses' | 'verified_receipts' | 'sparring_sessions';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Identity Spoofing on Analysis Create',
    collection: 'analyses',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().userId must strictly equal request.auth.uid',
    payload: { userId: 'victim_uid', mode: 'buyer', itemName: 'Sony A6400' },
  },
  {
    id: 'DD-02',
    name: 'Shadow Field Injection on Analysis Create',
    collection: 'analyses',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'keys().hasOnly() rejects undeclared ghost keys such as isAdmin or isVerified',
    payload: { userId: 'attacker_uid', isAdmin: true, mode: 'buyer' },
  },
  {
    id: 'DD-03',
    name: 'Unverified Email Write',
    collection: 'verified_receipts',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isVerifiedUser() enforces request.auth.token.email_verified == true',
    payload: { contributorUid: 'unverified_uid', finalPrice: 1200000 },
  },
  {
    id: 'DD-04',
    name: 'Cross-User PII Read',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'users/{userId} restricts get strictly to request.auth.uid == userId',
    payload: { targetPath: '/users/victim_uid' },
  },
  {
    id: 'DD-05',
    name: 'Unscoped Analyses List Query',
    collection: 'analyses',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow list requires resource.data.userId == request.auth.uid',
    payload: { query: 'collection(db, "analyses")' },
  },
  {
    id: 'DD-06',
    name: 'Client Timestamp Forgery',
    collection: 'analyses',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt and updatedAt must strictly equal request.time',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-07',
    name: 'Terminal State Mutation on Closed Deal',
    collection: 'analyses',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'existing().outcomeStatus must be "pending" before recording outcome',
    payload: { outcomeStatus: 'walked_away', finalDealPrice: 0 },
  },
  {
    id: 'DD-08',
    name: 'Immutable Field Tampering on Analysis Update',
    collection: 'analyses',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'affectedKeys().hasOnly(["outcomeStatus","finalDealPrice","outcomeNotes","updatedAt"]) blocks fairMedian tampering',
    payload: { fairMedian: 1, outcomeStatus: 'deal' },
  },
  {
    id: 'DD-09',
    name: 'Value Poisoning on Allowed Update Field',
    collection: 'analyses',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidAnalysis(incoming()) enforces outcomeNotes.size() <= 400 on every update',
    payload: { outcomeNotes: 'x'.repeat(2000), outcomeStatus: 'deal' },
  },
  {
    id: 'DD-10',
    name: 'Path Variable ID Poisoning',
    collection: 'analyses',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId(analysisId) enforces regex ^[a-zA-Z0-9_\\-]+$ and size <= 128',
    payload: { documentId: 'bad$id/../'.repeat(20) },
  },
  {
    id: 'DD-11',
    name: 'Verified Receipt Retroactive Tampering',
    collection: 'verified_receipts',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'verified_receipts sets allow update: if false to keep price proofs immutable',
    payload: { finalPrice: 50000000 },
  },
  {
    id: 'DD-12',
    name: 'Array Flood & Type Injection on Receipt Keywords',
    collection: 'verified_receipts',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'itemKeywords bounded to size() <= 10 and checked for string element type',
    payload: { itemKeywords: Array.from({ length: 25 }, (_, i) => i) },
  },
];
