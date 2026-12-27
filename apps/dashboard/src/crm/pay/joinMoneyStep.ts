/**
 * R-1360: before the desk makes a member of a person who joined online, the panel finds out if they paid online: the
 * payments are read now, and a payment that is still open is closed first, so nobody pays online after paying at the desk
 * (R-542). No screen here: pay/useJoinMoneyCheck.tsx.
 */
import { isRealMoney, nextStep, openJoinPays, paidWhileClosing } from '../logic/joinPay';
import type { JoinPay, PayRequest } from './payApi';

/** The desk waits this long at most; then it hears that nobody could check. */
export const WAIT_MS = 6000;

/** `unsure`: nobody knows. `failed`: only while join payments are held, when an old open payment could not be closed. */
export type JoinMoneyAnswer = 'paid' | 'says' | 'test' | 'unsure' | 'failed' | 'go';

type Closed = Pick<PayRequest, 'status' | 'testMode'> & { asked?: boolean };

/** Closes what is open on `list`, and says what is known then. Throws when a payment could not be closed. */
async function closeOpen(enquiryId: string, list: readonly JoinPay[], close: (id: string) => Promise<Closed>): Promise<JoinMoneyAnswer> {
  const closed = await Promise.all(openJoinPays(enquiryId, list).map((p) => close(p.id)));
  if (paidWhileClosing(closed.filter(isRealMoney))) return 'paid';
  if (closed.some((r) => r.asked === false) || list.some((p) => p.kind === 'join' && p.ref === enquiryId && p.status !== 'open' && p.unsure)) return 'unsure';
  return paidWhileClosing(closed) || list.some((p) => p.kind === 'join' && p.ref === enquiryId && p.status === 'paid') ? 'test' : 'go';
}

/** People can pay when they join (or nobody knows if they can): read, close, at most `waitMs`. It never throws. */
export async function joinMoneyStep(o: {
  enquiryId: string;
  /** The payments of the gym, read now. null: they could not be read. */
  load: () => Promise<readonly JoinPay[] | null>;
  close: (id: string) => Promise<Closed>;
  waitMs?: number;
  /** The answer that came after the desk was already told that nobody could check. */
  late?: (answer: JoinMoneyAnswer) => void;
}): Promise<JoinMoneyAnswer> {
  let over = false;
  const ask = async (): Promise<JoinMoneyAnswer> => {
    try {
      const list = await o.load();
      if (!list) return 'unsure';
      const next = nextStep(list, o.enquiryId);
      return next === 'close' ? await closeOpen(o.enquiryId, list, o.close) : next;
    } catch (e) {
      console.warn('[join-pay] could not check if they paid online', e instanceof Error ? e.message : e);
      return 'unsure';
    }
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<JoinMoneyAnswer>((r) => {
    timer = setTimeout(() => {
      over = true;
      r('unsure');
    }, o.waitMs ?? WAIT_MS);
  });
  const answer = ask().then((x) => {
    if (over) o.late?.(x);
    return x;
  });
  try {
    return await Promise.race([answer, tooLong]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * After the desk went on without an answer: a payment that is still open is closed now, so nobody pays online after paying at
 * the desk. Money that came in meanwhile stands on Today as "Paid online, receipt not made". It never throws.
 */
export async function closeAfterAll(enquiryId: string, load: () => Promise<readonly JoinPay[] | null>, close: (id: string) => Promise<Closed>): Promise<void> {
  try {
    const list = await load();
    if (list) await Promise.all(openJoinPays(enquiryId, list).map((p) => close(p.id)));
  } catch (e) {
    console.warn('[join-pay] an open online payment is not closed yet', e instanceof Error ? e.message : e);
  }
}

/**
 * Join payments are held (nobody can pay on the join page now): as before R-1360. The list that the screen has gives the
 * step, without a new question; only a payment that is still open from earlier is closed first. A person who has an online
 * payment that the company said nothing about still gets the question. It never throws.
 */
export async function heldMoneyStep(enquiryId: string, list: readonly JoinPay[], close: (id: string) => Promise<Closed>): Promise<JoinMoneyAnswer> {
  const next = nextStep(list, enquiryId);
  if (next !== 'close') return next;
  try {
    return await closeOpen(enquiryId, list, close);
  } catch (e) {
    console.warn('[join-pay] the open online payment was not closed', e instanceof Error ? e.message : e);
    return 'failed';
  }
}
