# CampusTrader

CampusTrader is a managed campus marketplace for MUST students. Students browse a curated catalogue; suppliers submit products to CampusTrader; the CampusTrader team reviews supplier details, confirms availability, sets the customer price and coordinates fulfilment.

CampusTrader is not intended to be a direct buyer-to-seller classifieds platform. Supplier contact details and submission photos are private to the supplier and authorized administrators.

## Current customer workflow

1. Browse the catalogue without creating an account.
2. Sign in when adding items to a cart and sending an enquiry.
3. CampusTrader stores the enquiry and recalculates item snapshots and displayed prices from active listings in the database.
4. The customer is taken to WhatsApp with an enquiry reference and the verified item snapshot.
5. CampusTrader confirms stock, final price, delivery or collection details manually before an order is accepted.

A WhatsApp message or saved enquiry is **not** a confirmed order, proof of payment or delivery booking. M-Pesa STK Push, protected checkout, escrow and automated order tracking are not active in this release.

## Supplier workflow

1. A supplier signs in and submits product details, an asking price, contact number and product photos through `/sell`.
2. The submission and photos are stored privately.
3. An administrator reviews the details, sets the customer price and records an approval or rejection.
4. Approval means the item is ready for catalogue creation. It does not automatically publish a listing; an administrator still creates and checks the public listing.

Administrator routes:
- `/admin` — moderation and platform administration
- `/admin/enquiries` — saved WhatsApp enquiries and customer follow-up
- `/admin/suppliers` — supplier intake and review

Customer route:
- `/orders` — enquiry history, not a confirmed-order tracker

## Security model

- Supabase Auth sessions use `@supabase/ssr` cookie storage and a server-side PKCE callback. Access and refresh tokens must never be added to redirect URLs.
- Administrator membership is bound to `auth.users.id` in `public.admins.user_id`. `public.is_admin()` checks the current Auth user ID and requires a confirmed email.
- Admin role changes go through `public.admin_set_user_role`, which validates the caller and the target user's confirmed Auth email.
- Row Level Security is enabled on application data. Anonymous access is limited to intentionally public catalogue projections and public media.
- Enquiry items and prices are canonicalized by a database trigger/RPC. Customers cannot insert enquiry status or administrator notes.
- Supplier submissions and their images are private and scoped to the supplier and administrators.

### Storage buckets

| Bucket | Visibility | Purpose |
|---|---|---|
| `listing-media` | Public | Approved catalogue images and videos |
| `profile-media` | Public | Profile avatars |
| `community-media` | Public | Community images |
| `verification-media` | Private | Identity and verification documents |
| `supplier-submissions` | Private | Unpublished supplier product photos |
| `order-dispute-evidence` | Private | Dispute evidence |

Never place identity documents, private supplier photos or dispute evidence in a public bucket.

## Supabase migrations

The authoritative database history is `supabase/migrations/`. The repository contains the 41 migrations recorded in the connected production project's `supabase_migrations.schema_migrations` ledger as of 8 December 2026, with their recorded SQL statements.

All standalone SQL scripts under `supabase/` are disabled historical artifacts. **Do not execute them.** They may contain obsolete policies or settings that conflict with the current database.

See [Supabase migration and recovery notes](docs/SUPABASE_MIGRATIONS.md) before making database changes. Do not reset or replay migrations against production. A clean-room rebuild must first be tested against a separate staging project and compared with the live schema.

## Environment variables

Required:

```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

The legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` name is also supported where already configured.

For Google OAuth, configure the Supabase provider and allow the exact callback URL:

```text
https://<your-app-domain>/auth/callback
```

## Local development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Before submitting a change:

```bash
npm run lint
npx tsc --noEmit
npm run build
node --test tests/*.test.mjs
```

## Known release limitations

- WhatsApp enquiries are manually confirmed by CampusTrader.
- No automated payment verification, escrow, STK Push or money movement is active.
- There is no inventory reservation; administrators must reconfirm stock.
- Delivery fees and fulfilment details are agreed manually.
- Supplier approval does not auto-publish a listing.
- The existing codebase still contains legacy peer-to-peer messaging, order and delivery components; they must not be treated as supported customer workflows until explicitly re-enabled and audited.

Production domain: https://campus-trader.vercel.app
