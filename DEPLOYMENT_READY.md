# Historical deployment checklist — not a readiness certificate

This file previously described the application as production-ready and documented email-based administrator authorization. Those statements are obsolete and must not be used as evidence of security or release readiness.

The current product is a managed marketplace with manually confirmed WhatsApp enquiries. It does not provide automated checkout, payment verification, escrow or order fulfilment tracking. Review the latest independent audit and `README.md` before release.

Administrator access is now based on `admins.user_id` and confirmed Supabase Auth identities. Never restore email-claim authorization or execute old standalone SQL scripts.
