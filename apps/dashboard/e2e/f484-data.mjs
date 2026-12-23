/**
 * F484 (openspec/changes/receipt-link-on-whatsapp): one made-up gym for two tests: the desk's button
 * (f484-receipt-link.spec.mjs) and the member's page (f484-receipt-page.spec.mjs). `putGym` gives these rows to the
 * pretend server, so the panel draws its paper from them; `linkAnswer` gives the same rows as POST /api/receipt sends
 * them (supabase 0177 receipt_link_open, field by field), so the page's paper can be compared with the panel's.
 */
import { NOW, OWNER, TODAY } from './support.mjs';

export const LOGO = `https://hdxzqbdiokjklnypfisq.supabase.co/storage/v1/object/public/gym-logos/${'a1b2c3d4'.repeat(6)}/shakti.png`;
export const UPI = 'shakti@okhdfc';
export const BRAND = { accent: null, bg: '#FFFFFF', logoUrl: LOGO };
/** The gym's own record, as the panel keeps it. */
export const GYM = { name: OWNER.gym, phone: '98290 99999', address: '12, MI Road, Jaipur 302001', gstin: null, upiId: UPI };
/** 58 letters: the panel keeps at most 60 of a gym's name. */
export const LONG_GYM = {
  ...GYM,
  name: 'Shree Balaji Fitness and Wellness Centre for Men and Women',
  address: 'Second floor, Plot 114-115, Amrapali Circle, opposite the main bus stand, Vaishali Nagar, Jaipur, Rajasthan 302021',
};
/** The last day of a link made on the tests' day, 17 Oct 2026: 90 days, the first one counted. */
export const LINK_ENDS = '2027-01-14';

const at = NOW.getTime();
const GSTIN = '08AABCU9603R1ZN';
const row = (id, d) => ({ id, gymId: 'g-online', createdAt: at, updatedAt: at, ...d });
const member = (id, fullName, phone) => ['member', row(id, { fullName, phone, gender: 'female', email: null, dateOfBirth: null, address: null, batch: null, notes: null, photoUri: null, joinedOn: TODAY, archived: false, emergencyName: null, emergencyPhone: null })];
const term = (id, memberId, d) => ['membership', row(id, { memberId, planId: 'pl1', planName: 'Monthly', priceP: 150000, listPriceP: 150000, joiningFeeP: 0, startsOn: TODAY, endsOn: '2026-11-16', cancelled: false, notes: null, soldBy: null, soldByName: 'Sunita Verma', ...d })];
const pay = (id, memberId, membershipId, no, d) => ['payment', row(id, { memberId, membershipId, receiptNo: `2026-27/${no}`, amountP: 150000, method: 'upi', paidOn: TODAY, reference: null, note: null, voided: false, voidReason: null, collectedBy: null, collectedByName: 'Sunita Verma', gstinAtSale: null, ...d })];

export const ROWS = [
  ['plan', row('pl1', { name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 50000, description: null, active: true, sortOrder: 0, ptSessions: null, trainer: null })],
  // Part paid: 3,000 of 4,500, a discount with a reason only for the desk.
  member('m1', 'Sita Devi', '+919829011111'),
  term('t1', 'm1', { planName: 'Quarterly', priceP: 400000, listPriceP: 450000, joiningFeeP: 50000, endsOn: '2027-01-16', dueOn: '2026-10-31', discountReason: 'Friend or family' }),
  pay('p0', 'm1', 't1', '0041', { amountP: 100000, method: 'cash', paidOn: '2026-10-16' }),
  pay('part', 'm1', 't1', '0042', { amountP: 200000, reference: 'UPI 4411 2093' }),
  member('m2', 'Riya Sharma', '+919829011112'),
  term('t2', 'm2', { planName: 'Yearly', priceP: 1200000, listPriceP: 1200000, endsOn: '2027-10-16' }),
  pay('full', 'm2', 't2', '0043', { amountP: 1200000, method: 'card', reference: '4411' }),
  pay('void', 'm2', 't2', '0045', { amountP: 1200000, voided: true, voidReason: 'Typed twice for Rahul' }),
  // A PT pack with 7 free days.
  member('m3', 'Kabir Rao', '+919829011113'),
  term('t3', 'm3', { planName: 'PT 12 sessions', ptSessions: 12, trainer: 'Rohit Meena', priceP: 600000, listPriceP: 600000, endsOn: '2026-12-23', notes: '+7 days (Freeze - medical): 2026-12-16 -> 2026-12-23' }),
  pay('pt', 'm3', 't3', '0044', { amountP: 600000, method: 'cash' }),
  member('m4', 'Venkata Naga Lakshmi Subramaniam Iyer', '+919829011114'),
  term('t4', 'm4', { planName: 'Half-yearly couple plan with steam and locker', priceP: 1100000, listPriceP: 1300000, joiningFeeP: 100000, endsOn: '2027-04-16', dueOn: '2026-11-01' }),
  pay('long', 'm4', 't4', '0046', { amountP: 700000, reference: 'HDFC0001234567890123' }),
  member('m5', 'Asha Verma', '+919829011115'),
  term('t5', 'm5', { cancelled: true }),
  pay('stopped', 'm5', 't5', '0047', { amountP: 50000 }),
  pay('noplan', 'm5', null, '0048', { amountP: 70000, method: 'other' }),
  // Paid 500 above the plan's total.
  member('m6', 'Om Prakash', '+919829011116'),
  term('t6', 'm6', {}),
  pay('over', 'm6', 't6', '0049', { amountP: 100000 }),
  pay('over2', 'm6', 't6', '0050', { amountP: 100000 }),
  member('m7', 'Pooja Rani', '+919829011117'),
  term('t7', 'm7', { priceP: 400000, listPriceP: 450000, joiningFeeP: 50000, dueOn: '2026-10-31' }),
  pay('gst', 'm7', 't7', '0051', { amountP: 200000, method: 'bank', gstinAtSale: GSTIN, reference: 'UTR 9001' }),
  // An Excel import with no plan name of its own.
  member('m8', 'Lata Devi', '+919829011120'),
  term('t8', 'm8', { planName: 'Imported plan', listPriceP: 1200000, importId: 'imp-1' }),
  pay('imported', 'm8', 't8', '0039', { method: 'other', importId: 'imp-1' }),
];

const byId = (kind, id) => ROWS.find(([k, d]) => k === kind && d.id === id)?.[1] ?? null;
export const paymentRow = (id) => byId('payment', id);
export const paymentIds = ROWS.filter(([k]) => k === 'payment').map(([, d]) => d.id);

/** Saves one record on the pretend server, the way another desk's save arrives. `patch`: only the changed fields. */
export function saveOnServer(server, k, id, patch) {
  server.version += 1;
  const old = server.records.get(`${k}:${id}`)?.d ?? {};
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { ...old, ...patch } });
}

/** The whole made-up gym on the pretend server. The panel shows it at its next load. */
export function putGym(server) {
  saveOnServer(server, 'gym', 'gym', GYM);
  for (const [k, d] of ROWS) saveOnServer(server, k, d.id, d);
  server.brand = BRAND;
}

/** The free days as 0177 sends them: only the first words of the reason, and no other line of the notes. */
function extensionLines(notes) {
  return (notes ?? '').split('\n').flatMap((line) => {
    const m = /^(\+\d+ days) \((.*)\)(: \d{4}-\d{2}-\d{2} -> \d{4}-\d{2}-\d{2})$/.exec(line.trim());
    return m ? [`${m[1]} (${m[2].split(' - ')[0]})${m[3]}`] : [];
  });
}

/** What POST /api/receipt answers for this payment. `paidSince`: money the desk added on the same plan since. */
export function linkAnswer(paymentId, { gym = GYM, brand = BRAND, paidSince = 0 } = {}) {
  const p = paymentRow(paymentId);
  const m = byId('member', p.memberId);
  const t = p.membershipId && byId('membership', p.membershipId);
  const others = t ? ROWS.filter(([k, d]) => k === 'payment' && d.id !== p.id && d.membershipId === t.id && !d.voided).reduce((sum, [, d]) => sum + d.amountP, paidSince) : 0;
  const due = t ? t.priceP + t.joiningFeeP - p.amountP - others : 0;
  return {
    ok: true,
    receipt: {
      today: TODAY,
      endsOn: LINK_ENDS,
      otherPaidP: others,
      gym: {
        name: gym.name, address: gym.address, phone: gym.phone, logoUrl: brand?.logoUrl ?? null, bg: brand?.bg ?? null,
        ...(due > 0 && !t.cancelled && !p.voided && gym.upiId ? { upiId: gym.upiId } : {}),
      },
      member: { fullName: m.fullName, phone: m.phone },
      payment: {
        receiptNo: p.receiptNo, amountP: p.amountP, method: p.method, paidOn: p.paidOn, reference: p.reference, note: p.note,
        voided: p.voided, collectedByName: p.collectedByName, gstinAtSale: p.gstinAtSale,
      },
      plan: t
        ? {
            planName: t.planName, priceP: t.priceP, joiningFeeP: t.joiningFeeP, listPriceP: t.importId ? t.priceP : t.listPriceP,
            startsOn: t.startsOn, endsOn: t.endsOn, cancelled: t.cancelled, ptSessions: t.ptSessions ?? null, trainer: t.trainer ?? null,
            dueOn: t.dueOn ?? null, extensionLines: extensionLines(t.notes),
          }
        : null,
    },
  };
}
