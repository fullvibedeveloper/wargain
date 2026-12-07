# Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict PII Isolation**: `/users/{userId}` stores email and display info; only the authenticated owner (`request.auth.uid == userId`) can read or write it.
2. **Owner-Scoped Private Records**: `/analyses/{analysisId}` and `/sparring_sessions/{sessionId}` strictly require `userId == request.auth.uid` on create, get, list, update, and delete.
3. **Immutable Verified Ledger**: `/verified_receipts/{receiptId}` contains zero PII, enforces `visibility == 'public'`, validates `contributorUid == request.auth.uid` on create/delete, and forbids all client `update` operations so verified market prices cannot be altered retroactively.
4. **Terminal State Locking**: Once an analysis reaches `outcomeStatus` of `'deal'` or `'walked_away'`, or a sparring session reaches `status` of `'deal_reached'` or `'walked_away'`, further updates are rejected.
5. **Verified Identity & Server Timestamps**: All writes require `request.auth.token.email_verified == true` and strict `request.time` timestamp matching (`createdAt == request.time`, `updatedAt == request.time`).
6. **Path ID & Payload Boundary Guards**: All single-document operations validate `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), and every string and array enforces explicit `.size()` ceilings.

## 2. The Dirty Dozen Adversarial Payloads
1. **Identity Spoofing on Analysis Create**: `{ "userId": "victim_uid", ... }` by `attacker_uid` -> MUST DENY.
2. **Shadow Field Injection on Analysis Create**: Valid payload + `{ "isAdmin": true }` -> MUST DENY (`hasOnly`).
3. **Unverified Email Write**: Valid payload with `email_verified: false` -> MUST DENY.
4. **PII Cross-User Read**: `GET /users/victim_uid` by `attacker_uid` -> MUST DENY.
5. **Blanket List Scraping**: `LIST /analyses` without `where('userId', '==', uid)` -> MUST DENY.
6. **Client Timestamp Forgery**: `createdAt` set to backdated timestamp instead of `request.time` -> MUST DENY.
7. **Terminal State Mutation**: Updating `/analyses/{id}` when `existing().outcomeStatus == 'deal'` -> MUST DENY.
8. **Immutable Field Tampering**: Updating `/analyses/{id}` attempting to modify `fairMedian` or `userId` -> MUST DENY (`affectedKeys().hasOnly`).
9. **Value Poisoning on Allowed Update Key**: Updating `outcomeNotes` to a 2000-char string -> MUST DENY (`isValidAnalysis` size cap `<= 400`).
10. **Path ID Poisoning**: Creating `/analyses/../../../evil$id` or 200-char ID -> MUST DENY (`isValidId`).
11. **Verified Receipt Tampering**: `UPDATE /verified_receipts/{id}` changing `finalPrice` -> MUST DENY (`allow update: if false`).
12. **Array Flood Attack**: Creating `/verified_receipts/{id}` with 25 `itemKeywords` or non-string element -> MUST DENY (`size() <= 10` & element type guard).
