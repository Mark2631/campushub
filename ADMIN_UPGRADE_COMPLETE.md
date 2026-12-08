# Administrator system — current implementation notes

This document replaces the historical email-based administrator upgrade notes. The old instructions to add administrators by inserting an email into `public.admins` are obsolete and unsafe.

Administrator membership is now bound to `public.admins.user_id`, referencing `auth.users.id`. `public.is_admin()` verifies the current Auth user ID and requires a confirmed email. Administrator promotion and removal must use `public.admin_set_user_role` through the application; the target account must already exist and have a confirmed email.

The current administrator interfaces are `/admin`, `/admin/enquiries` and `/admin/suppliers`. Do not execute the historical SQL script referenced in earlier versions of this document.
