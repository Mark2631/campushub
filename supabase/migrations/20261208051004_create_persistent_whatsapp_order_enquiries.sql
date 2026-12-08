-- Persist WhatsApp checkout enquiries before handing the user to WhatsApp.
-- These records are enquiries, not orders or proof of payment.
CREATE TABLE IF NOT EXISTS public.whatsapp_order_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL,
  items jsonb NOT NULL,
  item_count integer NOT NULL,
  displayed_subtotal numeric(12,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'KES',
  status text NOT NULL DEFAULT 'new',
  admin_note text,
  contacted_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_order_enquiries_items_array CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) BETWEEN 1 AND 50),
  CONSTRAINT whatsapp_order_enquiries_item_count_positive CHECK (item_count BETWEEN 1 AND 500),
  CONSTRAINT whatsapp_order_enquiries_subtotal_nonnegative CHECK (displayed_subtotal >= 0),
  CONSTRAINT whatsapp_order_enquiries_currency_kes CHECK (currency = 'KES'),
  CONSTRAINT whatsapp_order_enquiries_status_valid CHECK (status IN ('new','contacted','converted','closed')),
  CONSTRAINT whatsapp_order_enquiries_idempotency_unique UNIQUE (user_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS whatsapp_order_enquiries_status_created_idx ON public.whatsapp_order_enquiries(status,created_at DESC);
CREATE INDEX IF NOT EXISTS whatsapp_order_enquiries_user_created_idx ON public.whatsapp_order_enquiries(user_id,created_at DESC);
ALTER TABLE public.whatsapp_order_enquiries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS whatsapp_order_enquiries_owner_select ON public.whatsapp_order_enquiries;
CREATE POLICY whatsapp_order_enquiries_owner_select ON public.whatsapp_order_enquiries FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS whatsapp_order_enquiries_owner_insert ON public.whatsapp_order_enquiries;
CREATE POLICY whatsapp_order_enquiries_owner_insert ON public.whatsapp_order_enquiries FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS whatsapp_order_enquiries_admin_select ON public.whatsapp_order_enquiries;
CREATE POLICY whatsapp_order_enquiries_admin_select ON public.whatsapp_order_enquiries FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
DROP POLICY IF EXISTS whatsapp_order_enquiries_admin_update ON public.whatsapp_order_enquiries;
CREATE POLICY whatsapp_order_enquiries_admin_update ON public.whatsapp_order_enquiries FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
GRANT SELECT, INSERT, UPDATE ON public.whatsapp_order_enquiries TO authenticated;
REVOKE ALL ON public.whatsapp_order_enquiries FROM anon;
