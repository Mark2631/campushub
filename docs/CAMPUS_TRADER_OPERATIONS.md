# CampusTrader operations handover

## Customer WhatsApp enquiries

The cart creates a persistent `whatsapp_order_enquiries` record before opening WhatsApp. Each enquiry has a CT reference, a database-generated snapshot of active listing titles and prices, quantities, subtotal and an operational status.

1. Open **Admin → WhatsApp order enquiries**.
2. Use the customer name, phone number and email shown in the queue to follow up.
3. Confirm that each item is still available with the supplier. The cart snapshot is not proof of stock.
4. Confirm the current customer price, delivery or collection arrangement, and complete payable amount.
5. Only ask the customer to pay after stock and final terms have been agreed. An enquiry is not a confirmed order, payment request, proof of payment or reservation.
6. Mark the enquiry **Contacted** after reaching the customer. Mark it **Closed** when no longer active. Do not mark it converted; automated order creation is not active in this release.
7. Add an internal note with the stock confirmation and agreed next step.

The enquiry queue is restricted to authenticated administrators. Customers can read only their own enquiry records. Database triggers rebuild item snapshots and totals from current active listings; customer-supplied prices and admin-only fields are not trusted.

## Supplier submissions

Supplier submissions now persist in `public.supplier_submissions`; product photos are stored in the private `supplier-submissions` bucket.

1. Open **Admin → Supplier submissions**.
2. Review the supplier's name, phone number, item description, photos, condition and asking price.
3. Contact the supplier to verify ownership, condition and current availability.
4. Set the CampusTrader customer price separately from the supplier asking price.
5. Record an internal note and set the status to Submitted, Reviewing, Approved for catalogue or Rejected.
6. Approval does not publish a listing automatically. Create the public catalogue listing manually after review.
7. Keep supplier contact details, asking price and unpublished photos private.

Suppliers must sign in before submitting. They can read and delete their own pending submissions; only administrators can review or update review decisions.

## Buyer item requests

Buyer requests remain separate from cart enquiries and supplier submissions. Review requests in the existing moderation workflow, check institution/campus scope, match suppliers through CampusTrader and close requests only after follow-up. Direct buyer-seller conversations are retired.

## Payments and fulfilment limitations

- The current supported customer flow is a saved enquiry followed by manual WhatsApp confirmation.
- Protected checkout, STK Push, escrow, automated payment verification, inventory reservation, customer order tracking and live rider tracking are not active.
- If payment is arranged outside the application, reconcile it independently against the relevant till or paybill statement before releasing goods. A screenshot or customer-provided reference is not proof of payment.
- Agree pickup or delivery terms and fees with the customer before payment. Record the agreement in the enquiry's internal note.
- Do not claim that an enquiry has been converted into an order unless a real order workflow is implemented and tested.

## Security and access

- Administrator membership is bound to `public.admins.user_id`, referencing `auth.users.id`. `public.is_admin()` requires the current user ID and a confirmed Auth email.
- Add or remove administrators through the application and `public.admin_set_user_role`; do not insert an email directly into `public.admins`.
- Keep Supabase service-role and secret keys out of the browser.
- `verification-media`, `supplier-submissions` and `order-dispute-evidence` are private buckets. Use authorized signed URLs for review; do not share them publicly.
- `listing-media`, `profile-media` and `community-media` are intentionally public.
- Public marketplace profile projections return a null phone number. Do not reintroduce public seller contact details.
- Legacy `conversations` and `messages` tables remain for historical records but client-role access and messaging RPC execution have been revoked.
- Review remaining SECURITY DEFINER functions individually. Do not bulk-revoke functions that support active admin and enquiry workflows.

## Release and migration discipline

The repository now contains the 44 migrations recorded in the connected production project's migration ledger, including the SQL statements recovered from that ledger. All standalone SQL scripts under `supabase/` are disabled; do not execute them.

The migration ledger and repository filenames match. A clean-room rebuild still needs validation in a separate staging project because some base objects may predate the tracked migration chain. Never reset production or mark old migrations as applied merely to silence drift. After a migration, verify the affected grants, RLS policies, storage permissions and application flow, then run repository CI.
