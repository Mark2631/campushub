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

## Supplier submissions and catalogue publication

Supplier submissions are stored in `public.supplier_submissions`; original photos stay in the private `supplier-submissions` bucket until an administrator publishes the item.

1. A supplier signs in, adds at least one clear photo, enters the item title, category, supplier asking price and contact number. Description and location are optional. The supplier may separately opt in to WhatsApp updates for this submission.
2. The submission is first saved as incomplete while photos upload privately. Only after every expected photo is confirmed in storage does the supplier finalize the submission. Incomplete uploads do not enter the admin queue or generate admin intake notifications.
3. A completed submission creates an unread notification for the CT administrator. Open **Admin → Supplier submissions** or use the notification bell's review link.
4. Review the supplier's contact details, asking price, condition and private photos. Contact the supplier if ownership, condition or availability needs confirmation.
5. Edit the public title, category, description, condition and location. Set the CampusTrader customer price separately; it cannot be lower than the supplier asking price.
6. Select **Publish product** only after the details and price are correct. The admin action copies the selected private photos into the public `listing-media` bucket, creates the active catalogue listing under CampusTrader's admin ownership while retaining the supplier as the public seller identity, and marks the submission approved. It is one operation; no separate manual listing creation is required.
7. The supplier receives an in-app notification when the submission enters review and when it is published or rejected. If the supplier opted in to WhatsApp updates, the admin can open a status-specific prefilled WhatsApp message and press Send. WhatsApp messages are not automatically sent in this deployment; automatic sending requires a configured WhatsApp Business Platform account, approved templates for business-initiated messages, and the supplier's explicit opt-in.
8. To reject, choose **Reject**, enter a clear supplier-facing reason and save the review. The supplier receives an in-app notification; use the WhatsApp update link, if opted in, to send the reason as well.
9. Keep internal CT notes in `supplier_submission_admin_notes`, which is administrator-only. Supplier-visible submission rows do not contain internal notes. Do not put internal notes in the rejection reason or WhatsApp message.

Supplier submissions are not public listings until an administrator publishes them. Original supplier photos remain private; only copied public listing media is visible on the marketplace.

## Customer concierge requests

The concierge request form saves a request before opening WhatsApp. The request itself is stored in `public.item_requests`; the customer's name, phone number, request type and needed-by date are stored separately in `public.item_request_contacts`, which is restricted to the request owner and administrators.

1. The customer completes the three-step concierge form and chooses **Save request & continue in WhatsApp**.
2. CampusTrader saves the request, generates a CT-REQ reference and then opens WhatsApp with the same details and reference.
3. A new request creates an unread notification for the CT administrator. Open **Admin → Customer requests** or use the notification bell's review link.
4. Review the request, contact the customer through the prefilled WhatsApp action, confirm availability and full cost, and record the next step in the internal note.
5. Track the request as **Open**, **Contacted**, **Fulfilled** or **Closed**. Reopen a closed request if the customer resumes the enquiry.

The customer-facing request details remain separate from private contact data. Guest requests are supported, and repeated submissions from the same phone number are rate-limited. WhatsApp remains the customer handoff; the admin queue is the persistent operational record.

## Payments and fulfilment limitations

- The current supported customer flow is a saved enquiry followed by manual WhatsApp confirmation.
- Protected checkout, STK Push, escrow, automated payment verification, inventory reservation, customer order tracking and live rider tracking are not active.
- If payment is arranged outside the application, reconcile it independently against the relevant till or paybill statement before releasing goods. A screenshot or customer-provided reference is not proof of payment.
- Agree pickup or delivery terms and fees with the customer before payment. Record the agreement in the enquiry's internal note.
- Do not claim that an enquiry has been converted into an order unless a real order workflow is implemented and tested.

## Security and access

- Administrator membership is bound to `public.admins.user_id`, referencing `auth.users.id`. `public.is_admin()` requires the current user ID and a confirmed Auth email.
- Every `/admin` route is checked server-side by `proxy.ts`: it validates the Supabase JWT claims and then calls `public.is_admin()`. Client-side checks remain as a second layer.
- The proxy applies an enforced nonce-based Content Security Policy. Do not reintroduce a static report-only policy or inline scripts without a nonce.
- The notification bell receives new database notifications through Supabase Realtime. RLS limits notification reads to the owning account. Supplier intake notifications are created only after the private photo-upload completion RPC confirms every expected storage object exists.
- Add or remove administrators through the application and `public.admin_set_user_role`; do not insert an email directly into `public.admins`.
- Keep Supabase service-role and secret keys out of the browser.
- `verification-media`, `supplier-submissions` and `order-dispute-evidence` are private buckets. Use authorized signed URLs for review; do not share them publicly.
- `listing-media`, `profile-media` and `community-media` are intentionally public. Admin publication copies selected supplier photos into the `campustrader/` prefix; ordinary supplier uploads remain private.
- Public marketplace profile projections return a null phone number. Do not reintroduce public seller contact details.
- Customer contact details are stored in `item_request_contacts`, and internal request notes/timestamps are stored in `item_request_admin_notes`, not the publicly readable `item_requests` table. Only the request owner and administrators can read the contact record; only administrators can read internal notes.
- Owner/admin RLS policies have been consolidated to avoid overlapping permissive policies. The request and listing tenant restrictions remain restrictive; do not replace them with permissive policies.
- The public concierge RPC is SECURITY INVOKER. Guest inserts are constrained to the public MUST institution and phone-number rate limits are enforced by a private trigger.
- The supplier publication RPC is SECURITY INVOKER and relies on the administrator-only RLS policies plus an explicit `public.is_admin()` check. Private trigger functions have no direct client execute grants.
- The public `resolve_institution_code` and CampusTrader support-number resolver remain intentionally callable by anonymous users; they return only institution resolution and the published CT contact number.
- Leaked-password protection is still a Supabase Auth dashboard setting and must be enabled manually under Authentication security settings. It cannot be changed through the connected database tools.
- Do not bulk-revoke SECURITY DEFINER functions. Review their caller grants and internal authorization checks individually.

## Release and migration discipline

The repository now contains the 48 migrations recorded in the connected production project's migration ledger, including the SQL statements recovered from that ledger. All standalone SQL scripts under `supabase/` are disabled; do not execute them.

The migration ledger and repository filenames match. A clean-room rebuild still needs validation in a separate staging project because some base objects may predate the tracked migration chain. Never reset production or mark old migrations as applied merely to silence drift. After a migration, verify the affected grants, RLS policies, storage permissions and application flow, then run repository CI.


## Routine operations without code changes

Use the admin queues for normal catalogue work; do not edit database rows manually for routine actions.

- **Supplier intake:** Review completed submissions in **Admin → Supplier submissions**. Move a submission to reviewing, edit the public details and customer price, then publish or reject with a supplier-facing reason. The supplier's private photos remain private until the admin selects the photos to publish.
- **Supplier communication:** In-app status notifications are automatic. WhatsApp drafts are available only when the supplier opted in; an administrator must review the draft and press Send. Automatic WhatsApp delivery is not configured.
- **Customer requests:** Work from **Admin → Customer requests**. Record contact/follow-up notes and move the request through its operational status rather than asking the customer to submit again.
- **Catalogue visibility:** **Admin → Listings** includes active, reported, hidden and sold listings. Restore a hidden listing only after checking the moderation reason and current availability. Sold listings remain sold unless the supplier confirms new stock and the item is deliberately relisted.
- **Sponsored placements:** The homepage has one Sponsored shelf. A placement stops appearing there at its expiry time, even if the listing remains active. The admin listing queue shows the expiry state and lets an administrator extend or remove the placement after confirming payment. The current sponsorship control records the display period; it does not collect or reconcile payments.
- **Monthly review:** Check unresolved supplier submissions, customer requests, reported/hidden listings, stale stock confirmations and expired sponsored placements. These are operational tasks in the admin panel, not reasons to edit application code.

