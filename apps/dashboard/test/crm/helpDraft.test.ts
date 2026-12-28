/** R-1392: the question from the AI Assistant starts the message to Help and feedback, once. */
import { describe, expect, it } from 'vitest';

import { startHelpWith, takeHelpDraft } from '../../src/crm/ui/helpDraft';

describe('helpDraft', () => {
  it('is used once, and never longer than the box takes', () => {
    expect(takeHelpDraft(100)).toBe('');
    startHelpWith('  How do I add a branch?  ');
    expect(takeHelpDraft(100)).toBe('How do I add a branch?');
    expect(takeHelpDraft(100)).toBe('');
    startHelpWith('a'.repeat(50));
    expect(takeHelpDraft(20)).toHaveLength(20);
  });
});
