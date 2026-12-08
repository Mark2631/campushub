# Supabase migration history and recovery

**Connected project:** `hnhhednibexcfwfizawy`  
**Checked:** 8 December 2026

## Authoritative state

The production project's `supabase_migrations.schema_migrations` table contained 50 recorded migrations. The repository migration directory has been reconciled to those 50 exact version/name paths. Where a migration file was missing or its contents differed, the recorded `statements` array from the live migration ledger was used to restore the source.

The following release migrations are part of that ledger:

- `20261208050836_revoke_anon_listing_sponsorship_execution`
- `20261208051004_create_persistent_whatsapp_order_enquiries`
- `20261208051137_consolidate_whatsapp_enquiry_select_policy`
- `20261208051148_restrict_marketplace_storage_upload_types_and_sizes`
- `20261208051256_secure_public_marketplace_projection_views`
- `20261208055227_harden_admin_identity_and_authorization`
- `20261208055442_secure_order_enquiry_creation`
- `20261208055604_secure_supplier_submissions`
- `20261208060527_require_verified_auth_user_for_admin_promotion`
- `20261208060928_disable_legacy_peer_to_peer_messaging`
- `20261208061026_remove_public_seller_phone_projection`
- `20261208061720_retire_unreleased_checkout_and_fulfilment_rpcs`
- `20261208061759_retire_legacy_admin_payment_and_rider_rpcs`
- `20261208062149_clear_admin_badge_on_demotion`
- `20261208062343_restrict_supplier_submission_insert_columns`
- `20261208062450_rate_limit_supplier_submissions_and_order_enquiries`
- `20261208063820_secure_verification_media_private_bucket`

The repository's migration filenames now match all 50 versions in the live ledger. Unapplied duplicate or obsolete migration files were removed, including the old public `seller-submissions` bucket migration.

## Rules for future changes

1. Make every database change in a new, timestamped file under `supabase/migrations/`.
2. Never edit an already-applied migration. Add a new corrective migration instead.
3. Do not run standalone SQL scripts from the root of `supabase/`; those files are disabled.
4. Before applying a migration, review its RLS, grants, function privileges, triggers and storage policies.
5. Apply changes to a separate staging project first when the migration changes authentication, storage or data access.
6. Verify the production migration ledger after deployment and ensure the exact source file exists in Git.
7. Never run `supabase db reset` or destructive schema operations against the production project.

## Remaining verification

The migration directory and live ledger now have matching migration versions and recorded SQL. That does **not** by itself prove that a brand-new empty project can be rebuilt: some base objects may have been created before the tracked migration chain began or through one-off setup. A clean-room rebuild must be tested in a separate Supabase staging project before it is described as reproducible.

The production database was not reset or rebuilt during this audit.
