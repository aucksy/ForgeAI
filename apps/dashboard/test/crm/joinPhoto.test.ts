/** R-950: the join photo beside the name on a "Joined online" request shows only a small JPEG from the server. */
import { describe, expect, it } from 'vitest';

import { joinPhotoSrc } from '../../src/crm/ui/JoinPhoto';

const JPEG = `/9j/${'QUJD'.repeat(60)}`;

describe('joinPhotoSrc', () => {
  it('a small JPEG becomes a picture address in the page, never a web address', () => {
    expect(joinPhotoSrc({ photo: JPEG })).toBe(`data:image/jpeg;base64,${JPEG}`);
  });
  it('nothing, an old answer, or anything that is not a small JPEG shows nothing', () => {
    for (const a of [null, undefined, {}, { photo: null }, { photo: 'https://x.test/a.jpg' }, { photo: `iVBOR${'A'.repeat(200)}` }, { photo: `/9j/${'A'.repeat(80001)}` }, { photo: '/9j/AAAA' }, { photo: `${JPEG}"><script>` }]) {
      expect(joinPhotoSrc(a)).toBeNull();
    }
  });
});
