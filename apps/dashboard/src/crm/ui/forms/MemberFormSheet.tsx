/**
 * Add / edit a member.
 *
 * Only name and mobile are required. A front desk signing someone up during the
 * 7am rush should not be blocked on an email address nobody has — every other
 * field can be filled in later from the member's page.
 *
 * Two things this form must NOT do, both found by review:
 *  - It must not change lifecycle state. Validation used to hand back
 *    `archived: false` on every save, so opening an archived member to fix a typo
 *    quietly put them back on the roster and into every count.
 *  - It must not dead-end a non-Indian number. The dial code is a real control,
 *    because a stored `+971` member previously reloaded as `+91` and could not be
 *    saved again without retyping the number as Indian.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dialMobileInput, mobileOrAsTyped } from '@forgeai/theme';

import { useCrm } from '../../store';
import type { Gender, Member, MemberDraft } from '../../types';
import { detailsLeftOut, journeyForm, journeySale, JourneyPlanError, linkedDetails, saveDetails, saveMemberJourney, type JourneyResult } from '../../logic/memberJourney';
import { noteJoinedHow, rememberJoined } from '../JoinedNote';
import {
  DIAL_CODES,
  memberEditPatch,
  memberToForm,
  formatPhone,
  normalizePhone,
  validateMember,
  type MemberField,
  type MemberFieldError,
  type MemberFields,
  type MemberFormDraft,
} from '../../logic/members';
import { batchKey, BATCH_MAX, listBatches, resolveBatch, type BatchCount } from '../../logic/batches';
import { DuplicatePhoneError, type SellMembershipInput } from '../../data/adapter';
import { STUCK_WORDS } from '../../data/cloud';
import { Button, CheckField, ChipToggle, ErrorBanner, Grid, Pill, Row, SelectField, Sheet, TextField, color, font, space, useIsCompact } from '../kit';
import { useBranches } from '../../branches/context';
import { useAuth, useCan } from '../../auth/AuthProvider';
import { takerOf } from '../../auth/permissions';
import { detailNames, formTitle, hasRealName, mainButton, numberOnList, ONE_FORM_WORDS, type FormMode } from '../../logic/oneForm';
import { billMoneyFor } from '../../logic/memberFormPlan';
import { formatINR } from '../../logic/money';
import { noPlansWords, SalePaymentFields, SalePlanFields, useSale } from './SellMembershipSheet';
import { navigate } from '../router';
import { DeskCameraSheet } from '../DeskCameraSheet';
import { MemberAvatar, useDeskPhotoKey } from '../MemberPhoto';
import { joinPhotoBlob, joinPhotoSrc, joinPhotoTakes } from '../JoinPhoto';
import { call } from '../../shop/api';
import { maskPhone } from '../../logic/memberCard';
import { MemberPhotoError, saveMemberPhoto } from '../../shop/memberPhotoApi';
import { photoServerWords } from '../../logic/memberPhoto';
import { errorWords, sameNameOnList } from '../../shop/logic';
import { t } from '../../lang/lang';
import { formTyped, saveMayLand } from '../../logic/formTyped';
import { useCloseAsk } from '../closeAsk';
import { DECLINE_WORDS, firstName, isAlreadyDone } from '../../logic/decline';
import { earlierPassVisits, isPassMember, moveBackFrom, normalizePassCompany, passCompanyChoices, passCompanyKey, passCompanyOf, passFields, PASS_COMPANY_MAX, samePass } from '../../logic/passMembers';
import { DayField } from '../DayField';
import { NumberStopsLine } from '../NumberStopsLine';
import { birthDateNeedsYes, GUARDIAN_NAME_MAX, GUARDIAN_WORDS, guardianPatch, guardianState } from '../../logic/guardian';
import { HeldMoneyLine, RefusedMemberNote } from '../offline';
import { formatDay } from '../../logic/dates';
import { methodLabel } from '../../logic/payments';
import { CheckRow, firstStep, JourneyBill, StepHead, StepNav, STEP_KEYS, STEP_LABEL, stepAfter, stepBefore, stepOfField, type StepItem, type StepKey } from './MemberSteps';

/** The photo row on "Add member" (F107). */
export const FORM_PHOTO_WORDS = {
  label: 'Photo (optional)', // member-words
  take: 'Take photo', // member-words
  change: 'Change photo', // member-words
  remove: 'Remove', // member-words
  hint: 'Helps staff recognise members at check-in. Other members do not see it.', // member-words
  done: 'Close', // member-words
  /** The member was added, but their photo did not save. */
  notSaved: (name: string, _why: string) =>
    `${name} is added, but the photo was not saved. Open ${name}’s page and tap Take photo to try again.`, // member-words
} as const;

/**
 * R-978 (admin onboarding v2, slice 1; owner approved prototype v2 on 10 Dec 2026): how the ONE member form opens.
 * Every place a new person is added uses this form (Members -> Add member, "Add to list" for an app member, Enquiries
 * -> Add as member, Today -> Joined online). Without `editing` it shows Person, then Plan and Payment (the same part as
 * Sell membership), then More details; the plan is sold right after the person is saved.
 */
export interface OneFormOptions {
  mode: FormMode;
  /** The line above the first step that opens ("Riya asked to become a member. They have not paid yet."). */
  intro?: string;
  /** The plan and start day the request picked. */
  planId?: string;
  startsOn?: string;
  /** The number was checked on WhatsApp (a request from the app or the web page). */
  phoneChecked?: boolean;
  /**
   * Paid online: Plan and Payment are locked text (this node), and the main button runs this Approve (the money path
   * stays the server's: claim, refund check, receipt). `linked` = the member the desk said is the same person.
   */
  /** `paid`: real money came in (not a test payment, not only "I have paid"). */
  locked?: { summary: ReactNode; paid: boolean; approve: (person: MemberDraft, linked: Member | null) => Promise<JourneyResult> };
  /** Decline, on the left of the footer (requests only). */
  footerLeft?: ReactNode;
  /** The quiet button's words ("Not now" on a request; "Cancel" otherwise). */
  closeWords?: string;
  /**
   * R-978 G6 (two desks on one request): runs before anything is saved; throws ALREADY_DONE when another desk
   * already approved or declined the request, so no member, plan or receipt is made for a declined request.
   * R-1182: `linked` = the member on the list this save goes to; `sale` = the plan it sells (null: none, or paid online).
   */
  beforeSave?: (o: { linked: Member | null; sale: SellMembershipInput | null }) => Promise<void>;
}

export function MemberFormSheet({
  editing,
  initial,
  oneForm,
  enquiryId,
  onClose,
  onSaved,
  onMoved,
}: {
  editing?: Member;
  /** A new member's name and E.164 mobile, filled in already (an enquiry being converted; R-513: and the gender
   *  they gave on the "Become a member" page). */
  initial?: { fullName?: string; phone?: string; gender?: Gender; fromAppMember?: string };
  /** R-978: how the one member form opens (Members -> Add member when absent). Ignored when editing. */
  oneForm?: OneFormOptions;
  /** F453: the "Joined online" request being added (RequestSheet). Its join photo, if any, starts as the form photo. */
  enquiryId?: string;
  onClose: () => void;
  /** `done`: what the save made (the member, the plan and its receipt); null after an edit. */
  onSaved?: (member: Member, done: JourneyResult | null) => void;
  /** R-829: earlier pass visits moved with this save; the line to show after the form closes. */
  onMoved?: (message: string) => void;
}) {
  const { snapshot, today, memberViews, createMember, updateMember, setMemberArchived, sellMembership, prepareOffline } = useCrm();
  const mode: FormMode = oneForm?.mode ?? 'add';
  const locked = !editing ? (oneForm?.locked ?? null) : null;
  const taker = takerOf(useAuth().session);
  // R-978: the member the desk said is the same person (same number, another name), or the one already saved when
  // the plan did not save (pressing the button again sells to them: never a second member).
  const [linked, setLinked] = useState<Member | null>(null);
  // R-1207 line 3: the person "Bring them back" put on the list again from this form; the form goes on with them.
  const [broughtBack, setBroughtBack] = useState<string | null>(null);
  const [savedMember, setSavedMember] = useState<Member | null>(null);
  const [ask, setAsk] = useState<{ member: Member; answer: 'open' | 'no' } | null>(null);
  const [noPlan, setNoPlan] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // R-1097 (owner, 19 Dec 2026): no plan is picked for them unless the member picked one (a "Become a member" request).
  const sale = useSale({ memberId: linked?.id ?? savedMember?.id ?? null, initialPlanId: oneForm?.planId, initialStartsOn: oneForm?.startsOn, pickFirst: false });
  // Money can be taken here only when the gym sells plans: only then is an offline receipt series claimed (review
  // SHOULD 5: opening a form that takes no money claims none).
  const sells = !editing && sale.plans.length > 0;
  useEffect(() => {
    if (sells) prepareOffline();
  }, [sells, prepareOffline]);
  // The batches this gym already uses, most used first: the usual pick is one tap.
  const batches = useMemo(() => listBatches(memberViews.map((v) => v.member)), [memberViews]);
  // member-edit-own-fields: the member at the moment this form opened. What this person changed is measured from here.
  const [opened] = useState(() => editing);
  // The details an earlier tap on "Save changes" sent from this open form (memberEditPatch).
  const tried = useRef<(keyof MemberDraft)[]>([]);
  const [form, setForm] = useState<MemberFormDraft>(() => {
    if (editing) return memberToForm(editing);
    // R-978 ask A: the same boxes for every way in; a request or an enquiry only fills in what the person gave.
    return journeyForm(initial, today);
  });
  // R-1244: a member under 18: the parent or guardian who agreed. `openedGuardian` is the yes as this form opened it.
  const [openedGuardian] = useState(() => ({ dob: editing?.dateOfBirth ?? '', name: editing?.guardian?.name ?? '', guardian: editing?.guardian ?? null }));
  const [guardianTyped, setGuardianTyped] = useState(openedGuardian.name);
  const [fieldErrors, setFieldErrors] = useState<MemberFieldError[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [archivedClash, setArchivedClash] = useState<Member | null>(null);
  const [saving, setSaving] = useState(false);
  // #41: with 2 or more branches the owner says whether this member may train at every branch.
  const { multi } = useBranches();
  const allowed = useCan();
  const canSetBranches = multi && allowed('manageGym');
  const [allBranches, setAllBranches] = useState(editing?.allBranches === true);
  // F123: comes with a pass (FITPASS, cultpass...): no plan, no dues, each visit counts for the company.
  const [pass, setPass] = useState(() => (editing ? isPassMember(editing) : false));
  const [passCompany, setPassCompany] = useState(() => (editing ? (passCompanyOf(editing) ?? '') : ''));
  // R-1314: the form as it opened, and whether the last save may still land. Nothing sets the second back.
  const [first] = useState(() => ({ ...form, passCompany, guardian: guardianTyped }));
  const [mayLand, setMayLand] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  // R-829: the owner may say that the old company was picked by mistake: its earlier visits then move to the new one too.
  // Only when one company is changed to another (after an untick a move could never be undone), and only for owners.
  const [moveEarlier, setMoveEarlier] = useState(false);
  // A tap on Save that asked to move the earlier visits and got no answer (moveBackFrom).
  const movedUnsure = useRef<{ from: string; to: string } | null>(null);
  const oldPass = opened ? passCompanyOf(opened) : null;
  const newPass = pass ? normalizePassCompany(passCompany) : null;
  const canMove = oldPass !== null && newPass !== null && !samePass(oldPass, newPass) && allowed('manageGym');
  const earlier = opened && canMove ? earlierPassVisits(opened, snapshot.visits, today) : null;
  const passChoices = useMemo(() => passCompanyChoices(memberViews.map((v) => v.member)), [memberViews]);
  // F107: a photo taken at the desk, saved right after the new member is. Only on "Add member" and
  // only when this gym's server keeps photos (the key is null otherwise, and the row stays hidden).
  const photoKey = useDeskPhotoKey();
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [camera, setCamera] = useState(false);
  // F453 (design P7): from a "Joined online" request, the photo she added when joining starts as the form photo
  // (saved by saveMemberPhoto after the member is). Read once, as JoinPhoto.tsx does; used only while the form has
  // no photo and the desk has not taken or removed one, so a late answer never replaces the desk's own photo.
  const photoTouched = useRef(false);
  // F593 (24 Dec 2026): the member this form made in a press whose plan then failed. The next press sells to them, so it
  // makes nobody new, and the photo was lost without a word. A member who was on the list before keeps their own photo.
  const madeHere = useRef<string | null>(null);
  const hasPhoto = useRef(false);
  hasPhoto.current = photo !== null;
  useEffect(() => {
    if (editing || !photoKey || !enquiryId) return;
    let live = true;
    call<unknown>('owner_join_photo', { p_key: photoKey, p_enquiry: enquiryId })
      .then((a) => {
        const src = joinPhotoSrc(a);
        if (!live || !src || !joinPhotoTakes(hasPhoto.current, photoTouched.current)) return;
        const blob = joinPhotoBlob(src);
        setPhoto({ blob, url: URL.createObjectURL(blob) });
      })
      .catch((e: unknown) => {
        // Quiet on screen (the row shows "Take photo"), logged for us: older than 30 days, an older server, offline.
        console.warn('[join-photo] not used on the form', e instanceof Error ? e.message : e);
      });
    return () => {
      live = false;
    };
  }, [editing, photoKey, enquiryId]);
  // R-916: opened from an app entry with no confirmed number. ONE person already on the list with that name: ask first.
  const fromApp = !editing && initial?.fromAppMember ? initial : null;
  // R-978 parity (row 26): "the app reminds them too" under Pay the rest by, for someone who uses the MettleUp app:
  // Add to list from Joined in the app, a linked member with the app, and a request sent from the app or join page.
  const appUser = Boolean(fromApp || linked?.appUserId || savedMember?.appUserId || mode === 'request');
  const [sameNameOk, setSameNameOk] = useState(false);
  const sameName = useMemo(
    () => (fromApp && !sameNameOk ? sameNameOnList(fromApp.fullName ?? '', memberViews.map((v) => v.member)) : null),
    [fromApp, sameNameOk, memberViews],
  );
  /** Added, but the photo did not save, or the plan waits on this device: the sheet stays open to say so, with one
   * "Done" button (no second press, no Decline). */
  const [addedNoPhoto, setAddedNoPhoto] = useState<Member | null>(null);
  /** R-1210: that button opens the member's page (a photo or a detail is missing there), so it says so. */
  const [pageNext, setPageNext] = useState(false);
  useEffect(() => {
    if (!photo) return;
    const url = photo.url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const set = (key: keyof MemberFormDraft) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFieldErrors((es) => es.filter((e) => e.field !== key && !(key === 'dateOfBirth' && e.field === 'guardian')));
    setFormError(null);
    setArchivedClash(null);
    // R-978: a new number asks again.
    if (key === 'phone' || key === 'dialCode') {
      setAsk(null);
      if (!savedMember) setLinked(null);
      setBroughtBack(null);
    }
  };

  const errorFor = (field: MemberField) => fieldErrors.find((e) => e.field === field)?.message ?? null;

  // R-1244: the box shows for a birth date under 18. Not for "Same person" or a member already saved: they are on the
  // list, and a birth date under 18 typed here is saved on their own page, with the yes (detailsNotSaved).
  const guardian = guardianState({
    dob: linked || savedMember ? '' : form.dateOfBirth,
    old: editing ? { dob: openedGuardian.dob || null, guardian: openedGuardian.guardian } : null,
    name: guardianTyped,
    today,
    by: taker.name,
  });

  // The dial code stored on an existing member may not be in our shortlist.
  const dialOptions = [...new Set<string>([...DIAL_CODES, form.dialCode])].map((c) => ({
    value: c,
    label: c,
  }));

  // R-978: the Plan and Payment part is sold with the person (not when editing, a paid request, a pass member, No
  // plan now, or a gym with no plans yet).
  const withSale = !editing && !locked && !noPlan && !pass && sale.plans.length > 0;

  // R-978 redesign: which step of the new-person form is open (hooks stay above the camera's early return).
  const compact = useIsCompact();
  // R-1189 (F583): a request opens at the first step that is not known yet; the steps before it show as done.
  const [firstShown] = useState<StepKey>(() => {
    const known = validateMember(form, today);
    const wrong = known.ok ? [] : (known.all ?? [{ field: known.field, message: known.message }]).map((e) => e.field);
    const number = normalizePhone(form.dialCode, form.phone);
    return firstStep({
      request: !editing && mode !== 'add',
      verified: oneForm?.phoneChecked === true,
      numberOk: !wrong.includes('phone'),
      nameOk: !wrong.includes('fullName') && hasRealName(form.fullName),
      onList: numberOnList(snapshot.members, number?.e164 ?? '', form.fullName).kind !== 'none',
      locked: Boolean(locked),
      sells: sale.plans.length > 0,
      planPicked: Boolean(sale.plan),
    });
  });
  const [step, setStep] = useState<StepKey>(firstShown);
  const [reached, setReached] = useState(STEP_KEYS.indexOf(firstShown));
  // Save found a problem in the plan or the payment: open that step.
  useEffect(() => {
    if (!sale.problem) return;
    setStep((s) => (s === 'check' ? (sale.problem!.field === 'plan' || sale.problem!.field === 'startsOn' ? 'plan' : 'payment') : s));
  }, [sale.problem]);

  /** The picked photo of a member this form made: saved, or the words why it was not. Null = nothing went wrong. */
  const photoNotSaved = async (member: Member): Promise<string | null> => {
    if (!photo || !photoKey) return null;
    try {
      await saveMemberPhoto(photoKey, member.id, photo.blob);
      return null;
    } catch (e) {
      console.warn('[ForgeErr] add member: the member saved but the photo did not', e);
      return FORM_PHOTO_WORDS.notSaved(member.fullName, e instanceof MemberPhotoError ? e.message : (photoServerWords(e) ?? errorWords(e)));
    }
  };

  /**
   * R-1207 line 3: the details typed for a person who was on the list before are saved too. Null = nothing is missing;
   * else the words that say so.
   */
  const detailsNotSaved = async (member: Member, link: Member | null, value: MemberFields): Promise<string | null> => {
    if (!link || madeHere.current === member.id) return null;
    const saved = snapshot.members.find((m) => m.id === member.id) ?? link;
    const atOpen = journeyForm(initial, today);
    const patch = linkedDetails(saved, value, atOpen);
    // R-1244: never a birth date under 18 without the yes of a parent or guardian.
    const child = patch.dateOfBirth !== undefined && birthDateNeedsYes(saved, patch.dateOfBirth, today);
    if (child) delete patch.dateOfBirth;
    const ok = Object.keys(patch).length === 0 || (await saveDetails(() => updateMember(member.id, patch)));
    const left = detailsLeftOut(saved, {
      joinedOn: value.joinedOn,
      joinedOnAtOpen: atOpen.joinedOn,
      passCompany: pass ? normalizePassCompany(passCompany) : null,
      allBranches: canSetBranches && allBranches,
    });
    const missing = [...(ok ? [] : Object.keys(patch)), ...left, ...(child ? ['dateOfBirth', 'guardian'] : [])];
    return missing.length === 0 ? null : t(ONE_FORM_WORDS.detailsNotSaved, { name: member.fullName, details: detailNames(missing) });
  };

  const save = async () => {
    // "morning 6-8" typed as new joins the gym's existing "Morning 6-8", never a second chip.
    const typed = { ...form, batch: resolveBatch(form.batch, batches.map((b) => b.name)) ?? '' };
    const result = validateMember(typed, today);
    const passMissing = pass && !normalizePassCompany(passCompany);
    if (passMissing) setPassError(t('Pick or type the pass company.'));
    if (!result.ok || passMissing || guardian.wrong) {
      // UAT A-28 (30 Oct 2026): mark every wrong box at once and bring the first into view. R-1244: the guardian too.
      const wrong: MemberFieldError[] = result.ok ? [] : [...(result.all ?? [{ field: result.field, message: result.message }])];
      if (guardian.wrong) wrong.push({ field: 'guardian', message: editing ? GUARDIAN_WORDS.errorEdit : GUARDIAN_WORDS.error });
      if (wrong.length > 0) setFieldErrors(wrong.map((e) => ({ ...e, message: t(e.message) })));
      if (!editing) {
        const at = !result.ok ? stepOfField(result.field) : passMissing ? 'plan' : stepOfField('guardian');
        setStep(at);
        if (at === 'check' || guardian.wrong) setMoreOpen(true);
      }
      requestAnimationFrame(() => {
        const first = document.querySelector<HTMLElement>('[aria-invalid="true"]');
        first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        first?.focus({ preventScroll: true });
      });
      return;
    }

    // R-978: the number is already on the list (an archived member too). Another name: ask "Is this the same
    // person?" before saving (Approve used to attach the request to them silently). The same name: that member gets
    // the plan (no second member), the same for every way in (R-978 ask A: one journey).
    let link: Member | null = editing ? null : (savedMember ?? linked);
    if (!editing && !link) {
      const hit = numberOnList(snapshot.members, result.value.phone, result.value.fullName);
      // R-978 parity (row 13): the same name and number on an ARCHIVED member gets the live "Bring them back" ask,
      // never a quiet un-archive.
      if (hit.kind === 'same' && hit.member.archived) {
        setArchivedClash(hit.member);
        setStep('number');
        return;
      }
      // R-978 parity (row 13): the same name asks too ("This number is already on your list"). Yes links the member,
      // and the Plan and Payment part works its defaults out again for them (no second joining fee, Starts on after
      // their current plan, the overlap check), the same as "Same person" for another name.
      if (hit.kind === 'other' || hit.kind === 'same') {
        if (!ask || ask.member.id !== hit.member.id || ask.answer === 'open') {
          setAsk({ member: hit.member, answer: 'open' });
        } else {
          setFieldErrors([{ field: 'phone', message: t(ONE_FORM_WORDS.ownNumber) }]);
        }
        setStep('number');
        return;
      }
    }
    if (withSale && !sale.check()) return;

    setSaving(true);
    setFormError(null);
    // Note what is NOT passed on edit: `archived` and `photoUri` are lifecycle
    // state, changed by their own actions, never as a side effect of a save.
    const branchPart = canSetBranches ? { allBranches } : {};
    if (editing && opened) {
      const sentBefore = tried.current;
      const movedBefore = movedUnsure.current;
      try {
        const patch: Partial<MemberDraft> = memberEditPatch(opened, result.value, {
          ...branchPart,
          passCompany: pass ? normalizePassCompany(passCompany) : null,
        }, sentBefore);
        // R-1244: the yes of a parent or guardian, only when this form changed it; an earlier tap may have sent another.
        Object.assign(patch, guardianPatch(openedGuardian, { dob: form.dateOfBirth, name: guardianTyped, value: guardian.value }));
        if (sentBefore.includes('guardian') && !('guardian' in patch)) patch.guardian = guardian.value;
        tried.current = Object.keys(patch) as (keyof MemberDraft)[];
        // Nothing was changed: nothing is sent, and the form closes as after a save.
        const moveFrom = earlier && moveEarlier ? oldPass : moveBackFrom(movedUnsure.current, newPass);
        if (moveFrom !== null && newPass !== null && oldPass !== null && !samePass(oldPass, newPass)) movedUnsure.current = { from: oldPass, to: newPass };
        const saved = Object.keys(patch).length > 0 ? await updateMember(opened.id, patch, moveFrom) : editing;
        onSaved?.(saved, null);
        if (earlier && moveEarlier && oldPass && newPass) {
          onMoved?.(
            earlier.n === 1
              ? t('Saved. 1 {old} visit moved to {new}.', { old: oldPass, new: newPass })
              : t('Saved. {n} {old} visits moved to {new}.', { n: earlier.n, old: oldPass, new: newPass }),
          );
        }
        onClose();
      } catch (e) {
        if (saveMayLand(e)) setMayLand(true);
        // The number is on the list already: this tap sent nothing.
        if (e instanceof DuplicatePhoneError) {
          tried.current = sentBefore;
          movedUnsure.current = movedBefore;
        }
        if (e instanceof DuplicatePhoneError && !e.existing.archived) {
          setFieldErrors([{ field: 'phone', message: t('{name} already has this mobile number in Members.', { name: e.existing.fullName }) }]);
        } else if (e instanceof DuplicatePhoneError) {
          setArchivedClash(e.existing);
        } else {
          setFormError(e instanceof Error ? e.message : t('Could not save this member. Please try again.'));
        }
      } finally {
        setSaving(false);
      }
      return;
    }

    // R-978 ask A (owner, 10 Dec 2026): ONE journey. Steps 3 and 4 (the person, then the plan and its receipt) save
    // through saveMemberJourney for every way in; a request paid online runs the same save inside its Approve
    // (locked.approve), between the server's checks. Every box of the form is passed, More details included.
    const passPart = passFields(pass, passCompany, undefined, today);
    const person: MemberDraft = {
      ...result.value,
      archived: false,
      photoUri: null,
      ...branchPart,
      ...passPart,
      ...(guardian.value ? { guardian: guardian.value } : {}),
      // R-916: the new list person keeps the app entry it came from (display only; shop/logic.ts).
      ...(initial?.fromAppMember ? { appMemberId: initial?.fromAppMember } : {}),
    };
    try {
      const saleInput = withSale ? sale.input('', taker) : null;
      if (!editing && oneForm?.beforeSave) await oneForm.beforeSave({ linked: link, sale: saleInput });
      let done: JourneyResult;
      if (locked) {
        done = await locked.approve(person, link);
      } else {
        done = await saveMemberJourney(
          { createMember, setMemberArchived, sellMembership },
          { person, linked: link, sale: saleInput ? journeySale(saleInput) : null },
        );
      }
      setSavedMember(done.member);
      if (done.created || madeHere.current === done.member.id) {
        const notSaved = await photoNotSaved(done.member);
        if (notSaved) {
          setAddedNoPhoto(done.member);
          setFormError(notSaved);
          setPageNext(true);
          return;
        }
      }
      if (!done.created) {
        const missing = await detailsNotSaved(done.member, link, result.value);
        if (missing) {
          setAddedNoPhoto(done.member);
          setFormError(missing);
          setPageNext(true);
          return;
        }
      }
      // Steps 5 and 6: the member's page opens with the same note for every way in (receipt, WhatsApp message).
      // (Nothing new saved, e.g. an Approve finished earlier on another press: no note.)
      // R-995 item 1: the Saved screen says "is back" for an archived member brought back, "paid online" for a paid request.
      noteJoinedHow({ back: !done.created && (Boolean(link?.archived) || broughtBack === link?.id), online: Boolean(locked) });
      if (done.created || done.sold) rememberJoined(done);
      onSaved?.(done.member, done);
      onClose();
    } catch (e) {
      if (saveMayLand(e)) setMayLand(true);
      if (e instanceof JourneyPlanError) {
        // R-978: the person stays saved; the button sells to them on the next press (never a second member).
        console.warn('[ForgeErr] one member form: the member saved but the plan did not', e.reason);
        if (e.created) madeHere.current = e.member.id;
        setSavedMember(e.member);
        if (e.message === STUCK_WORDS) {
          // No answer: the plan is kept on this device and goes by itself, so there is no next press: only "Done", which
          // hands the member on (their request closes). Said first: the photo may take long on a weak line.
          const waits = t(ONE_FORM_WORDS.planWaits, { name: e.member.fullName });
          setAddedNoPhoto(e.member);
          setFormError(waits);
          const notSaved = madeHere.current === e.member.id ? await photoNotSaved(e.member) : null;
          const missing = e.created ? null : await detailsNotSaved(e.member, link, result.value);
          madeHere.current = null;
          if (notSaved || missing) setFormError([waits, notSaved, missing].filter(Boolean).join(' '));
          return;
        }
        setStep('plan');
        setFormError(t(ONE_FORM_WORDS.planNotSaved, { name: e.member.fullName }) + (e.message ? ` ${e.message}` : ''));
      } else if (e instanceof DuplicatePhoneError) {
        setStep('number');
        if (e.existing.archived) {
          // Otherwise this is an unresolvable dead end: the clashing member is
          // archived, so they are not in the roster, not in any filter and not
          // findable by search — the owner is told the number is taken by
          // someone who appears not to exist.
          setArchivedClash(e.existing);
        } else {
          setFieldErrors([{
            field: 'phone',
            message: t('{name} already has this mobile number in Members.', { name: e.existing.fullName }),
          }]);
        }
      } else if (isAlreadyDone(e)) {
        setFormError(t(DECLINE_WORDS.already));
      } else if (locked) {
        setFormError(e instanceof Error ? e.message : t('Could not approve. Check your internet and try again.'));
      } else {
        setFormError(e instanceof Error ? e.message : t('Could not save this member. Please try again.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const restoreArchived = async () => {
    if (!archivedClash) return;
    setSaving(true);
    try {
      await setMemberArchived(archivedClash.id, false);
      const back = { ...archivedClash, archived: false };
      setArchivedClash(null);
      setFormError(null);
      if (editing) {
        // The details in this form are of the person who is edited, never of the one who came back.
        setFieldErrors([{ field: 'phone', message: t('{name} already has this mobile number in Members.', { name: back.fullName }) }]);
        return;
      }
      // R-1207 line 3: the form stays open with everything typed, and goes on with the person who is back (R-978: a
      // request paid online is not done until Approve records the money).
      setLinked(back);
      setBroughtBack(back.id);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not bring back that member. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Once the member is added (photo not saved, or the plan waits here), every way out hands the saved member on: an
  // enquiry being converted links to them through onSaved.
  const close = () => {
    if (addedNoPhoto) onSaved?.(addedNoPhoto, null);
    onClose();
  };
  // R-1314: typed words, or a photo taken here, are not lost by one tap on the cross, Escape or Cancel.
  const closeAsk = useCloseAsk(
    {
      typed: formTyped(first, { ...form, passCompany, guardian: guardianTyped }) || (photo !== null && photoTouched.current) || sale.typed,
      saving: saving || addedNoPhoto !== null,
      kept: false,
      mayLand,
      savedName: savedMember && withSale ? savedMember.fullName : null,
    },
    close,
  );

  // The camera takes the form's place while it is open (never a sheet on a sheet: Escape would close
  // both). Everything typed stays: it lives in this component, not in the sheet.
  if (camera) {
    return (
      <DeskCameraSheet
        title={photo ? FORM_PHOTO_WORDS.change : FORM_PHOTO_WORDS.take}
        onClose={() => setCamera(false)}
        onUse={(blob) => {
          photoTouched.current = true;
          setPhoto({ blob, url: URL.createObjectURL(blob) });
        }}
      />
    );
  }

  // R-978 redesign (11 Dec 2026): a new person is added in steps. Number -> Name -> Plan -> Payment -> Check and save,
  // the same for every way in. Payment is skipped when nothing is sold here (no plan now, a pass, a plan paid online).
  const go = (k: StepKey) => {
    setStep(k);
    setReached((r) => Math.max(r, STEP_KEYS.indexOf(k)));
    requestAnimationFrame(() => document.querySelector('[data-testid^="r978-step-body-"]')?.scrollIntoView({ block: 'start' }));
  };
  const nextStep = (k: StepKey): StepKey => stepAfter(k, withSale);
  const prevStep = (k: StepKey): StepKey | null => stepBefore(k, withSale);
  /** The wrong boxes of this step only (the rest are checked when their step is done, and again on save). */
  const stepErrors = (fields: readonly MemberField[]): MemberFieldError[] => {
    const typed = { ...form, batch: resolveBatch(form.batch, batches.map((b) => b.name)) ?? '' };
    const r = validateMember(typed, today);
    if (r.ok) return [];
    return (r.all ?? [{ field: r.field, message: r.message }]).filter((x) => fields.includes(x.field)).map((x) => ({ ...x, message: t(x.message) }));
  };
  const nextFrom = (k: StepKey) => {
    if (k === 'number') {
      const errs = stepErrors(['phone']);
      if (errs.length) {
        setFieldErrors(errs);
        return;
      }
      // R-978: the number is checked against the list here, before anything else is typed (the same ask as on save).
      if (!savedMember && !linked) {
        const hit = numberOnList(snapshot.members, normalizePhone(form.dialCode, form.phone)?.e164 ?? '', form.fullName);
        if (hit.kind === 'same' && hit.member.archived) {
          setArchivedClash(hit.member);
          return;
        }
        if (hit.kind !== 'none') {
          if (!ask || ask.member.id !== hit.member.id) setAsk({ member: hit.member, answer: 'open' });
          else if (ask.answer === 'no') setFieldErrors([{ field: 'phone', message: t(ONE_FORM_WORDS.ownNumber) }]);
          return;
        }
      }
    }
    if (k === 'name') {
      const errs = stepErrors(['fullName', 'joinedOn']);
      if (errs.length) {
        setFieldErrors(errs);
        return;
      }
    }
    if (k === 'plan' && pass && !normalizePassCompany(passCompany)) {
      setPassError(t('Pick or type the pass company.'));
      requestAnimationFrame(() => document.querySelector('[role="dialog"] [aria-invalid="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      return;
    }
    // R-1097: no plan is picked for them, so Next on Plan asks for one (or "No plan now").
    if (k === 'plan' && withSale && !sale.plan) {
      sale.setProblem({ field: 'plan', message: t('Tap a plan above, or tap “No plan now” to add them without a plan.') });
      return;
    }
    if (k === 'payment' && withSale && !sale.check()) return;
    go(nextStep(k));
  };

  // R-978: the main button says what happens (approve or add, and money left due).
  const main = mainButton({
    mode,
    noPlan: !withSale && !locked,
    dueP: withSale ? sale.balanceP : null,
    takeP: withSale ? sale.collectP : null,
  });
  const mainWords = t(main.words, {
    due: formatINR(withSale && sale.balanceP !== null ? sale.balanceP : 0),
    amount: formatINR(withSale && sale.collectP !== null ? sale.collectP : 0),
  });
  const checkedNumber = Boolean(oneForm?.phoneChecked && initial?.phone && form.phone && initial.phone.endsWith(form.phone.replace(/\D/g, '')));

  const archivedBanner = archivedClash && (
    <ErrorBanner>
      <div style={{ marginBottom: space.sm }}>
        <strong>{archivedClash.fullName}</strong>
        {' already has this number. They are archived, so they are hidden from the list.'}
      </div>
      <Row gap={space.sm}>
        <Button onClick={restoreArchived} disabled={saving} data-testid="member-form-bring-back">
          Bring them back
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            onClose();
            navigate(`/members/${archivedClash.id}`);
          }}
        >
          Open their page
        </Button>
      </Row>
    </ErrorBanner>
  );

  const nameField = (
    <TextField
      label={t('Full name')}
      value={form.fullName}
      onChange={set('fullName')}
      error={errorFor('fullName')}
      autoFocus={!editing}
      placeholder="Riya Sharma"
    />
  );

  const numberFields = (
    <Row gap={space.sm} align="flex-start">
      <div style={{ width: 110 }}>
        <SelectField label={t('Code')} value={form.dialCode} onChange={set('dialCode')} options={dialOptions} />
      </div>
      <div style={{ flex: 1, minWidth: 180 }}>
        <TextField
          label={t('Mobile number')}
          value={form.phone}
          onChange={(v) => set('phone')(dialMobileInput(form.dialCode, form.phone, v))}
          error={errorFor('phone')}
          inputMode="tel"
          placeholder="98765 43210"
          autoFocus={!editing}
          hint={checkedNumber ? t(ONE_FORM_WORDS.checked) : t('Used to find them, and to send them WhatsApp messages.')}
        />
      </div>
    </Row>
  );

  const passField = (
    <>
      <PassField
        on={pass}
        onToggle={(v) => {
          setPass(v);
          setPassError(null);
          setMoveEarlier(false);
        }}
        company={passCompany}
        onCompany={(v) => {
          setPassCompany(v);
          setPassError(null);
          setMoveEarlier(false);
        }}
        choices={passChoices}
        error={passError}
      />
      {earlier && oldPass && newPass && (
        <div data-testid="r829-move-earlier" style={{ width: 0, minWidth: '100%', overflowWrap: 'anywhere' }}>
          <CheckField
            checked={moveEarlier}
            onChange={setMoveEarlier}
            hint={
              earlier.n === 1
                ? t('Tick this only if {old} was picked by mistake. If you do not tick it, this visit stays with {old}. You may not be able to undo this later.', { old: oldPass })
                : t('Tick this only if {old} was picked by mistake. If you do not tick it, these {n} visits stay with {old}. You may not be able to undo this later.', { n: earlier.n, old: oldPass })
            }
          >
            {earlier.n === 1
              ? t('Move 1 earlier {old} visit ({day}) to {new} too', { old: oldPass, day: formatDay(earlier.since), new: newPass })
              : t('Move {n} earlier {old} visits (since {day}) to {new} too', {
                  n: earlier.n,
                  old: oldPass,
                  day: formatDay(earlier.since),
                  new: newPass,
                })}
          </CheckField>
        </div>
      )}
    </>
  );

  // F453 (R-1103 #7): the photo row sits on the name step, under the name box (it was under More details).
  const photoField =
    !editing && photoKey && !addedNoPhoto ? (
      <div style={{ marginBottom: space.md }}>
        <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>{FORM_PHOTO_WORDS.label}</div>
        <Row gap={space.md} wrap={false}>
          {photo ? (
            <img
              src={photo.url}
              alt=""
              width={56}
              height={56}
              style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover', border: `1px solid ${color.border}`, flexShrink: 0 }}
            />
          ) : null}
          <Row gap={space.sm}>
            <Button variant="ghost" onClick={() => setCamera(true)} disabled={saving} data-testid="member-form-photo">
              {photo ? FORM_PHOTO_WORDS.change : FORM_PHOTO_WORDS.take}
            </Button>
            {photo && (
              <Button
                variant="quiet"
                onClick={() => {
                  photoTouched.current = true;
                  setPhoto(null);
                }}
                disabled={saving}
                data-testid="member-form-photo-remove"
              >
                {FORM_PHOTO_WORDS.remove}
              </Button>
            )}
          </Row>
        </Row>
        <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 5 }}>{FORM_PHOTO_WORDS.hint}</div>
      </div>
    ) : null;

  const moreFields = (
    <>
      <BatchField value={form.batch} onChange={set('batch')} batches={batches} error={errorFor('batch')} />
      <Grid min={220}>
        {editing && <DayField label={t('Joining date')} value={form.joinedOn} onChange={set('joinedOn')} error={errorFor('joinedOn')} />}
        <SelectField
          label={t('Gender (optional)')}
          value={form.gender}
          onChange={set('gender')}
          options={[
            { value: '', label: t('Not stated') },
            { value: 'male', label: t('Male') },
            { value: 'female', label: t('Female') },
            { value: 'other', label: t('Other') },
          ]}
        />
      </Grid>
      <Grid min={220}>
        <DayField label={t('Date of birth (optional)')} value={form.dateOfBirth} onChange={set('dateOfBirth')} error={errorFor('dateOfBirth')} hint={t('Needed for the birthday wish.')} />
        <TextField label={t('Email (optional)')} value={form.email} onChange={set('email')} type="email" inputMode="email" error={errorFor('email')} />
      </Grid>
      {guardian.show && (
        <TextField
          label={t(GUARDIAN_WORDS.label)}
          value={guardianTyped}
          onChange={(v) => {
            setGuardianTyped(v.slice(0, GUARDIAN_NAME_MAX));
            setFieldErrors((es) => es.filter((e) => e.field !== 'guardian'));
            setFormError(null);
          }}
          error={errorFor('guardian')}
          hint={t(guardian.required ? GUARDIAN_WORDS.hintNew : GUARDIAN_WORDS.hintOld)}
        />
      )}
      <TextField label={t('Address (optional)')} value={form.address} onChange={set('address')} />
      <Grid min={220}>
        <TextField label={t('Emergency contact (optional)')} value={form.emergencyName} onChange={set('emergencyName')} />
        <TextField
          label={t('Emergency number (optional)')}
          value={form.emergencyPhone}
          onChange={(v) => set('emergencyPhone')(mobileOrAsTyped(v))}
          inputMode="tel"
          error={errorFor('emergencyPhone')}
        />
      </Grid>
      <TextField
        label={t('Notes (optional)')}
        value={form.notes}
        onChange={set('notes')}
        multiline
        placeholder={t('Injuries, preferences, who referred them…')}
      />
      {canSetBranches && (
        <CheckField checked={allBranches} onChange={setAllBranches} hint="Any branch’s front desk can then check them in with their mobile number. With the MettleUp app, they can also scan the QR poster at any branch.">
          Can train at every branch
        </CheckField>
      )}
    </>
  );

  // ------------------------------------------------------------------ editing: one page, as before
  if (editing) {
    // R-1200: a new whole number in the box; the line under it says when the person's app stops with it.
    const after = normalizePhone(form.dialCode, form.phone)?.e164 ?? null;
    return (
      <Sheet
        title={t('Edit member')}
        onClose={closeAsk.leave}
        ask={closeAsk.ask}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={closeAsk.leave} data-testid="member-form-edit-cancel">
              {t('Cancel')}
            </Button>
            <Button onClick={save} disabled={saving} data-testid="member-form-save">
              {saving ? t('Saving…') : t('Save changes')}
            </Button>
          </>
        }
      >
        {formError && <ErrorBanner>{formError}</ErrorBanner>}
        {archivedBanner}
        {nameField}
        {numberFields}
        {after !== null && opened && after !== opened.phone && <NumberStopsLine member={opened} after={after} />}
        {passField}
        {moreFields}
        {editing.archived && (
          <p style={{ margin: `${space.lg}px 0 0`, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
            This member is archived. Saving here won’t change that. To bring them back, tap “Restore member” on their page.
          </p>
        )}
      </Sheet>
    );
  }

  // ------------------------------------------------------------------ a new person: the steps (R-978 redesign)
  const phoneShown = (() => {
    const p = normalizePhone(form.dialCode, form.phone);
    return p ? formatPhone(p.e164) : form.phone.trim() ? `${form.dialCode} ${form.phone.trim()}` : '';
  })();
  const planLine = locked
    ? t(locked.paid ? 'Plan and payment as they paid online' : 'The person chose this plan online, and you cannot change it here.')
    : pass
      ? t('Comes with a pass: {company}', { company: normalizePassCompany(passCompany) ?? '—' })
      : withSale && sale.plan
        ? t('{plan}, from {day}', { plan: sale.plan.name, day: formatDay(sale.startsOn) })
        : withSale
          ? null // R-1097: no plan picked yet (not "No plan now", which the desk chooses).
          : t(ONE_FORM_WORDS.noPlan);
  const paidP = withSale ? (sale.collectP ?? 0) : 0;
  const payLine = !withSale
    ? null
    : paidP > 0
      ? t('{amount} by {method}', { amount: formatINR(paidP), method: methodLabel(sale.method) }) +
        (sale.balanceP !== null && sale.balanceP > 0 ? `, ${t('{due} still due', { due: formatINR(sale.balanceP) })}` : '')
      : t('Nothing paid now');
  const items: StepItem[] = [
    { key: 'number', summary: phoneShown || null },
    { key: 'name', summary: form.fullName.trim() || null },
    { key: 'plan', summary: planLine },
    { key: 'payment', summary: payLine, skipped: !withSale },
    { key: 'check', summary: null },
  ];
  const shown = items.filter((it) => !it.skipped);
  const stepNo = shown.findIndex((it) => it.key === step) + 1;
  const prev = prevStep(step);
  const next = step === 'check' ? null : nextStep(step);
  const total = withSale && sale.totalP !== null ? formatINR(sale.totalP) : '—';
  // R-995 item 2 (board "dup"): while the same-number question is open it is the whole step: no bill, footer only Cancel.
  const asking = step === 'number' && ask?.answer === 'open';
  const askProps = ask
    ? {
        member: ask.member,
        answer: ask.answer,
        coversUntil: memberViews.find((v) => v.member.id === ask.member.id)?.coversUntil ?? null,
        onSame: () => {
          setLinked(ask.member);
          setAsk(null);
        },
        onOther: () => {
          setAsk({ ...ask, answer: 'no' });
          requestAnimationFrame(() => document.querySelector<HTMLElement>('input[inputmode="tel"]')?.focus());
        },
      }
    : null;
  const bill = asking ? null : (
    <JourneyBill
      name={form.fullName}
      phone={phoneShown}
      sale={sale}
      withSale={withSale}
      money={billMoneyFor(step, { withSale, planPicked: Boolean(sale.plan) })}
      note={locked ? t(locked.paid ? 'Paid online. The plan and the amount are as they paid.' : 'The person chose this plan online, and you cannot change it here.') : pass || noPlan ? t('No plan now, so nothing to pay.') : null}
    />
  );

  const notes = (
    <>
      {/* R-1183: the same person waits on this device, refused. Above every step, so also before the money. */}
      <RefusedMemberNote phone={normalizePhone(form.dialCode, form.phone)?.e164 ?? null} style={{ marginBottom: space.md }} />
      {/* R-1183: a payment or plan of the member this form is linked to is not saved: said before the plan and the money. */}
      {linked && <HeldMoneyLine memberId={linked.id} style={{ marginBottom: space.md }} />}
      {formError && <ErrorBanner>{formError}</ErrorBanner>}
    </>
  );

  return (
    <Sheet
      title={mode === 'request' ? formTitle(mode, form.fullName) : t(formTitle(mode))}
      onClose={closeAsk.leave}
      ask={closeAsk.ask}
      wide
      steps
      footer={
        addedNoPhoto ? (
          <Button onClick={close} data-testid="member-form-photo-done">{pageNext ? t('Open their page') : FORM_PHOTO_WORDS.done}</Button>
        ) : asking ? (
          <Button variant="ghost" onClick={closeAsk.leave} data-testid="member-form-close">
            {t('Cancel')}
          </Button>
        ) : (
          <>
            {oneForm?.footerLeft ? (
              <>
                {oneForm.footerLeft}
                <span style={{ flex: 1 }} />
              </>
            ) : null}
            {/* R-995 nit (board): a request's footer is Decline and the main button; the step bar goes back. */}
            {/* R-1189: "Cancel" stands on the step that opened first, as it did on the number. */}
            {mode === 'request' && oneForm?.footerLeft ? null : prev && step !== firstShown ? (
              <Button variant="ghost" onClick={() => go(prev)} data-testid="r978-back">
                {t('Back')}
              </Button>
            ) : (
              <Button variant="ghost" onClick={closeAsk.leave} data-testid="member-form-close">
                {t(oneForm?.closeWords ?? 'Cancel')}
              </Button>
            )}
            {next ? (
              <Button onClick={() => nextFrom(step)} data-testid="r978-next">
                {t('Next: {step}', { step: t(STEP_LABEL[next]) })}
              </Button>
            ) : (
              <Button onClick={save} disabled={saving} needsInternet={Boolean(locked)} data-testid="member-form-save">
                {saving ? t('Saving…') : sale.warned && withSale ? t('Yes, save') : mainWords}
              </Button>
            )}
          </>
        )
      }
    >
      {/* R-1210: the member is saved and one thing is not (a detail, the photo, or the plan waits): only the line that says it. Words
          typed in an open box here would be lost. */}
      {addedNoPhoto ? (
        <div>{notes}</div>
      ) : (
      <div style={{ display: 'grid', gap: space.lg, gridTemplateColumns: compact ? 'minmax(0, 1fr)' : '190px minmax(0, 1fr) 240px', alignItems: 'start' }}>
        <StepNav items={items} current={step} reached={reached} compact={compact} onPick={go} />
        <div data-testid={`r978-step-body-${step}`} style={{ minWidth: 0 }}>
          {notes}
          {withSale && sale.problem && sale.problem.field === 'plan' && <ErrorBanner>{sale.problem.message}</ErrorBanner>}
          {withSale && sale.warned && <ErrorBanner>{sale.warned}</ErrorBanner>}

          {/* R-1189: who asked, on the step that opened first. */}
          {step === firstShown && !asking && oneForm?.intro ? (
            <p data-testid="r1189-who-asked" style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary, overflowWrap: 'anywhere' }}>{oneForm.intro}</p>
          ) : null}
          {step === 'number' && asking && askProps && <SameNumberAsk {...askProps} />}
          {step === 'number' && !asking && (
            <>
              <StepHead n={stepNo} total={shown.length} title={t('What is their mobile number?')} line={t('We use it to find them, and to send WhatsApp messages.')} />
              {/* R-916 G5 feel review: one note at a time; the same-name question comes first. */}
              {sameName && (
                <div role="note" style={{ ...noteBox, marginTop: 0, marginBottom: space.md }}>
                  <strong>{t('Someone named {name} is already on your list.', { name: sameName.fullName ?? '' })}</strong>
                  <span style={{ color: color.inkSecondary }}>
                    {t('Their number on your list is {phone}. If this is the same person, open their page instead of adding them again.', { phone: formatPhone(sameName.phone) })}
                  </span>
                  <Row gap={space.sm}>
                    <Button
                      data-testid="r916-form-open-page"
                      variant="ghost"
                      onClick={() => {
                        onClose();
                        navigate(`/members/${sameName.id}`);
                      }}
                    >
                      {t('Open their page')}
                    </Button>
                    <Button data-testid="r916-form-add-new" variant="ghost" onClick={() => setSameNameOk(true)}>
                      {t('Add as a new person')}
                    </Button>
                  </Row>
                </div>
              )}
              {fromApp && !sameName && (
                <div role="note" style={{ ...noteBox, marginTop: 0, marginBottom: space.md, background: color.accentSoft }}>
                  {t('{name} joined in the MettleUp app but has not confirmed their mobile number. Ask them for their number and type it here. When you save, they show as one person in your member list.', { name: fromApp.fullName ?? '' })}
                </div>
              )}
              {numberFields}
              {archivedBanner}
              {askProps && <SameNumberAsk {...askProps} />}
              {linked && !savedMember && (
                <div role="note" data-testid="r978-linked" style={{ ...noteBox, background: color.accentSoft }}>
                  {broughtBack === linked.id && <span>{t(ONE_FORM_WORDS.broughtBack, { name: linked.fullName })}</span>}
                  <span>{t(ONE_FORM_WORDS.linked, { name: linked.fullName })}</span>
                </div>
              )}
            </>
          )}

          {step === 'name' && (
            <>
              <StepHead n={stepNo} total={shown.length} title={t('What is their name?')} line={t('As it should show on the list and the receipt.')} />
              {nameField}
              {photoField}
              <DayField label={t('Joining date')} value={form.joinedOn} onChange={set('joinedOn')} error={errorFor('joinedOn')} />
            </>
          )}

          {step === 'plan' && (
            <>
              <StepHead n={stepNo} total={shown.length} title={t('Which plan do they want?')} line={locked ? null : t('Tap one.')} />
              {locked ? (
                locked.summary
              ) : pass ? null : sale.plans.length === 0 ? (
                <div style={{ marginTop: space.md, ...hintLine }}>{t(noPlansWords(sale.role))}</div>
              ) : noPlan ? (
                <div style={{ ...noteBox, marginTop: 0 }}>
                  <span>{t(ONE_FORM_WORDS.noPlanLine)}</span>
                  <div>
                    <Button variant="ghost" onClick={() => setNoPlan(false)} data-testid="r978-pick-plan">
                      {t(ONE_FORM_WORDS.pickPlan)}
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <SalePlanFields sale={sale} tiles />
                  <div style={{ marginTop: space.sm }}>
                    <Button variant="quiet" onClick={() => setNoPlan(true)} data-testid="r978-no-plan">
                      {t(ONE_FORM_WORDS.noPlan)}
                    </Button>
                  </div>
                </>
              )}
              {/* R-978 parity (row 9): "Comes with a pass" on every way in, requests too: a pass takes the place of a plan. */}
              {!locked && passField}
            </>
          )}

          {step === 'payment' && withSale && (
            <>
              <StepHead n={stepNo} total={shown.length} title={t('How much did they pay now?')} line={null} />
              {/* R-1189: a request can open here; on a phone the list of steps does not show, so the plan is named. */}
              {compact && planLine ? (
                <p data-testid="sale-plan-line" style={{ margin: `-${space.sm}px 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>
                  {planLine}
                </p>
              ) : null}
              <p style={{ margin: `-${space.sm}px 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
                {t('Total to pay is')} <strong data-testid="sale-total" style={{ color: color.ink }}>{total}</strong>
              </p>
              {compact && <div style={{ marginBottom: space.md }}>{bill}</div>}
              <SalePaymentFields sale={sale} memberId={savedMember?.id ?? linked?.id} memberName={form.fullName} phone={null} appUser={appUser} stepped />
            </>
          )}

          {step === 'check' && (
            <>
              <StepHead n={stepNo} total={shown.length} title={t('Check and save')} line={t('Tap Change to fix anything.')} />
              <div style={{ border: `1px solid ${color.border}`, borderRadius: 14, overflow: 'hidden' }}>
                <CheckRow testId="r978-check-number" label={t('Number')} value={phoneShown || '—'} onChange={() => go('number')} />
                <CheckRow testId="r978-check-name" label={t('Name')} value={form.fullName.trim() || '—'} onChange={() => go('name')} />
                <CheckRow testId="r978-check-plan" label={t('Plan')} value={planLine ?? '—'} onChange={() => go('plan')} />
                {withSale && payLine ? <CheckRow testId="r978-check-payment" label={t('Payment')} value={payLine} onChange={() => go('payment')} /> : null}
              </div>
              <button type="button" data-testid="r978-more-details" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)} style={moreButton}>
                <span style={{ flex: 1 }}>
                  <strong style={{ display: 'block', fontSize: 15 }}>{t('More details (optional)')}</strong>
                  <small style={{ display: 'block', fontSize: 12, color: color.inkSecondary }}>{t(ONE_FORM_WORDS.moreHint)}</small>
                </span>
                <span aria-hidden="true">{moreOpen ? '−' : '+'}</span>
              </button>
              {moreOpen && <div style={{ marginTop: space.md }}>{moreFields}</div>}
            </>
          )}
        </div>
        {!compact && bill}
      </div>
      )}
    </Sheet>
  );
}

const hintLine: React.CSSProperties = { fontFamily: font.body, fontSize: 13, color: color.inkSecondary, overflowWrap: 'anywhere' };
const noteBox: React.CSSProperties = { border: `1px solid ${color.border}`, background: color.surfaceSunken, borderRadius: 14, padding: `${space.md}px ${space.lg}px`, marginTop: space.md, fontFamily: font.body, fontSize: 14, lineHeight: '21px', color: color.ink, display: 'grid', gap: space.sm, overflowWrap: 'anywhere' };
const moreButton: React.CSSProperties = { width: '100%', display: 'flex', alignItems: 'center', gap: space.md, marginTop: space.lg, padding: `${space.md}px ${space.lg}px`, minHeight: 56, borderRadius: 14, background: color.surfaceSunken, border: `1px dashed ${color.border}`, color: color.ink, fontFamily: font.body, textAlign: 'left', cursor: 'pointer' };

/**
 * R-978 G2 item 6: the number typed belongs to someone on the list with another name (an archived member, or one
 * added after the request was sent). Yes = the plan goes on that member (no second member, nothing of theirs is
 * renamed). No = ask for the person's own number (two members on one number is a later step).
 */
function SameNumberAsk({ member, answer, coversUntil, onSame, onOther }: { member: Member; answer: 'open' | 'no'; coversUntil: string | null; onSame: () => void; onOther: () => void }) {
  const first = firstName(member.fullName);
  // R-995 owner decision 12 Dec: "Yes, this is {first}" asks once more; only "Add plan to {first}" links. "Go back"
  // returns to the question with nothing changed.
  const [confirming, setConfirming] = useState(false);
  if (answer === 'open' && confirming) {
    return (
      <div role="alertdialog" aria-labelledby="r995-same-confirm-title" data-testid="r995-same-confirm" style={{ display: 'grid', gap: space.md }}>
        <h3 id="r995-same-confirm-title" style={{ margin: 0, fontFamily: font.display, fontSize: 20, fontWeight: 700, color: color.ink }}>
          {t(ONE_FORM_WORDS.confirmTitle, { name: first })}
        </h3>
        <div style={{ ...noteBox, marginTop: 0, display: 'flex', alignItems: 'center', gap: space.md }}>
          <MemberAvatar memberId={member.id} name={member.fullName} size={44} />
          <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
            <strong style={{ fontFamily: font.body, fontSize: 16, color: color.ink, overflowWrap: 'anywhere' }}>{member.fullName}</strong>
            <span style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>{maskPhone(member.phone)}</span>
          </div>
        </div>
        <span style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
          {t(ONE_FORM_WORDS.confirmBody, { name: member.fullName, phone: maskPhone(member.phone) })}
        </span>
        <div style={{ display: 'grid', gap: space.sm }}>
          <Button full onClick={onSame} data-testid="r995-same-confirm-yes">
            {t(ONE_FORM_WORDS.confirmYes, { name: first })}
          </Button>
          <Button variant="ghost" full onClick={() => setConfirming(false)} data-testid="r995-same-confirm-back">
            {t(ONE_FORM_WORDS.confirmBack)}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div role="alert" data-testid="r978-same-number" style={{ display: 'grid', gap: space.md }}>
      <h3 style={{ margin: 0, fontFamily: font.display, fontSize: 20, fontWeight: 700, color: color.ink }}>{t(ONE_FORM_WORDS.onList)}</h3>
      <span style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
        {t(member.archived ? ONE_FORM_WORDS.belongsArchived : ONE_FORM_WORDS.belongs, { phone: formatPhone(member.phone), name: member.fullName })}
        {answer === 'open' ? ` ${t(ONE_FORM_WORDS.samePerson, { name: first })}` : ''}
      </span>
      <div style={{ ...noteBox, marginTop: 0, display: 'flex', alignItems: 'center', gap: space.md }}>
        <MemberAvatar memberId={member.id} name={member.fullName} size={52} />
        <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
          <strong style={{ fontFamily: font.body, fontSize: 17, color: color.ink, overflowWrap: 'anywhere' }}>{member.fullName}</strong>
          <span style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>{formatPhone(member.phone)}</span>
          <span>
            {member.archived ? (
              <Pill tone="muted">Archived</Pill>
            ) : coversUntil ? (
              <Pill tone="good">{t(ONE_FORM_WORDS.activeTill, { day: formatDay(coversUntil) })}</Pill>
            ) : null}
          </span>
        </div>
      </div>
      {answer === 'no' ? (
        <span style={{ fontFamily: font.body, fontSize: 14, color: color.ink }}>{t(ONE_FORM_WORDS.ownNumber)}</span>
      ) : (
        <div style={{ display: 'grid', gap: space.sm }}>
          <Button full onClick={() => setConfirming(true)} data-testid="r978-same-yes">
            {t(ONE_FORM_WORDS.yesSame, { name: first })}
          </Button>
          <Button variant="ghost" full onClick={onOther} data-testid="r978-same-no">
            {t(ONE_FORM_WORDS.noOther)}
          </Button>
        </div>
      )}
    </div>
  );
}

const NEW_BATCH = '\u0000new';
const NONE = '\u0000none';

/**
 * The member's batch: "+ New batch" which opens a text box (first, R-1395: at the end it stood outside a phone's
 * screen in a gym with many batches), chips of the batches already in use (most used first), and "None". A gym with no batches yet gets the text box alone. On a
 * phone the chips are one row that scrolls sideways, so the form grows by one line, not a grid.
 */
function BatchField({
  value,
  onChange,
  batches,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  batches: BatchCount[];
  error: string | null;
}) {
  const key = batchKey(value);
  // Typing a new name: held as its own mode so the text box stays open while the name is blank.
  const [typing, setTyping] = useState(() => key !== null && !batches.some((b) => b.key === key));

  if (batches.length === 0) {
    return (
      <TextField
        label={t('Batch (optional)')}
        value={value}
        onChange={onChange}
        error={error}
        placeholder="Morning 6-8"
        hint={t('The time they train. Next time, you can pick it with one tap.')}
      />
    );
  }

  const picked = typing ? NEW_BATCH : key ?? NONE;
  return (
    // `width: 0` + `minWidth: 100%`: the one-line chip row must not count toward the sheet's own
    // width. The sheet sizes itself to its content on a phone, so a row of five chips made the
    // whole form 570px wide on a 375px screen; this way the row fills the form and scrolls.
    <div style={{ marginTop: space.md, width: 0, minWidth: '100%' }}>
      <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>
        {t('Batch (optional)')}
      </div>
      <ChipToggle
        label={t('Batch')}
        value={picked}
        onChange={(v) => {
          if (v === NEW_BATCH) {
            setTyping(true);
            onChange('');
          } else {
            setTyping(false);
            onChange(v === NONE ? '' : (batches.find((b) => b.key === v)?.name ?? ''));
          }
        }}
        options={[
          { value: NEW_BATCH, label: t('+ New batch') },
          ...batches.map((b) => ({ value: b.key, label: b.name, count: b.countN })),
          { value: NONE, label: t('None') },
        ]}
      />
      {typing ? (
        <TextField
          label={t('New batch name')}
          value={value}
          onChange={onChange}
          error={error}
          autoFocus
          placeholder="Evening 6-9"
          hint={t('Up to {max} letters.', { max: BATCH_MAX })}
        />
      ) : (
        error && (
          <div style={{ fontFamily: font.body, fontSize: 12, color: color.criticalText, marginTop: 5 }}>{error}</div>
        )
      )}
    </div>
  );
}

const OTHER_PASS = ' other';

/**
 * F123: "Comes with a pass". Ticked, the desk taps the company (FITPASS, cultpass, or one this gym
 * already uses) or types another. Such a member has no plan and no dues, and each visit counts for
 * that company on Visits -> Pass visits.
 */
function PassField({
  on,
  onToggle,
  company,
  onCompany,
  choices,
  error,
}: {
  on: boolean;
  onToggle: (v: boolean) => void;
  company: string;
  onCompany: (v: string) => void;
  choices: string[];
  error: string | null;
}) {
  const key = company.trim() ? passCompanyKey(company) : null;
  const [typing, setTyping] = useState(() => key !== null && !choices.some((c) => passCompanyKey(c) === key));
  const picked = typing ? OTHER_PASS : (choices.find((c) => passCompanyKey(c) === key) ?? '');
  return (
    <div style={{ width: 0, minWidth: '100%' }}>
      <CheckField
        checked={on}
        onChange={onToggle}
        hint={t('They pay a pass company, not your gym. No plan and no dues, and never on the renewal list. Each visit counts for the pass company.')}
      >
        {t('Comes with a pass (FITPASS, cultpass and others)')}
      </CheckField>
      {on && (
        <div style={{ marginTop: space.sm }}>
          <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>
            {t('Pass company')}
          </div>
          {/* A long company name must not make the form wider than the phone: the row takes the width of the form and scrolls. */}
          {/* R-1392: marked wrong, so a refused save finds it and brings it into view, as every other box. */}
          <div style={{ width: 0, minWidth: '100%', outline: 'none' }} data-testid="pass-company-chips" tabIndex={-1} aria-invalid={!typing && error ? true : undefined}>
          <ChipToggle
            label={t('Pass company')}
            value={picked}
            onChange={(v) => {
              if (v === OTHER_PASS) {
                setTyping(true);
                onCompany('');
              } else {
                setTyping(false);
                onCompany(v);
              }
            }}
            options={[...choices.map((c) => ({ value: c, label: c })), { value: OTHER_PASS, label: t('+ Other company') }]}
          />
          </div>
          {typing ? (
            <TextField
              label={t('Pass company name')}
              value={company}
              onChange={(v) => onCompany(v.slice(0, PASS_COMPANY_MAX))}
              error={error}
              autoFocus
              placeholder="Fitternity"
            />
          ) : (
            error && <div style={{ fontFamily: font.body, fontSize: 12, color: color.criticalText, marginTop: 5 }}>{error}</div>
          )}
        </div>
      )}
    </div>
  );
}
