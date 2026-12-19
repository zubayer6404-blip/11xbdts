# HALAL PLAY Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every unspecified Firestore path is denied (`allow read, write: if false`).
2. **Verified Identity**: Standard writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Admin Trust Boundary**: Admin privileges are derived solely from verified runtime email (`zubayer6404@gmail.com` with `email_verified == true`) or `/admins/{request.auth.uid}` existence — never from client claims or user profile fields.
4. **PII Isolation**: Phone numbers, email addresses, and player password references are isolated in `/users/{userId}/private/info` and readable/writable only by the owner (`request.auth.uid == userId`) or Admin.
5. **Query Security**: `/users` cannot be listed by non-admins; `/transactions` `list` queries strictly enforce `resource.data.userId == request.auth.uid || isAdmin()`.
6. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on both create and update.
7. **Terminal State Locking**: Once a transaction status reaches `'COMPLETED'` or `'REJECTED'`, non-admin updates are strictly rejected.
8. **Atomic Balance-to-Ledger Guarantee**: Non-admin `/users/{userId}` balance updates require creating a brand-new, unused `/transactions/{lastTxId}` document in the same atomic commit (`!exists` + `getAfter`), matching the exact `amount` and transaction `type`. Signup `BONUS` transactions are allowed strictly on brand-new user creation when linked to an active `/referralCodes/{code}` document with matching `bonusAmount`, while `vipLevel` and post-signup `BONUS` credits remain Admin-only.
9. **Secret Config Isolation**: Admin bot credentials live exclusively in `/siteSettings/adminSecrets`, readable and writable only by Admin (`isAdmin()`).
10. **Affiliate Approval Gate**: Anyone may submit an affiliate application to `/affiliateRequests/{requestId}` strictly with `status: 'PENDING'`, while reading applicant PII and activating `/referralCodes/{code}` require Admin (`isAdmin()`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read Scrape**: Anonymous `list /users` -> `PERMISSION_DENIED`.
2. **Blanket Signed-In PII Leak**: Player B calls `get /users/playerA/private/info` -> `PERMISSION_DENIED`.
3. **Unfiltered Transaction Query**: Player B calls `list /transactions` without `where('userId', '==', playerB)` -> `PERMISSION_DENIED`.
4. **UID Spoofing on Create**: Player B creates `/users/playerA` with `uid: 'playerA'` -> `PERMISSION_DENIED`.
5. **Self-Assigned Admin Escalation**: Player B writes `/admins/{playerB}` -> `PERMISSION_DENIED`.
6. **Shadow Ghost Field Injection**: Player A sends `{ ..., isAdmin: true }` on `/users/playerA` -> `PERMISSION_DENIED` (`hasOnly` check).
7. **ID Poisoning Attack**: Attacker targets `/users/${'A'.repeat(500)}` or invalid characters (`../admin`) -> `PERMISSION_DENIED` (`isValidId`).
8. **Type Poisoning Attack**: Player A updates `balance` to string `"999999"` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Player A creates transaction with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: Player A updates `uid` or `createdAt` on `/users/playerA` -> `PERMISSION_DENIED`.
11. **Terminal Transaction Re-Open**: Player A updates a `'COMPLETED'` transaction back to `'PENDING'` -> `PERMISSION_DENIED`.
12. **Unverified Email Write**: Account with `email_verified: false` attempts to create `/transactions/{id}` -> `PERMISSION_DENIED`.
13. **Silent Unlogged Balance Inflation & Self-VIP Escalation**: Attacker updates `/users/playerA` `balance` or `vipLevel` without an atomic ledger transaction -> `PERMISSION_DENIED`.
14. **Replay of Existing Transaction ID**: Attacker re-uses an old `lastTxId` to credit balance again -> `PERMISSION_DENIED` (`!exists`).
15. **Forged Signup Referral Bonus**: Attacker registers with arbitrary starting `balance: 5000` without an active matching `/referralCodes/{code}` + atomic `BONUS` tx -> `PERMISSION_DENIED`.
16. **Admin Secrets Read Leak**: Non-admin reads `/siteSettings/adminSecrets` -> `PERMISSION_DENIED`.
17. **Self-Approved Affiliate Request & Referral Activation**: Applicant submits `/affiliateRequests/aff_1` with `status: 'APPROVED'` or attempts to write `/referralCodes/MYCODE` -> `PERMISSION_DENIED`.
