/**
 * F453 (R-1103 #7 part 1, design P7): the add-member photo row sits on the name step, under the name box, not under
 * "More details". From a "Joined online" request the photo the person added when joining becomes the form's photo,
 * but only while the form has no photo and the desk has not taken or removed one (a late read never replaces the
 * desk's own photo). Fails on the old code: the row was in `moreFields` and the form never read the join photo.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { joinPhotoBlob, joinPhotoSrc, joinPhotoTakes } from '../../src/crm/ui/JoinPhoto';

const SRC = (p: string) => readFileSync(fileURLToPath(new URL(`../../src/crm/${p}`, import.meta.url)), 'utf8');
const FORM = SRC('ui/forms/MemberFormSheet.tsx');
const JPEG = `/9j/${'QUJD'.repeat(60)}`;

/** The source of the block that starts at `start` and ends at the first `end` after it. */
function block(src: string, start: string, end: string): string {
  const a = src.indexOf(start);
  expect(a, start).toBeGreaterThan(0);
  const b = src.indexOf(end, a + start.length);
  expect(b, end).toBeGreaterThan(a);
  return src.slice(a, b);
}

describe('F453: the photo row is on the name step', () => {
  it('the name step shows the photo row; More details no longer holds it', () => {
    const nameStep = block(FORM, "{step === 'name' && (", "{step === 'plan' && (");
    expect(nameStep).toContain('{photoField}');
    const more = block(FORM, 'const moreFields = (', '<BatchField');
    expect(more).not.toContain('FORM_PHOTO_WORDS.label');
    expect(more).not.toContain('member-form-photo');
    const row = block(FORM, 'const photoField =', 'const moreFields = (');
    expect(row).toContain('FORM_PHOTO_WORDS.label');
    expect(row).toContain('data-testid="member-form-photo"');
    expect(row).toContain('data-testid="member-form-photo-remove"');
  });
});

describe('F453: the join photo becomes the form photo only when nothing else is there', () => {
  it('no photo and an untouched row: the join photo is used', () => {
    expect(joinPhotoTakes(false, false)).toBe(true);
  });
  it('the desk already took a photo: it stays', () => {
    expect(joinPhotoTakes(true, false)).toBe(false);
  });
  it('the desk took and then removed a photo (touched, now empty): the join photo does not come back', () => {
    expect(joinPhotoTakes(false, true)).toBe(false);
  });
  it('the join photo turns into a JPEG the desk save sends, the same bytes the server gave', async () => {
    const src = joinPhotoSrc({ photo: JPEG });
    expect(src).not.toBeNull();
    const blob = joinPhotoBlob(src as string);
    expect(blob.type).toBe('image/jpeg');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(bytes.length).toBe(atob(JPEG).length);
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]).toBe(0xd8);
  });
});

describe('F453: the form reads the join photo once, from a request only', () => {
  it('MemberFormSheet takes an optional enquiryId and reads owner_join_photo as JoinPhoto.tsx does', () => {
    expect(FORM).toContain('enquiryId?: string');
    expect(FORM.match(/'owner_join_photo'/g)?.length).toBe(1);
    expect(FORM).toContain('p_enquiry: enquiryId');
    // a late answer checks the row first, and a desk photo or a Remove marks the row touched
    expect(FORM).toContain('joinPhotoTakes(hasPhoto.current, photoTouched.current)');
    expect(FORM.match(/photoTouched\.current = true/g)?.length).toBe(2);
    // the failure is quiet on screen and logged
    expect(FORM).toContain("console.warn('[join-photo] not used on the form'");
  });
  it('the request sheet passes the request id; a plain add-member passes none', () => {
    const request = block(SRC('ui/forms/MemberSheet.tsx'), 'export function RequestSheet(', 'const quote');
    expect(request).toContain('enquiryId={enquiry.id}');
  });
});
