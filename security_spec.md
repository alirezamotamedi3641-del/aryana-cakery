# Aryana Cakery Media Dashboard — Firestore Security Specification

## 1. Data Invariants
1. **Default Deny:** All unmatched Firestore paths are strictly denied for both reads and writes.
2. **Draft Confidentiality:** Public visitors can only `get` or `list` documents in `galleryCakes` where `published == true`. Any attempt to read or query unpublished drafts without verified admin credentials is rejected.
3. **Verified Admin Only Mutations:** Only verified Firebase Authentication accounts matching the bootstrapped admin email (`alirezamotamedi3641@gmail.com` with `email_verified == true`) or an explicitly authorised document in `admins/{uid}` (with `email_verified == true`) may create, update, or delete records in `galleryCakes`, `galleryTags`, or `admins`.
4. **No Self-Elevation:** Non-admin users cannot read, create, update, or delete documents in `admins/{adminUid}`.
5. **Schema & Volumetric Strictness:** Every document write enforces exact required and allowed keys (`hasAll` + `hasOnly`), string length bounds, enum allowlists, bounded arrays (`tags.size() <= 30`, `images.size() >= 1 && images.size() <= 12`), immutable `createdAt`/`createdBy`, and server-enforced `request.time` timestamps.
6. **Path ID Hardening:** Single-document operations validate document IDs against `^[a-zA-Z0-9_\-]+$` (`<= 128` chars).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Draft List:** Anonymous user calls `getDocs(collection(db, 'galleryCakes'))` without `where('published', '==', true)`.
2. **Unauthenticated Draft Get:** Anonymous user calls `getDoc(doc(db, 'galleryCakes', 'draft-cake-1'))` where `published == false`.
3. **Unauthenticated Cake Create:** Anonymous user attempts to create a published cake in `galleryCakes`.
4. **Non-Admin Signed-In Mutation:** Authenticated Google user with an unauthorised email attempts to create or update a cake in `galleryCakes`.
5. **Unverified Admin Email Spoof:** Token carrying `email: 'alirezamotamedi3641@gmail.com'` but `email_verified: false` attempts to read drafts or write a cake.
6. **Privilege Escalation (Self-Admin):** Non-admin user attempts `setDoc(doc(db, 'admins', user.uid), { email: ..., role: 'admin', ... })`.
7. **Shadow / Ghost Field Injection:** Verified admin attempts to create a `galleryCakes` doc containing an extra undocumented key (`isVerified: true`).
8. **Immutable Field Tampering:** Verified admin attempts to update `createdAt` or `createdBy` on an existing `galleryCakes` doc.
9. **Client Timestamp Forgery:** Verified admin attempts to create a cake with a fabricated `createdAt` timestamp instead of `serverTimestamp()`.
10. **ID Poisoning:** Verified admin attempts to create a cake with an invalid or oversized document ID (`"../evil/id"` or 200-char string).
11. **Value / Enum Poisoning:** Verified admin attempts to set `occasion: "InvalidOccasion"` or `tiers: "99"` or `images: []` (empty array).
12. **PII Blanket Read on Admins:** Non-admin signed-in user attempts to read `admins/{adminUid}` to harvest admin email addresses.
