# Security Specification — TestForge Firestore Rules

## 1. Data Invariants
1. **User Isolation**: `/users/{userId}` documents contain no email PII and can only be read or written by the authenticated user matching `userId`.
2. **Quiz Ownership & Safe Sharing**: `/quizzes/{quizId}` can only be created, updated, deleted, or listed by its `ownerId`. Single-document `get` is permitted for anyone with the exact `quizId` only when `isShared == true`.
3. **Master Gate on Question Banks**: `/quizzes/{quizId}/banks/{bankId}` only accepts `bankId == 'main'`, enforces a bounded list of 1–60 MCQ objects, and derives read/write authority directly from parent `/quizzes/{quizId}` via `get()`.
4. **Immutable Attempt Records**: `/attempts/{attemptId}` requires `status == 'completed'`, verifies the referenced parent `/quizzes/{quizId}` exists and is accessible (shared or owned by caller), is strictly owner-only on read/list/delete, and forbids all updates (`allow update: if false`).
5. **Temporal & Structural Integrity**: All `createdAt`/`updatedAt` timestamps must match `request.time`. All IDs match `^[a-zA-Z0-9_\-]+$` (`<= 64` or `128` chars). Every string and array enforces explicit length/size bounds.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Identity Spoofing on Quiz Create**: `ownerId: "victim_uid"` while signed in as `attacker_uid`.
2. **Shadow Field Injection on Quiz Create**: Adding `{ isVerified: true, role: "admin" }` alongside valid quiz fields.
3. **Unverified Email Write**: Signed-in token with `email_verified: false` attempting to create a quiz or attempt.
4. **ID Poisoning**: Document path `/quizzes/` + 200-char string containing spaces or special characters.
5. **Client Timestamp Forgery**: Creating a quiz with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
6. **Blanket List Scraping**: Listing `/quizzes` without `where('ownerId', '==', auth.uid)`.
7. **Unauthorized Private Bank Read**: Reading `/quizzes/{privateQuizId}/banks/main` as a non-owner.
8. **Unbounded Question Bank Attack**: Writing 61+ items into `QuizBank.questions`.
9. **Type Poisoning on Quiz Update**: Updating `durationMinutes` to `"999"` (string) or `-5` (negative).
10. **Immutable Field Mutation**: Updating `Quiz.ownerId` or `Quiz.createdAt`.
11. **Post-Completion Attempt Tampering**: Updating an existing `/attempts/{attemptId}` to inflate `scorePercent`.
12. **Orphaned Attempt Injection**: Creating an `/attempts/{attemptId}` pointing to a non-existent `quizId` or a private quiz owned by someone else.
