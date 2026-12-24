/** R-1188: askNewPin (phoneCode.ts) asks one function of the gym server, and says so plainly when it is not there. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const callMock = vi.fn();
vi.mock('../../src/crm/shop/api', () => ({ call: (...a: unknown[]) => callMock(...a) }));

import { askNewPin } from '../../src/crm/auth/phoneCode';

beforeEach(() => {
  callMock.mockReset(); // in braces: vitest would run a returned mock as a clean-up
});

describe('askNewPin', () => {
  it('works now, on a known device', async () => {
    callMock.mockResolvedValue({ ok: true, now: true, people: 1 });
    await expect(askNewPin('proof', '314159', 'gym-a')).resolves.toEqual({ now: true });
    expect(callMock.mock.calls.map((c) => c[0])).toEqual(['staff_ask_new_pin']);
    expect(callMock.mock.calls[0][1]).toMatchObject({ p_proof: 'proof', p_pin: '314159', p_gym: 'gym-a' });
  });

  it('a gym server without the function: "not available", and no other function is asked', async () => {
    callMock.mockRejectedValue({ code: 'PGRST202', message: 'Could not find the function' });
    await expect(askNewPin('proof', '314159')).rejects.toMatchObject({ name: 'PhoneCodeFailure', code: 'NOT_AVAILABLE' });
    expect(callMock.mock.calls.map((c) => c[0])).toEqual(['staff_ask_new_pin']);
  });

  it('a good answer without its fields is not taken as done', async () => {
    callMock.mockResolvedValue({ ok: true });
    await expect(askNewPin('proof', '314159')).rejects.toMatchObject({ code: 'TRY_AGAIN' });
  });
});
