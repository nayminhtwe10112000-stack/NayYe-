# Security Specification - Myan-Myanglish

## Data Invariants
1. A dictionary entry must have both `mm` (Myanmar) and `en` (Myanglish) fields.
2. A dictionary entry must belong to a specific user (`userId`).
3. Users can only read and write their own dictionary entries.
4. Users cannot modify their `uid` or `createdAt` after profile creation.
5. `mm` and `en` fields must be strings with reasonable size limits.

## The "Dirty Dozen" Payloads (Denial Expected)

1. **Identity Spoofing**: Attempt to create a dictionary entry for another user.
   ```json
   { "mm": "မင်္ဂလာပါ", "en": "mingalarpar", "userId": "attacker_id", "createdAt": "2026-04-25T04:26:48Z" }
   ```
2. **Resource Poisoning**: Extremely long `mm` word (e.g., 10KB).
3. **Ghost Field**: Adding `isAdmin: true` to a user profile.
4. **Orphaned Write**: Creating a dictionary entry without a `userId`.
5. **State Shortcut**: Updating `createdAt` on an existing entry.
6. **Type Mismatch**: Sending `mm` as a boolean.
7. **Cross-User Read**: Trying to list another user's dictionary.
8. **Malicious ID**: Using a 1MB string as a document ID.
9. **Email Spoofing**: Creating a user profile with an unverified email (if email verified check is enabled).
10. **Shadow Update**: Updating an entry with extra fields like `score: 100`.
11. **Negative Size**: Sending an empty string for `mm`.
12. **System Field Injection**: Trying to write to a reserved path (if any).

## Test Runner (Initial Draft)
(Will be implemented in `firestore.rules.test.ts` if requested, but focuses on the `firestore.rules` for now).
