import { describe, expect, it } from 'vitest';

import * as r from '@/shop/recommendGym';
import { RECOMMEND_BUTTON, RECOMMEND_LINK, recommendMessage } from '@/shop/recommendGym';

describe('R-263 recommend MettleUp to my gym', () => {
  it('sends the gym-owner page with the member mark, so the lead shows it came from a member', () => {
    expect(RECOMMEND_LINK).toBe('https://gyms.mettleup.fit/?from=member');
    expect(recommendMessage()).toContain(RECOMMEND_LINK);
  });

  it('R-1060: the short personal message says members get it free; the old title and body are gone', () => {
    expect(recommendMessage()).toMatch(/free for members/);
    expect((r as Record<string, unknown>).RECOMMEND_TITLE).toBeUndefined();
    expect((r as Record<string, unknown>).RECOMMEND_BODY).toBeUndefined();
  });

  it('uses no banned member words', () => {
    const all = [RECOMMEND_BUTTON, recommendMessage()].join(' ');
    expect(all).not.toMatch(/\b(volume|PR|session)\b/i);
  });
});
