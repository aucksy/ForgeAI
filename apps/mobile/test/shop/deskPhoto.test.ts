// R-1135 (F584, desk-ask-photo, task C1): the rules and the words of "Add your photo", the page after "Ask the desk to
// add me": when it opens by itself (design D3, D4, D15), what each server answer shows (S5, S6, S12, S13, S15), the
// line on the Gym tab's waiting card, and the final words.
import { describe, expect, it } from 'vitest';

import {
  DESK_PHOTO_WORDS as W,
  deskPhotoAnswerFrom,
  deskPhotoDue,
  deskPhotoFirst,
  deskPhotoFrom,
  deskPhotoKey,
  deskPhotoLine,
  deskPhotoPage,
  deskPhotoRemoveState,
  deskPhotoState,
} from '@/shop/deskPhoto';
import type { AskDeskAnswer } from '@/shop/frontDesk';
import type { MembershipAnswer } from '@/shop/membership';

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
    expect(W.body(GYM)).toBe('You can add a clear, recent photo of your face. If Crispy Curves adds you, they keep it in your member record, so the front desk can recognise you.');
    expect(W.hints).toEqual(['Make sure that only you are in the photo.', 'Make sure that the light on your face is good.', 'Show your whole face.']);
    expect(W.whoSees(GYM)).toBe('Only the staff at Crispy Curves can see this photo. Other members never see it. If Crispy Curves does not add you, we delete it.');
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

  it('S7 to S15: what went wrong, and the way on', () => {
    expect(W.cannotUse).toBe('We could not use this photo. Please take or choose another one.');
    expect(W.cameraRefused).toBe("MettleUp cannot use your camera. Allow the camera in your phone's settings, or choose a photo from your gallery.");
    expect(W.openSettings).toBe('Open settings');
    expect(W.noCamera).toBe('This phone has no camera. Choose a photo from your gallery.');
    expect(W.galleryFailed).toBe('We could not open your gallery. Please try again, or take a photo.');
    expect(W.joined(GYM)).toBe('Crispy Curves added you to their member list. To add or change your photo, please ask the front desk.');
    expect(W.cannotAdd).toBe('We cannot add a photo to your request now. Please ask the front desk.');
  });

  it('S16, S17: change and remove', () => {
    expect([W.withRequest, W.remove]).toEqual(['Your photo is with your request.', 'Remove my photo']);
    expect(`${W.removeTitle} ${W.removeBody}`).toBe('Remove your photo? The front desk will not see it any more. Your request stays with them.');
    expect([W.removeYes, W.removeNo]).toEqual(['Remove photo', 'Keep photo']);
    expect(W.removed).toBe('Your photo is removed. Your request is still with the desk.');
    expect(W.removeFailed).toBe('We could not remove your photo. Please try again.');
  });
});
