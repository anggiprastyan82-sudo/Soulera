# SOULERA Security Specification & Invariants

## 1. Core Data Invariants
1. **Strict Multi-Tenant Isolation**: Every business document (`products`, `categories`, `product_variants`, `inventory_movements`, `transactions`, `transaction_items`, `customers`, `suppliers`, `outlets`, `websites`, `website_pages`, `subscriptions`, `invoices`) belongs to a single `workspaceId` whose owner is verified against `/workspaces/$(workspaceId).data.ownerId` or `/workspace_members/$(workspaceId + '_' + uid)`.
2. **No Self-Assigned Roles**: On registration, a user cannot assign `role: 'super_admin'` or escalate `status` or `role`. Super Admin privileges are granted strictly via `super_admins/{uid}` or verified runtime bootstrap email `anggiprastyan82@gmail.com`.
3. **Immutable Invoice & Payment Protection**: Invoices store a `packageSnapshot` at creation time. Merchants may only create `'unpaid'` invoices and submit a payment proof (`status: 'waiting_verification'`). Only `super_admin` may transition an invoice to `'paid'` or `'rejected'` and activate a paid subscription.
4. **Package Management Lockdown**: Only `super_admin` can create, edit, publish, archive, or delete documents in `subscription_plans`, `subscription_features`, `package_history`, `payment_settings`, and `platform_settings`.
5. **PII Isolation**: User email/profile documents in `users/{userId}` are readable only by the owner (`request.auth.uid == userId`) or `super_admin`.
6. **Public Read Surface**: Only `subscription_plans` (for landing page pricing), `subscription_features`, `platform_settings/landing`, and published `websites` (`isPublished == true`) are publicly readable.

## 2. "Dirty Dozen" Attack Payloads (Must All Return `PERMISSION_DENIED`)
1. Regular user writes `role: 'super_admin'` on `users/{uid}` create.
2. Regular user updates `users/{uid}` to change `role` from `'business_owner'` to `'super_admin'`.
3. Spoofed token `{ email: 'anggiprastyan82@gmail.com', email_verified: false }` writes to `subscription_plans/hack`.
4. User A creates a `products/p1` with `workspaceId` belonging to User B.
5. User A reads `transactions` list query scoped to User B's `workspaceId`.
6. User A updates `invoices/inv1` to set `status: 'paid'` directly after uploading proof.
7. User A injects an extra shadow field `isVerified: true` into `invoices/inv1` update.
8. User A creates `products/../../etc/passwd` (invalid document ID > 128 chars or special chars).
9. User A modifies `subscription_plans/pro` to set `monthlyPrice: 0`.
10. User A modifies `payment_settings/default` to replace QRIS image or bank account.
11. Unauthenticated caller reads `users/{uid}` (PII leak test).
12. Regular user reads `invoices` belonging to another workspace or alters `createdAt`/`ownerId` immutable fields.
