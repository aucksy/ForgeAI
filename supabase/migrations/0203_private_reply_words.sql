-- 0203 R-1258 (25 Dec 2026): the pop-up for a reply to a complaint, or to a message without a name, says "Your gym replied to
-- your message. Tap to read it."
-- Plan: openspec/changes/private-reply-stays-private.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0069 and 0096.
-- Test: supabase/tests/0203_private_reply_words.sql (red before this file, green after it).
--
-- WHAT:
--   1. public.owner_talk_reply(text, uuid, text). The pop-up says
--        "Your gym replied to your message. Tap to read it."  for a complaint, and for feedback sent without a name (the
--        sentence that the member app itself uses, talkReplyAlerts.ts);
--        "Reply to your message: <the first 150 letters>"     for a question and for feedback with a name, as before.
--      A tap opens the same page. The message itself, who may reply and the unread mark do not change.
--   2. ROWS CHANGE TOO: notes of such replies (member_push_notes) get the same
--      sentence.
--
-- HOW: one line is swapped inside the function as it is now (0198's way), so no other line of it can change. The old line must be there exactly once, or the file stops and changes nothing.
--
-- Undo: the same swap the other way round: v_new and v_old change places. The changed notes stay as they are.

set lock_timeout = '3s';

do $$
declare
  v_fn  regprocedure := to_regprocedure('public.owner_talk_reply(text, uuid, text)');
  v_old text := '''Reply to your message: '' || left(regexp_replace(txt, ''\s+'', '' '', ''g''), 150), ''/shop/message'')';
  v_new text := 'case when t.kind = ''complaint'' or t.anonymous then ''Your gym replied to your message. Tap to read it.'' '
             || 'else ''Reply to your message: '' || left(regexp_replace(txt, ''\s+'', '' '', ''g''), 150) end, ''/shop/message'')';
  def text;
begin
  if v_fn is null then raise exception '0203 needs 0069 first. Nothing was changed.'; end if;
  def := pg_get_functiondef(v_fn);
  if position(v_new in def) > 0 then return; end if;  -- run before
  if (length(def) - length(replace(def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0203: owner_talk_reply does not hold the old line exactly once. Nothing was changed.';
  end if;
  execute replace(def, v_old, v_new);
end $$;

update public.member_push_notes n set line = 'Your gym replied to your message. Tap to read it.'
  from public.gym_talk_messages m join public.gym_talk_threads t on t.thread_id = m.thread_id
 where n.kind = 'gym_reply' and m.msg_id = n.ref_id and (t.kind = 'complaint' or t.anonymous)
   and n.line like 'Reply to your message: %';
-- A member who left the gym has no thread any more: the kind is not known then, and the note gets the sentence too.
update public.member_push_notes n set line = 'Your gym replied to your message. Tap to read it.'
 where n.kind = 'gym_reply' and n.done_at is not null and n.line like 'Reply to your message: %'
   and not exists (select 1 from public.gym_talk_messages m where m.msg_id = n.ref_id);
