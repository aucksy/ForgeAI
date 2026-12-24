/**
 * The panel's calls for sign-in, people and codes (supabase/migrations/0010_signin_and_records.sql).
 * Every call but the sign-in itself carries this device's key (a session key, or an old owner key).
 */

import type { CrmCloudApi, CrmRecord } from '../data/cloud';
import { call } from '../shop/api';
import { isMissingFunction } from '../branches/api';
import { pickGymFrom } from './gymPick';
import { phoneChangeFrom, type PhoneChange } from './changeNumber';
import {
  madeCodeFromRow,
  peopleFromRows,
  personFromRow,
  pinStatusFromRow,
  SignInError,
  signedInFromRow,
  authErrorCode,
  keyStatusFromRow,
  type KeyStatus,
  type MadeCode,
  type Person,
  type PersonRow,
  type PinStatus,
  type Role,
  type SignedIn,
} from './signin';

type Row = Record<string, unknown>;

function device(): string | null {
  return typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 200) : null;
}

/**
 * A new gym, online from the first minute, with this person as its owner (signed in here).
 * `termsVersion` (#38): the version of the terms the owner ticked at "Create my gym"; the server
 * keeps it with the gym (0033). `pin` (R-117): the owner's own 6-digit PIN, kept by the server only
 * as a slow hash (0034). A server without 0033 / 0034 does not know those arguments: the gym is
 * then made without them (logged), so a gym can always be made; the owner is asked for the terms
 * once 0033 is there (TermsGate), and the reply's missing `hasPin` tells the screen no PIN was kept.
 */
export async function createOnlineGym(
  gymName: string,
  name: string,
  phone: string,
  termsVersion?: string,
  pin?: string,
  phoneProof?: string,
): Promise<SignedIn> {
  const base = {
    p_gym_name: gymName.trim(),
    p_name: name.trim(),
    p_phone: phone,
    p_device: device(),
  };
  const withTerms = termsVersion ? { ...base, p_terms_version: termsVersion } : base;
  // Newest server first; each older shape only when the server says it has no such function.
  const tries: Record<string, unknown>[] = [];
  // F187 (0061): the proof that a WhatsApp code reached this number.
  if (phoneProof) tries.push({ ...withTerms, ...(pin ? { p_pin: pin } : {}), p_phone_proof: phoneProof });
  if (pin) tries.push({ ...withTerms, p_pin: pin });
  tries.push(withTerms);
  if (termsVersion) tries.push(base);
  for (let i = 0; ; i++) {
    try {
      return signedInFromRow(await call<Row>('gym_create_online', tries[i]));
    } catch (e) {
      if (!isMissingFunction(e) || i === tries.length - 1) throw e;
      console.warn('[ForgeErr] gym_create_online: this server is older (no PIN 0034 / terms 0033); trying without', e);
    }
  }
}

/** An existing cloud gym (held by an old owner key) gets its owner as a person, signed in here. */
export async function goOnline(ownerKey: string, name: string, phone: string): Promise<SignedIn> {
  const r = await call<Row>('owner_go_online', { p_key: ownerKey, p_name: name.trim(), p_phone: phone, p_device: device() });
  return signedInFromRow(r);
}

/**
 * Mobile + PIN or code (0034: the server tries the PIN first). A refusal is thrown as a SignInError
 * (WRONG_CODE carries the tries left).
 * R-653 (0121): the number and PIN on logins of two or more businesses throws a PickGymError ("Which gym?");
 * call again with the picked `gymId` and only that business's login opens.
 */
export async function signIn(phone: string, code: string, gymId?: string): Promise<SignedIn> {
  const r = gymId
    ? await call<Row>('staff_sign_in_gym', { p_phone: phone, p_code: code, p_gym: gymId, p_device: device() })
    : await call<Row>('staff_sign_in', { p_phone: phone, p_code: code, p_device: device() });
  const pick = pickGymFrom(r);
  if (pick) throw pick;
  if (r && typeof r === 'object' && typeof r.error === 'string') {
    const left = typeof r.triesLeft === 'number' ? r.triesLeft : null;
    // R-1188 (0193): when the new PIN starts, or when to come back, and whose login it is.
    const at = Date.parse(String(r.startsAt ?? r.lockedUntil ?? ''));
    throw new SignInError(authErrorCode(r.error), left, Number.isFinite(at) ? at : null, { role: r.role === 'owner' ? 'owner' : 'staff', hasOldPin: r.hasOldPin === true });
  }
  return signedInFromRow(r);
}

/** Who this key is. Person is null for an old owner key. */
export async function whoAmI(key: string): Promise<{ name: string; joinCode: string; person: Person | null }> {
  const r = await call<Row>('staff_me', { p_key: key });
  return { name: String(r.name ?? ''), joinCode: String(r.joinCode ?? ''), person: personFromRow(r.person) };
}

/** Sign this device out. Never throws: the device forgets its key whatever the server says. */
export async function signOut(key: string): Promise<void> {
  try {
    await call<null>('staff_sign_out', { p_key: key });
  } catch {
    // Offline: the key is forgotten here anyway; an owner can sign the device out from the list.
  }
}

/**
 * UAT U-A14: why this device's key stopped working, for the words on the sign-in screen (0022).
 * Never throws: a server without 0022, or no internet, answers 'unknown' (the "signed out" words).
 */
export async function keyStatus(key: string): Promise<KeyStatus> {
  try {
    return keyStatusFromRow(await call<unknown>('staff_key_status', { p_key: key }));
  } catch (e) {
    console.warn('[ForgeErr] staff_key_status:', e);
    return 'unknown';
  }
}

/** Once a gym's records are online, the old owner key it was made with stops working. */
export async function retireOwnerKey(sessionKey: string): Promise<void> {
  await call<null>('owner_retire_key', { p_key: sessionKey });
}

export async function listPeople(key: string): Promise<PersonRow[]> {
  return peopleFromRows(await call<unknown>('owner_people', { p_key: key }));
}

export async function addPerson(key: string, name: string, phone: string, role: Role): Promise<Person> {
  const r = await call<Row>('owner_add_person', { p_key: key, p_name: name.trim(), p_phone: phone, p_role: role });
  const p = personFromRow(r);
  if (!p) throw new Error('UNKNOWN');
  return p;
}

/**
 * R-522 (0079): name a front-desk person's job ("Manager"), or clear it with null. 'missing' on a server before
 * 0079 (the panel then keeps the job on this browser and sends it later); any other failure is thrown.
 */
export async function setPersonJob(key: string, staffId: string, job: string | null): Promise<'saved' | 'missing'> {
  try {
    await call<unknown>('owner_set_person_job', { p_key: key, p_staff: staffId, p_job: job });
    return 'saved';
  } catch (e) {
    if (!isMissingFunction(e)) throw e;
    console.info('[staff jobs] this gym server has no job names yet (0079 not applied); kept on this browser');
    return 'missing';
  }
}

export async function removePerson(key: string, staffId: string): Promise<void> {
  await call<null>('owner_remove_person', { p_key: key, p_staff: staffId });
}

export async function makeCode(key: string, staffId: string): Promise<MadeCode> {
  return madeCodeFromRow(await call<Row>('owner_make_signin_code', { p_key: key, p_staff: staffId }));
}

/**
 * R-653 (0122): change a person's mobile number (owner only). A desk person's number changes at once; the owner's own
 * new number waits until he confirms it with "Forgot your PIN?". Refusals are thrown (PHONE_TAKEN, OTHER_OWNER, ...).
 */
export async function changePersonPhone(key: string, staffId: string, phone: string): Promise<PhoneChange> {
  return phoneChangeFrom(await call<unknown>('owner_change_person_phone', { p_key: key, p_staff: staffId, p_phone: phone }));
}

export async function signOutPerson(key: string, staffId: string): Promise<void> {
  await call<null>('owner_sign_out_person', { p_key: key, p_staff: staffId });
}

/**
 * R-117 (0034): this device's own PIN. null on a server without 0034 (the PIN is not switched on
 * there yet, so the screen offers nothing); any other failure is thrown.
 */
export async function pinStatus(key: string): Promise<PinStatus | null> {
  try {
    return pinStatusFromRow(await call<unknown>('staff_pin_status', { p_key: key }));
  } catch (e) {
    if (!isMissingFunction(e)) throw e;
    console.warn('[ForgeErr] staff_pin_status: this server has no PINs yet (0034)', e);
    return null;
  }
}

/**
 * Set or change your own PIN. `current` is needed to change an existing one (not for 15 minutes
 * after a sign-in with a one-time code). A refusal is thrown as a SignInError (WRONG_PIN carries the
 * tries left).
 */
export async function setMyPin(key: string, pin: string, current?: string): Promise<void> {
  const r = await call<Row>('staff_set_pin', { p_key: key, p_pin: pin, p_current: current || null });
  if (r && typeof r === 'object' && typeof r.error === 'string') {
    const left = typeof r.triesLeft === 'number' ? r.triesLeft : null;
    throw new SignInError(authErrorCode(r.error), left);
  }
  if (!r || r.ok !== true) throw new Error('UNKNOWN');
}

// ---------------------------------------------------------------- the gym's records (crm_pull / crm_push)

function recordsFromRaw(raw: unknown): CrmRecord[] {
  const out: CrmRecord[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Row;
    const k = r.k;
    if (typeof k !== 'string' || typeof r.id !== 'string') continue;
    out.push({ k: k as CrmRecord['k'], id: r.id, d: r.d ?? null, x: r.x === true });
  }
  return out;
}

/** The live server, for CloudCrmData. */
export const cloudApi: CrmCloudApi = {
  async pull(key, since) {
    const r = await call<Row>('crm_pull', { p_key: key, p_since: since });
    const g = (r.gym ?? {}) as Row;
    const created = typeof g.createdAt === 'string' ? Date.parse(g.createdAt) : NaN;
    return {
      version: Number(r.version) || 0,
      gym: {
        gymId: String(g.gymId ?? ''),
        name: String(g.name ?? ''),
        joinCode: String(g.joinCode ?? ''),
        createdAt: Number.isFinite(created) ? created : Date.now(),
      },
      records: recordsFromRaw(r.records),
    };
  },
  async push(key, base, records, pushId) {
    const v = await call<number | string>('crm_push', { p_key: key, p_base: base, p_records: records, p_push_id: pushId });
    return Number(v);
  },
};
