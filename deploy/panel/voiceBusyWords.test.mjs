// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). R-1249: what a member reads when too many people speak at once.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sqliteD1 } from './sqliteD1.mjs';
import { handleVoice } from './voice.js';

/** One spoken message; the speech service answers with `status`. */
async function speak(status) {
  const form = new FormData();
  form.append('audio', new File([new Uint8Array(4000)], 'feedback.m4a', { type: 'audio/mp4' }));
  form.append('sender', 'install-1234');
  const request = new Request('https://x/api/feedback/voice', { method: 'POST', body: form, headers: { 'CF-Connecting-IP': '1.2.3.4' } });
  const res = await handleVoice(request, { WEB: sqliteD1(), FEEDBACK_SALT: 'salt', GROQ_API_KEY: 'gsk_test' }, {
    fetchImpl: async () => new Response(JSON.stringify({ error: 'x' }), { status }),
  });
  return [res.status, await res.json()];
}

test('R-1249: the speech service is busy: the member reads to wait a minute; a broken one has other words', async () => {
  assert.deepEqual(await speak(429), [429, { reason: 'busy', error: 'Too many people are speaking right now. Wait a minute and try again.' }]);
  assert.deepEqual(await speak(500), [502, { reason: 'failed', error: 'Could not turn your voice into text. Try again, or type.' }]);
});
