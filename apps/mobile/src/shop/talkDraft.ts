/**
 * R-1206 (F401; Aakash, 28 Dec 2026: "pause my plan button goes away and something else comes in this place"): the ready
 * text for "Message your gym", put there by the button that a paused plan shows. The page takes it once; the member can
 * change it, and nothing is sent before "Send". A text older than TALK_DRAFT_MS is dropped, so a later visit starts empty.
 */
export const TALK_DRAFT_MS = 15_000;

let draft: { text: string; at: number } | null = null;

export function setTalkDraft(text: string, now: number = Date.now()): void {
  draft = { text, at: now };
}

/** The waiting text, one time; '' when there is none or it is too old. */
export function takeTalkDraft(now: number = Date.now()): string {
  const d = draft;
  draft = null;
  return d && now - d.at >= 0 && now - d.at <= TALK_DRAFT_MS ? d.text : '';
}
