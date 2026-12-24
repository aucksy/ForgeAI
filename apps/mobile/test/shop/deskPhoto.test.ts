// R-1135 (F584, desk-ask-photo, task C1): the rules and the words of "Add your photo", the page after "Ask the desk to
// add me": when it opens by itself (design D3, D4, D15), what each server answer shows (S5, S6, S12, S13, S15), the
// line on the Gym tab's waiting card, and the final words.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ calls: [] as string[] }));

vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    rpc: (fn: string) => ({
      abortSignal: async () => {
        h.calls.push(fn);
        return { data: { ok: true, photo: true }, error: null, status: 200 };
      },
    }),
  }),
}));

import {
  DESK_PHOTO_WORDS as W,
  deskPhotoAnswerFrom,
  deskPhotoDue,
  deskPhotoFirst,
  deskPhotoFrom,
  deskPhotoKey,
  deskPhotoLine,
  deskPhotoNotSent,
  deskPhotoTitle,
  deskPhotoPage,
  deskPhotoRemoveState,
  deskPhotoState,
} from '@/shop/deskPhoto';
import type { AskDeskAnswer } from '@/shop/frontDesk';
import { apiAskDesk, apiRemoveDeskPhoto, apiSendDeskPhoto } from '@/shop/gymApi';
import type { MembershipAnswer } from '@/shop/membership';
import { QA_PHOTO_SLOW_MS, qaDeskPhotoStep, qaMembershipAnswer, setQaDesk, setQaMembership } from '@/shop/membershipQa';

const GYM = 'Crispy Curves';
const ME = 'member-1';
const AT = 1_766_000_000_000;
const sent: AskDeskAnswer = { ok: true, linked: false, photo: false, askedAt: AT };

describe('the page opens by itself one time for one request (D3, D4, D15)', () => {
  it('an adult, a waiting request with no photo, not shown yet: it opens', () => {
    expect(deskPhotoDue(sent, true, ME, null)).toEqual({ memberId: ME, askedAt: AT });
  });

  it('shown for this request already: not again; a second ask of the same request has the same time', () => {
    const key = deskPhotoKey({ memberId: ME, askedAt: AT });
    expect(key).toBe(`${ME}|${AT}`);
    expect(deskPhotoDue(sent, true, ME, key)).toBeNull();
  });

  it('another request, or another gym (another member id), opens it again', () => {
    const key = deskPhotoKey({ memberId: ME, askedAt: AT });
    expect(deskPhotoDue({ ...sent, askedAt: AT + 1 }, true, ME, key)).toEqual({ memberId: ME, askedAt: AT + 1 });
    expect(deskPhotoDue(sent, true, 'member-2', key)).toEqual({ memberId: 'member-2', askedAt: AT });
  });

  it('NEGATIVE: under 18, no member, on the list, an online request, a photo already, no photo field, no time, a failed ask', () => {
    expect(deskPhotoDue(sent, false, ME, null)).toBeNull();
    expect(deskPhotoDue(sent, true, '', null)).toBeNull();
    expect(deskPhotoDue({ ...sent, linked: true }, true, ME, null)).toBeNull();
    expect(deskPhotoDue({ ...sent, joinWaiting: true }, true, ME, null)).toBeNull();
    expect(deskPhotoDue({ ...sent, photo: true }, true, ME, null)).toBeNull();
    expect(deskPhotoDue({ ok: true, linked: false, askedAt: AT }, true, ME, null)).toBeNull();
    expect(deskPhotoDue({ ok: true, linked: false, photo: false }, true, ME, null)).toBeNull();
    expect(deskPhotoDue({ ...sent, askedAt: Number.NaN }, true, ME, null)).toBeNull();
    expect(deskPhotoDue({ ok: false, problem: 'OFFLINE' }, true, ME, null)).toBeNull();
    expect(deskPhotoDue(null, true, ME, null)).toBeNull();
  });
});

describe('every server answer has its state', () => {
  const state = (raw: unknown) => deskPhotoState(deskPhotoAnswerFrom(raw));

  it('sent -> S5, also as one row in a list', () => {
    expect(state({ ok: true, photo: true })).toBe('sent');
    expect(state([{ ok: true, photo: true }])).toBe('sent');
  });

  it('JOINED -> S12; DECLINED -> S13 (the page closes)', () => {
    expect(state({ error: 'JOINED' })).toBe('joined');
    expect(state({ error: 'DECLINED' })).toBe('closed');
  });

  it('a request that takes no photo now -> S15, also a server without the function', () => {
    for (const error of ['TOO_MANY', 'NO_PHOTO', 'NO_REQUEST', 'GYM_CLOSED', 'NO_GYM', 'BAD_PHOTO']) expect(state({ error })).toBe('cannotAdd');
    expect(deskPhotoState({ ok: false, problem: 'NO_SERVER' })).toBe('cannotAdd');
  });

  it('our copy is gone from the phone -> S7: take or choose another', () => {
    expect(deskPhotoState({ ok: false, problem: 'NO_FILE' })).toBe('cannotUse');
  });

  it('no internet, or an answer that cannot be read -> S6 (her photo stays, she can try again)', () => {
    expect(deskPhotoState({ ok: false, problem: 'OFFLINE' })).toBe('notSent');
    for (const raw of [null, undefined, '', 'ok', 7, {}, [], { ok: true }, { ok: 'yes', photo: true }, { error: 'SOMETHING_NEW' }]) expect(state(raw)).toBe('notSent');
  });

  it('remove: removed or nothing to remove -> removed; JOINED -> S12; anything else -> "could not remove"', () => {
    const remove = (raw: unknown) => deskPhotoRemoveState(deskPhotoAnswerFrom(raw));
    expect(remove({ ok: true, removed: true })).toBe('removed');
    expect(remove({ ok: true, removed: false })).toBe('removed');
    expect(remove({ error: 'JOINED' })).toBe('joined');
    expect(remove({ error: 'NO_GYM' })).toBe('removeFailed');
    expect(remove(null)).toBe('removeFailed');
    expect(remove({ ok: true, photo: true })).toBe('removeFailed');
    expect(deskPhotoRemoveState({ ok: false, problem: 'OFFLINE' })).toBe('removeFailed');
  });
});

describe('where the page was opened from', () => {
  it('ask and welcome start with the question; only the card of a request with a photo starts with "Change photo"', () => {
    expect([deskPhotoFrom('ask'), deskPhotoFrom('welcome'), deskPhotoFrom('card'), deskPhotoFrom(undefined), deskPhotoFrom(['ask'])]).toEqual(['ask', 'welcome', 'card', 'card', 'card']);
    expect(deskPhotoFirst('card', '1')).toBe('change');
    expect(deskPhotoFirst('card', undefined)).toBe('ask');
    expect(deskPhotoFirst('ask', '1')).toBe('ask');
    expect(deskPhotoFirst('welcome', '1')).toBe('ask');
  });

  it('the page is closed at the start', () => {
    expect(deskPhotoPage.open).toBe(false);
  });
});

describe("the line on the Gym tab's waiting card", () => {
  const card = (photo?: boolean): MembershipAnswer => ({ ok: false, problem: 'NOT_ON_ROSTER', gymName: GYM, deskAsk: photo === undefined ? { at: AT } : { at: AT, photo } });

  it('no photo yet: add one; a photo: change it', () => {
    expect(deskPhotoLine(card(false), true)).toEqual({ line: 'Add a photo of your face, so the desk knows it is you.', link: 'Add your photo', has: false });
    expect(deskPhotoLine(card(true), true)).toEqual({ line: 'Your photo is with your request.', link: 'Change photo', has: true });
  });

  it('NEGATIVE: under 18, an older server, no waiting request, a member: nothing', () => {
    expect(deskPhotoLine(card(false), false)).toBeNull();
    expect(deskPhotoLine(card(), true)).toBeNull();
    expect(deskPhotoLine({ ok: false, problem: 'NOT_ON_ROSTER', gymName: GYM }, true)).toBeNull();
    expect(deskPhotoLine({ ok: false, problem: 'NOT_ON_ROSTER', gymName: GYM, deskAskDeclined: true }, true)).toBeNull();
    expect(deskPhotoLine(null, true)).toBeNull();
  });
});

describe('the words are final (design.md "Screen states")', () => {
  it('S1: the question', () => {
    expect(W.title).toBe('Add your photo');
    expect(W.requestWith(GYM)).toBe('Your request is with the Crispy Curves desk.');
    expect(W.heading).toBe('Help the desk know it is you');
    expect(W.body).toBe('Add a clear, recent photo of your face. This is optional. Your request is already sent.');
    expect(W.hints).toEqual(['Be alone in the photo.', 'Stand in good light.', 'Show your whole face.']);
    expect(W.whoSees(GYM)).toBe('Only the staff at Crispy Curves can see this photo. Other members never see it. If Crispy Curves adds you, they keep it in your member record. If not, we delete it.');
    expect([W.take, W.gallery, W.skip]).toEqual(['Take a photo', 'Choose from gallery', 'Skip for now']);
  });

  it('S2 to S6: the photo and the send', () => {
    expect(W.getting).toBe('Getting your photo ready…');
    expect(W.clear).toBe('Is your face clear?');
    expect(W.useWhat(GYM)).toBe('When you tap “Use this photo”, we send it to the Crispy Curves front desk with your request.');
    expect([W.use, W.takeAnother, W.chooseAnother]).toEqual(['Use this photo', 'Take another', 'Choose another']);
    expect([W.sendingLine, W.sending]).toEqual(['Sending your photo…', 'Sending…']);
    expect(W.sent(GYM)).toBe('Your photo is added. The staff at Crispy Curves can see it with your request.');
    expect(W.notSent).toBe('We could not send your photo. Please try again. You can also continue without a photo and add it later on the Gym tab.');
    expect([W.tryAgain, W.without, W.done]).toEqual(['Try again', 'Continue without a photo', 'Done']);
  });

  it('S6 with an earlier photo on the request: it stays, so nothing says "without a photo"', () => {
    expect(deskPhotoNotSent('change')).toEqual({
      line: 'We could not send your new photo. Please try again, or keep the photo that is with your request.',
      leave: 'Keep my old photo',
    });
    expect(deskPhotoNotSent('ask')).toEqual({ line: W.notSent, leave: 'Continue without a photo' });
  });

  it('S7 to S15: what went wrong, and the way on', () => {
    expect(W.cannotUse).toBe('We could not use this photo. Please take or choose another one.');
    expect(W.cameraRefused).toBe("MettleUp cannot use your camera. Allow the camera in your phone's settings, or choose a photo from your gallery.");
    expect(W.openSettings).toBe('Open settings');
    expect(W.noCamera).toBe('This phone has no camera. Choose a photo from your gallery.');
    expect(W.galleryFailed).toBe('We could not open your gallery. Please try again, or take a photo.');
    expect(W.joined(GYM)).toBe('Crispy Curves added you to their member list. To add or change your photo, please ask the front desk.');
    expect(W.cannotAdd).toBe('We cannot add a photo to your request now. Please ask the front desk.');
  });

  it('the title says what the page is for now', () => {
    expect([deskPhotoTitle('ask', 'ask'), deskPhotoTitle('preview', 'ask'), deskPhotoTitle('notSent', 'ask')]).toEqual(['Add your photo', 'Add your photo', 'Add your photo']);
    expect([deskPhotoTitle('change', 'change'), deskPhotoTitle('removeFailed', 'change')]).toEqual(['Change your photo', 'Change your photo']);
    expect([deskPhotoTitle('sent', 'ask'), deskPhotoTitle('sent', 'change'), deskPhotoTitle('removed', 'change')]).toEqual(['Photo added', 'Photo added', 'Photo removed']);
  });

  it('S16, S17: change and remove', () => {
    expect(W.bodyChange).toBe('Your new photo replaces the photo that is with your request.');
    expect([W.withRequest, W.remove]).toEqual(['Your photo is with your request.', 'Remove my photo']);
    expect(`${W.removeTitle} ${W.removeBody}`).toBe('Remove your photo? The front desk will not see it any more. Your request stays with them.');
    expect([W.removeYes, W.removeNo]).toEqual(['Remove photo', 'Keep photo']);
    expect(W.removed).toBe('Your photo is removed. Your request is still with the desk.');
    expect(W.removeFailed).toBe('We could not remove your photo. The desk may still see it. Please try again.');
  });
});

describe('test builds open every state with no server; a store build ignores it (C7)', () => {
  const on = (deskphoto?: string): void => setQaDesk({ desk: 'sent', deskphoto }, true);
  const card = (): MembershipAnswer | null => qaMembershipAnswer(GYM);

  beforeEach(() => {
    h.calls.length = 0;
    setQaDesk({ desk: 'off' }, true);
    setQaMembership({ mship: 'notlisted' }, true);
  });
  afterEach(() => {
    setQaDesk({ desk: 'off' }, true);
    setQaMembership({ mship: 'off' }, true);
  });

  it('on: ask, send, remove: the card follows each answer, and no server is called', async () => {
    on('on');
    expect(card()).toEqual({ ok: false, problem: 'NOT_ON_ROSTER', gymName: GYM });
    const first = await apiAskDesk('key-a');
    // The page would open for this answer: a waiting request, no photo, and the time of the ask.
    const due = deskPhotoDue(first, true, ME, null);
    expect(due?.memberId).toBe(ME);
    expect(first).toEqual({ ok: true, linked: false, photo: false, askedAt: due?.askedAt });
    expect(deskPhotoLine(card(), true)?.link).toBe('Add your photo');
    expect(await apiSendDeskPhoto('key-a', 'AAAA')).toEqual({ ok: true, photo: true });
    expect(deskPhotoLine(card(), true)?.link).toBe('Change photo');
    // The time of the first ask stays with the request.
    expect(await apiAskDesk('key-a')).toEqual({ ...first, photo: true });
    expect(await apiRemoveDeskPhoto('key-a')).toEqual({ ok: true, photo: false });
    expect(deskPhotoLine(card(), true)?.link).toBe('Add your photo');
    expect(h.calls).toEqual([]);
  });

  it('fail: both answer as with no internet, each time, and the photo that was sent stays', async () => {
    on('on');
    await apiAskDesk('key-a');
    await apiSendDeskPhoto('key-a', 'AAAA');
    on('fail');
    for (let i = 0; i < 2; i += 1) {
      expect(deskPhotoState(await apiSendDeskPhoto('key-a', 'AAAA'))).toBe('notSent');
      expect(deskPhotoRemoveState(await apiRemoveDeskPhoto('key-a'))).toBe('removeFailed');
    }
    expect(deskPhotoLine(card(), true)?.link).toBe('Change photo');
    expect(h.calls).toEqual([]);
  });

  it('slow: the answer comes after a while, so "Sending…" can be photographed', async () => {
    const real = globalThis.setTimeout;
    const waits: { ms: number | undefined; run: () => void }[] = [];
    globalThis.setTimeout = ((run: () => void, ms?: number) => {
      waits.push({ run, ms });
      return 0;
    }) as unknown as typeof setTimeout;
    let answer: ReturnType<typeof apiSendDeskPhoto>;
    try {
      on('slow');
      await apiAskDesk('key-a');
      answer = apiSendDeskPhoto('key-a', 'AAAA');
    } finally {
      globalThis.setTimeout = real;
    }
    expect(waits.map((w) => w.ms)).toEqual([QA_PHOTO_SLOW_MS]);
    // Nothing is added until then.
    expect(deskPhotoLine(card(), true)?.link).toBe('Add your photo');
    waits.forEach((w) => w.run());
    expect(await answer).toEqual({ ok: true, photo: true });
    expect(deskPhotoLine(card(), true)?.link).toBe('Change photo');
  });

  it('without deskphoto, or with off, every answer is as before', async () => {
    for (const word of [undefined, 'off', 'other']) {
      on('on');
      await apiAskDesk('key-a');
      on(word);
      expect(await apiAskDesk('key-a')).toEqual({ ok: true, linked: false });
      expect(card()).toEqual({ ok: false, problem: 'NOT_ON_ROSTER', gymName: GYM });
    }
    expect(h.calls).toEqual([]);
    await apiSendDeskPhoto('key-a', 'AAAA');
    expect(h.calls).toEqual(['member_desk_photo']);
  });

  it('deskphoto without desk=sent does nothing', async () => {
    setQaDesk({ deskphoto: 'on' }, true);
    await apiSendDeskPhoto('key-a', 'AAAA');
    await apiRemoveDeskPhoto('key-a');
    expect(h.calls).toEqual(['member_desk_photo', 'member_desk_photo_remove']);
  });

  it('negative: a store build makes the real calls and shows no state from a link', async () => {
    setQaDesk({ desk: 'sent', deskphoto: 'on' }, false);
    await apiSendDeskPhoto('key-a', 'AAAA');
    await apiRemoveDeskPhoto('key-a');
    await apiAskDesk('key-a');
    expect(h.calls).toEqual(['member_desk_photo', 'member_desk_photo_remove', 'member_ask_desk']);
    expect(qaDeskPhotoStep('joined', false)).toBeNull();
  });

  it('a test build opens one state from the link; a state with a photo, or an unknown word, does not', () => {
    for (const s of ['getting', 'cannotUse', 'cameraRefused', 'noCamera', 'galleryFailed', 'joined', 'cannotAdd', 'removing', 'removed', 'removeFailed']) {
      expect(qaDeskPhotoStep(s, true)).toBe(s);
    }
    for (const s of ['preview', 'sent', 'closed', 'other', '', undefined]) expect(qaDeskPhotoStep(s, true)).toBeNull();
  });
});
