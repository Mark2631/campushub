# CampusTrader operations handover

## Customer WhatsApp order enquiries

The cart now creates a persistent `whatsapp_order_enquiries` record before opening WhatsApp. Each enquiry has a reference beginning with `CT-`, a snapshot of the requested listing titles, quantities and displayed prices, a subtotal, and an operational status.

1. Open **Admin → WhatsApp order enquiries** and review new records.
2. Open the matching WhatsApp conversation using the CT reference supplied by the customer.
3. Confirm that each item is still available with the supplier. Do not rely on the cart snapshot as proof of stock.
4. Confirm the approved customer price, any delivery or collection arrangement, and the complete amount with the customer.
5. Only create or progress a real order through the approved order workflow. A WhatsApp enquiry is not an order, a payment request, proof of payment, or a reservation.
6. Mark the enquiry **Contacted** after the customer has been reached. Mark it **Closed** when it is no longer active. Do not mark it converted unless a real order record has been created and linked operationally.

The admin queue is limited by RLS to authenticated CampusTrader administrators. Customers can read only their own enquiry records and cannot update their status.

## Buyer item requests

Buyer requests are stored in the existing `item_requests` table. They are separate from cart enquiries and from supplier submissions. Review open requests in the existing admin moderation workflow, check institution/campus scope, contact or match suppliers, and close requests only after follow-up. Do not create a second request table.

## Supplier submissions

Supplier submissions currently arrive through the WhatsApp handoff from the supplier form. The form does not publish a listing. An administrator should:
- Check the supplier's contact details and ownership/availability of the item.
- Review the photographs, condition, description and supplier asking price.
- Agree the supplier price and set the CampusTrader customer price separately.
- Create or activate the catalogue listing only after review.
- Keep the supplier's asking price private; publish only the approved customer price.

## Payments, fulfilment and disputes

- Do not describe a WhatsApp enquiry as a confirmed order.
- Do not treat an M-Pesa message, screenshot, or reference submitted by a customer as verified payment. Use the admin payment-verification workflow and reconcile against the actual till/paybill statement.
- Do not release seller funds or mark a refund complete until the external transfer/refund has actually been completed and independently reconciled.
- Assign delivery only after the relevant order and payment states satisfy the backend workflow. Record the rider, contact, handover and operator note in the admin delivery tools.
- Keep disputes open until evidence has been reviewed and an administrator records the decision. The database's dispute decision does not itself move money.
- For pickup, confirm the item and buyer handover. For delivery, use the supported handoff-code process; do not share internal codes in public messages.

## Security and access

- Keep admin access restricted to named administrator accounts. Never expose Supabase service-role or secret keys in the browser.
- The `whatsapp_order_enquiries` table has RLS: authenticated users can insert and read their own records; only administrators can read across users or update statuses.
- Public listing sponsorship execution has been revoked for the anonymous role. The authenticated RPC still requires the database's administrator check.
- Treat security advisor warnings for intentional authenticated `SECURITY DEFINER` RPCs individually. Do not bulk-revoke these functions: order, payment, inventory and delivery workflows rely on their authenticated server-side authorization checks.
- The public marketplace profile/business views are intentionally curated projections. Do not switch them to invoker security without validating the underlying RLS and anonymous listing/profile behavior.

## Release and migration discipline

The production database's migration history differs from the checked-in migration set. Reconcile missing migrations against the live schema before replaying or backfilling anything. Never mark old migrations as applied just to silence drift. Take and verify a database backup before broad schema, policy, or data changes. After every migration, verify the target table, grants, RLS policies, and the affected application flow, then run Supabase security/performance/health advisors and the repository CI suite.
