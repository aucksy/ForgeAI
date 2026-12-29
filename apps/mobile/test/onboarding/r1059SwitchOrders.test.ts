/**
 * R-1059 review fix (15 Dec 2026, money): a gym SWITCH never cancels her open orders at the old gym before a join that
 * can still fail. Before the fix, after the WhatsApp proof the held switch cancelled the old gym's orders and only then
 * tried the join: an empty name, a withdrawn code or a new gym that did not answer left her orders cancelled while she
 * stayed at the old gym. And InviteScreen's Switch held a switch with an empty name.
 *
 * Runs the real switch order (onboarding/switchJoin) with the real cancel (leaveFlow.settleSwitchOrders), the real join
 * (gymActions.joinFromInvite) and the real gym ask (gymApi.apiPreview), against a fake gym server, as
 * test/shop/ug1LeaveWithOrders does. Plus source checks that the app's code uses this order on both phones.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));
vi.mock('@/theme/logoPrefetch', () => ({ prefetchGymLogo: () => undefined }));
vi.mock('@/components/ui', () => ({ askConfirm: async () => false }));

const KEY = 'k'.repeat(48);
const server = {
  status: 'ordered',
  calls: [] as string[],
  /** gym_preview: 'ok', 'gone' (the code is not in use any more) or 'offline' (the new gym does not answer). */
  preview: 'ok' as 'ok' | 'gone' | 'offline',
};
type Res = { data: unknown; error: unknown; status: number };
const offline: Res = { data: null, error: { message: 'TypeError: Network request failed' }, status: 0 };
const ORDER_ROW = () => ({
  order_id: 'o1',
  order_no: 1,
  created_at: '2026-12-15T10:00:00Z',
  updated_at: '2026-12-15T10:00:00Z',
  lines: [{ productId: 'shaker', optionId: null, name: 'Shaker bottle 700 ml', qty: 1, unitPriceP: 45000 }],
  total_p: 45000,
  status: server.status,
  cancelled_by: null,
  member_key: KEY,
});
function handle(fn: string, args: Record<string, unknown>): Res {
  server.calls.push(fn);
  switch (fn) {
    case 'member_orders':
      return { data: [ORDER_ROW()], error: null, status: 200 };
    case 'member_cancel_order':
      server.status = 'cancelled';
      return { data: { ...ORDER_ROW(), cancelled_by: 'member' }, error: null, status: 200 };
    case 'gym_preview':
      if (server.preview === 'offline') return offline;
      if (server.preview === 'gone') return { data: null, error: null, status: 200 };
      return { data: { gymName: 'Iron Den Gym', joinCode: 'IRON01', brand: null }, error: null, status: 200 };
    case 'member_join':
      return { data: { memberKey: 'new-key', memberId: 'm2', gymId: 'g2', gymName: 'Iron Den Gym', joinCode: 'IRON01', name: args.p_name }, error: null, status: 200 };
    case 'member_leave':
    case 'member_products':
      return { data: [], error: null, status: 200 };
    default:
      return { data: null, error: { message: 'other' }, status: 400 };
  }
}
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: { getSession: async () => ({ data: { session: null }, error: null }) },
    rpc: (fn: string, args: Record<string, unknown>) => ({ abortSignal: async () => handle(fn, args) }),
  }),
}));

import { switchJoin, switchNameWords } from '@/onboarding/switchJoin';
import { joinErrorText } from '@/shop/gym';
import { joinFromInvite } from '@/shop/gymActions';
import { apiPreview } from '@/shop/gymApi';
import { useGymShop } from '@/shop/gymStore';
import { settleSwitchOrders } from '@/shop/leaveFlow';

const OLD = { memberKey: KEY, memberId: 'm1', gymId: 'g1', gymName: 'Crispy Curves', joinCode: 'CRISP1', name: 'Priya S' };

/** The switch after her proof, exactly as gymFirstApi.joinHeldNow hands it in. */
const runSwitch = (name: string) =>
  switchJoin({
    name,
    fromGym: OLD.gymName,
    toGym: 'Iron Den Gym',
    preview: () => apiPreview('IRON01'),
    settle: settleSwitchOrders,
    join: () => joinFromInvite('IRON01', name),
  });

beforeEach(() => {
  mem.clear();
  useGymShop.getState().unlink(null);
  useGymShop.getState().setLink(OLD);
  useGymShop.getState().setOrders([
    { id: 'o1', orderNo: 1, createdAt: '2026-12-15T10:00:00Z', updatedAt: '2026-12-15T10:00:00Z', lines: [], totalP: 45000, status: 'ordered', cancelledBy: null },
  ]);
  server.status = 'ordered';
  server.calls = [];
  server.preview = 'ok';
});

describe('a switch that cannot join never cancels her orders (after the proof)', () => {
  it('the new gym does not answer: no order cancelled, nothing joined, still in the old gym', async () => {
    server.preview = 'offline';
    const r = await runSwitch('Priya S');
    expect(r.kind).toBe('words');
    expect(r.kind === 'words' && r.words).toMatch(/Nothing was cancelled: you are still in Crispy Curves\.$/);
    expect(server.calls).not.toContain('member_cancel_order');
    expect(server.calls).not.toContain('member_join');
    expect(server.status).toBe('ordered');
    expect(useGymShop.getState().link?.gymName).toBe('Crispy Curves');
  });
  it('the new gym withdrew its code: no order cancelled, nothing joined', async () => {
    server.preview = 'gone';
    const r = await runSwitch('Priya S');
    expect(r.kind === 'words' && r.words).toMatch(/That gym code is not in use any more/);
    expect(server.calls).not.toContain('member_cancel_order');
    expect(server.calls).not.toContain('member_join');
    expect(server.status).toBe('ordered');
  });
  it('an empty name: the normal join words, nothing asked, nothing cancelled', async () => {
    const r = await runSwitch('   ');
    expect(r).toEqual({ kind: 'words', words: joinErrorText({ kind: 'EMPTY' }) });
    expect(server.calls).toEqual([]);
    expect(server.status).toBe('ordered');
  });
});

describe('negative: a switch that works still cancels, then joins', () => {
  it('the new gym answers: the order is cancelled BEFORE the join, and she is in the new gym', async () => {
    const r = await runSwitch('Priya S');
    expect(r).toEqual({ kind: 'joined' });
    expect(server.status).toBe('cancelled');
    expect(server.calls.indexOf('gym_preview')).toBeLessThan(server.calls.indexOf('member_cancel_order'));
    expect(server.calls.indexOf('member_cancel_order')).toBeLessThan(server.calls.indexOf('member_join'));
    expect(useGymShop.getState().link?.gymName).toBe('Iron Den Gym');
  });
  it('the cancel does not go through: on hold, never joined', async () => {
    const r = await switchJoin({
      name: 'Priya S',
      fromGym: OLD.gymName,
      toGym: 'Iron Den Gym',
      preview: () => apiPreview('IRON01'),
      settle: async () => false,
      join: () => joinFromInvite('IRON01', 'Priya S'),
    });
    expect(r).toEqual({ kind: 'on-hold' });
    expect(server.calls).not.toContain('member_join');
  });
});

describe('the app uses this order (source checks; both phones share this code)', () => {
  const src = (rel: string): string => readFileSync(resolve(__dirname, '../../src', rel), 'utf8');
  it('joinHeldNow: the switch goes through switchJoin, never a bare cancel before the join', () => {
    const g = src('onboarding/gymFirstApi.ts');
    const fn = g.slice(g.indexOf('async function joinHeldNow'), g.indexOf('export async function startJoinVerify'));
    expect(fn).toContain('await switchJoin({');
    expect(fn).toContain('preview: () => apiPreview(h.code)');
    expect(fn).toContain('settle: settleSwitchOrders');
    expect(fn).not.toContain('settleSwitchOrders()');
  });
  it('InviteScreen: an empty name never holds a switch (the name check comes before the orders question)', () => {
    expect(switchNameWords('  ')).toBe(joinErrorText({ kind: 'EMPTY' }));
    expect(switchNameWords('Priya')).toBeNull();
    const i = src('shop/InviteScreen.tsx');
    const at = i.indexOf("if (standing === 'other') {");
    const sw = i.slice(at, i.indexOf('\n    }\n', at));
    expect(sw.indexOf('switchNameWords(name)')).toBeGreaterThan(-1);
    expect(sw.indexOf('switchNameWords(name)')).toBeLessThan(sw.indexOf('askSwitchFirst('));
  });
  it('B1: InviteScreen holds Back and iPhone swipe-back while the number is checked, as Find my gym does', () => {
    const i = src('shop/InviteScreen.tsx');
    expect(i).toContain("const backWaits = progress && (step === 'saving' || step === 'checking' || step === 'found' || joiningAgain);");
    expect(i).toContain('navigation.setOptions({ gestureEnabled: !backWaits });');
    expect(i).toContain("BackHandler.addEventListener('hardwareBackPress', () => true)");
  });
});
