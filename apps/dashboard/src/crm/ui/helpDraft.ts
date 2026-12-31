/**
 * R-1392: the question that somebody already asked the AI Assistant goes along to Help and feedback, so nobody types it
 * twice. In memory only, used once; nothing is sent by itself.
 */
let draft = '';

export function startHelpWith(text: string): void {
  draft = text.trim();
}

/** The text to start with, once. */
export function takeHelpDraft(max: number): string {
  const text = draft.slice(0, max);
  draft = '';
  return text;
}
