BEGIN;
-- Direct buyer/seller messaging is retired for the managed marketplace model.
-- Keep historical records, but remove all client-role access to the tables.
REVOKE ALL ON TABLE public.conversations, public.messages FROM PUBLIC, anon, authenticated;

-- These RPCs are no longer part of the supported client workflow.
REVOKE ALL ON FUNCTION public.hide_conversation_for_user(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_conversation_message(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_conversation_participant_state() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_message_content_fields() FROM PUBLIC, anon, authenticated;
COMMIT;
