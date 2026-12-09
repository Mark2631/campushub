# CampusTrader administrator quick reference

## Current administrator routes

- `/admin` — users, businesses, listings, verifications, reports and communities.
- `/admin/enquiries` — saved WhatsApp cart enquiries and customer follow-up.
- `/admin/suppliers` — private supplier submissions, photos, supplier prices and CT customer-price review.

## Managed marketplace workflow

### Supplier submissions

1. Open **Supplier submissions**.
2. Review the supplier's contact details, product description, asking price and private photos.
3. Contact the supplier to confirm item condition and availability.
4. Set the intended CampusTrader customer price.
5. Add an internal note and choose Submitted, Reviewing, Approved for catalogue or Rejected.
6. Approval does not publish a listing automatically. Create and review the public catalogue listing separately.

### Customer enquiries

1. Open **WhatsApp order enquiries**.
2. Use the customer name, phone number and email shown on the record to follow up.
3. Reconfirm stock, price, delivery or collection before accepting an order.
4. Mark the enquiry Contacted, Converted or Closed and record an internal note.
5. A WhatsApp message or enquiry record is not a confirmed order or verified payment.

## Payment and fulfilment limitations

The current customer flow is an enquiry handoff to WhatsApp. Do not promise automated checkout, STK Push, escrow, payment verification, inventory reservation or live rider tracking. The legacy escrow and delivery tabs are intentionally hidden from the administrator navigation.

Do not accept a payment screenshot as proof of payment. Confirm payment independently against the relevant till or paybill statement before releasing goods or funds.

## Administrator access

- Admin membership is bound to `public.admins.user_id`, not an email string.
- The Auth account must exist and have a confirmed email.
- Promote or demote an administrator through the application, which calls `public.admin_set_user_role`.
- Never insert a row into `public.admins` by email alone.
- Never run the old standalone SQL scripts under `supabase/`; they are disabled.

## Security and privacy

- Verification documents, supplier-submission photos and dispute evidence are stored in private buckets.
- Do not share signed document or supplier-photo URLs outside the review process.
- Do not ask suppliers to publish personal phone numbers on public listings.
- Record administrative decisions with a reason or internal note.
- Do not export or disclose customer contact information unnecessarily.

## Release and database operations

All database changes belong in timestamped files under `supabase/migrations/`. Do not edit applied migrations, reset production, or run legacy SQL scripts. Review `docs/SUPABASE_MIGRATIONS.md` before any schema operation.
