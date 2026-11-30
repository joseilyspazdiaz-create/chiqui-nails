# Security Specification — Chiqui_Nails Loyalty Card

## 1. Data Invariants
1. **Default-Deny Baseline**: Every path not explicitly matched is denied (`allow read, write: if false`).
2. **Valid Document IDs**: All `clientId` and `settingId` path variables must match `^[a-zA-Z0-9_-]+$` and be <= 128 chars.
3. **Strict Schema Enforcement**: `clients/{clientId}` requires exact keys (`name`, `nameNormalized`, `nameTokens`, `phone`, `phoneDigits`, `hearts`, `lastVisit`, `markedForDeletion`, `adminProof`, `createdAt`, `updatedAt`) with zero ghost fields.
4. **Hearts Range Invariant**: `hearts` must be an integer between `0` and `5` inclusive.
5. **Date Format Invariant**: `lastVisit` must match `^\d{4}-\d{2}-\d{2}$` (10 characters).
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` on creation; `updatedAt` must equal `request.time` and `createdAt` must remain immutable on update.
7. **Admin Proof Gate**: Every write (`create`, `update`) to `clients` must supply `adminProof` matching the active SHA-256 `passphraseHash` stored in `/settings/security` (or the initial default hash for `nails` if `/settings/security` has not yet been initialized).
8. **Two-Step Verified Delete**: Clients can only be deleted after an authenticated admin proof update sets `markedForDeletion == true`.
9. **Passphrase Rotation Guard**: `/settings/security` can only be updated if `incoming().previousHash == existing().passphraseHash`.
10. **Bounded List Queries**: `allow list` on `clients` enforces a strict query limit (`request.query.limit <= 200`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Ghost Field Injection**: Creating a client with an extra `"isVip": true` field.
2. **Hearts Out of Bounds (High)**: Setting `hearts: 6` or `hearts: 99`.
3. **Hearts Out of Bounds (Negative)**: Setting `hearts: -1` or `hearts: "3"` (wrong type).
4. **Invalid Admin Proof**: Creating or updating a client with an incorrect `adminProof` SHA-256 string.
5. **Client-Forged Timestamp**: Setting `createdAt` or `updatedAt` to a past/future timestamp instead of `request.time`.
6. **Immutable `createdAt` Mutation**: Updating `createdAt` on an existing client document.
7. **Malformed `lastVisit` Date**: Setting `lastVisit: "2026/11/29"` or `"yesterday"`.
8. **Oversized Name / Resource Poisoning**: Setting `name` to a 500-character string or `clientId` > 128 chars.
9. **Unbounded `nameTokens` Array**: Sending 25 items in `nameTokens` (max 8) or non-string first element.
10. **Unauthorized Direct Delete**: Calling `deleteDoc` on a client whose `markedForDeletion` is `false`.
11. **Unauthorized Passphrase Hijack**: Updating `/settings/security` without `previousHash == existing().passphraseHash`.
12. **Unbounded Collection Dump**: Listing `/clients` without a query `limit` or with `limit > 200`.
