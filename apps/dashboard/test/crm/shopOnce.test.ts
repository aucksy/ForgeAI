/**
 * R-946 slice 1c (supabase 0140): the shop and Messages writes carry the screen's once-only id, so a retry after a lost
 * answer adds a product, adds stock or sends a message once. An old server ("no such function") gets the call again
 * without the id; no id = the call as before.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('../../src/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('../../src/lib/demoLock', () => ({ isDemoLocked: () => false }));
// call() times out with window.setTimeout; this lane runs in Node.
vi.stubGlobal('window', globalThis);

import { addStock, callOnce, saveProduct, sendMessage } from '../../src/crm/shop/api';

const ID = 'act1400002-0a1b2c3d';
const product = { product_id: 'p1', name: 'Shaker', price_p: 50000, stock: 10, options: [], active: true };
const noSuchFn = { error: { code: 'PGRST202', message: 'Could not find the function public.owner_add_stock' }, data: null };

afterEach(() => rpc.mockReset());

describe('R-946: once-only ids on the shop and Messages writes', () => {
  it('callOnce sends p_once; an old server gets one more call without it; no id = plain call', async () => {
    rpc.mockResolvedValueOnce({ data: 1, error: null });
    await callOnce('f', { p_x: 1 }, ID);
    expect(rpc).toHaveBeenLastCalledWith('f', { p_x: 1, p_once: ID });
    rpc.mockResolvedValueOnce(noSuchFn).mockResolvedValueOnce({ data: 1, error: null });
    await callOnce('f', { p_x: 1 }, ID);
    expect(rpc).toHaveBeenLastCalledWith('f', { p_x: 1 });
    rpc.mockResolvedValueOnce({ data: 1, error: null });
    await callOnce('f', { p_x: 1 }, null);
    expect(rpc).toHaveBeenLastCalledWith('f', { p_x: 1 });
    expect(rpc).toHaveBeenCalledTimes(4);
  });
  it('a lost answer is thrown, never retried here: the screen keeps the id for its own retry', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'timed out' } });
    await expect(callOnce('f', {}, ID)).rejects.toMatchObject({ message: 'timed out' });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it('Add 10, a new product and a message send the id', async () => {
    rpc.mockResolvedValue({ data: product, error: null });
    await addStock('k', 'p1', null, 10, ID);
    expect(rpc).toHaveBeenLastCalledWith('owner_add_stock', { p_key: 'k', p_product: 'p1', p_option: null, p_delta: 10, p_once: ID });
    await saveProduct('k', { name: 'Shaker' } as never, ID);
    expect(rpc).toHaveBeenLastCalledWith('owner_save_product', { p_key: 'k', p: { name: 'Shaker' }, p_once: ID });
    rpc.mockResolvedValue({ data: { id: 'm1', kind: 'announcement', title: 'Hi', body: 'B', createdAt: '2026-12-09T10:00:00Z', recipients: 3 }, error: null });
    await sendMessage('k', { kind: 'announcement', title: 'Hi', body: 'B' }, { once: ID });
    // The 0140 twin has no defaults: every argument is sent.
    expect(rpc).toHaveBeenLastCalledWith('owner_send_message', { p_key: 'k', p_kind: 'announcement', p_title: 'Hi', p_body: 'B', p_to: null, p_send_at: null, p_once: ID });
    await sendMessage('k', { kind: 'announcement', title: 'Hi', body: 'B' });
    expect(rpc).toHaveBeenLastCalledWith('owner_send_message', { p_key: 'k', p_kind: 'announcement', p_title: 'Hi', p_body: 'B' });
  });
  it('a server without 0140 gets the message call exactly as before: no p_once and no empty p_to / p_send_at', async () => {
    // e2e assistant-uat (run 48300056080): a server before 0025 refuses any p_to / p_send_at, so the old resend that
    // kept them null failed a second time and the owner saw "Something went wrong".
    const row = { id: 'm1', kind: 'announcement', title: 'Hi', body: 'B', createdAt: '2026-12-09T10:00:00Z', recipients: 1 };
    rpc.mockResolvedValueOnce(noSuchFn).mockResolvedValueOnce({ data: row, error: null });
    const m = await sendMessage('k', { kind: 'announcement', title: 'Hi', body: 'B' }, { once: ID });
    expect(m).toMatchObject({ id: 'm1' });
    expect(rpc).toHaveBeenLastCalledWith('owner_send_message', { p_key: 'k', p_kind: 'announcement', p_title: 'Hi', p_body: 'B' });
    rpc.mockResolvedValueOnce(noSuchFn).mockResolvedValueOnce({ data: row, error: null });
    await sendMessage('k', { kind: 'announcement', title: 'Hi', body: 'B' }, { once: ID, to: ['a1'], sendAt: '2026-12-10T04:30:00Z' });
    expect(rpc).toHaveBeenLastCalledWith('owner_send_message', { p_key: 'k', p_kind: 'announcement', p_title: 'Hi', p_body: 'B', p_to: ['a1'], p_send_at: '2026-12-10T04:30:00Z' });
  });
});
