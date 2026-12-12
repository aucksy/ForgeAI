/**
 * R-1022 (ADM-2, 12 Dec 2026): ONE Gym details page (owner, 10 Dec 2026: "ONE gym details experience"). A list of
 * sections with a status pill each (Basics, Brand, Hours, Payments, Web page, Plans); each opens at /gym/<section>.
 * Basics is the old Settings > Gym details card; Payments holds the UPI ID, GSTIN, the new Join online switch and the
 * old Payments screen; Brand, Hours and Web page are the old screens shown here. Each section saves only its own
 * boxes. Design: docs/designs/R-1022.md (admin prototype v2, frames S1-S3).
 */
import { useEffect, useState } from 'react';

import { useAuth, useRole } from '../auth/AuthProvider';
import { BrandingScreen } from '../brand/BrandingScreen';
import { useBranches } from '../branches/context';
import { useWebPage } from '../gympage/pageState';
import { usePagesOpenState } from '../gympage/pagesOpen';
import { t } from '../lang/lang';
import { gymPhonePatch } from '../logic/deskPhone';
import { checkGymDetails } from '../logic/gst';
import { SETTING_LINES } from '../logic/settingLines';
import { cleanUpiId, gymFormKey, upiIdError } from '../logic/upiPay';
import { PaymentsScreen } from '../pay/PaymentsScreen';
import { forgetSelfJoin } from '../shop/selfJoinReady';
import { useShop } from '../shop/ShopProvider';
import { useCrm } from '../store';
import { GymPhoneFields, useGymPhoneDraft } from '../ui/GymPhoneFields';
import {
  Button,
  Card,
  CheckField,
  ErrorBanner,
  PageHeader,
  Pill,
  SectionTitle,
  TextField,
  Toast,
  color,
  font,
  radius,
  space,
  useIsCompact,
  type Tone,
} from '../ui/kit';
import { navigate } from '../ui/router';
import { GymTimingsScreen } from '../ui/screens/GymTimings';
import { WebPageScreen } from '../ui/screens/WebPage';
import { fetchJoinOnline, joinOnlineErrorWords, joinOnlineLine, saveJoinOnline, type JoinOnlineState } from './joinOnline';
import { gymSections, sectionToOpen, type GymSection, type SectionId } from './sections';

const PILL_TONE: Record<'done' | 'todo' | 'info', Tone> = { done: 'good', todo: 'warn', info: 'muted' };
const para = { margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary } as const;

export function GymDetailsScreen({ section }: { section?: string }) {
  const role = useRole();
  const { snapshot } = useCrm();
  const pagesOpenState = usePagesOpenState();
  const pagesOpen = pagesOpenState === true;
  const page = useWebPage();
  const compact = useIsCompact();
  const sections = gymSections({
    role,
    pagesOpen,
    gym: snapshot.gym,
    pagePublished: Boolean(page?.page?.published),
    plans: snapshot.plans.filter((p) => p.active).length,
  });
  const open = sectionToOpen(role, section, pagesOpen);
  // A typed /gym/web waits for the web page answer before it falls back (like the old /settings/web-page).
  if (section === 'web' && pagesOpenState === undefined) return null;

  return (
    <div style={{ display: compact ? 'block' : 'flex', gap: space.xl, alignItems: 'flex-start' }}>
      <SectionList sections={sections} open={open} compact={compact} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <SectionBody id={open} />
      </div>
    </div>
  );
}

function SectionList({ sections, open, compact }: { sections: GymSection[]; open: SectionId; compact: boolean }) {
  const { multi } = useBranches();
  return (
    <nav
      aria-label={t('Gym details')}
      style={{
        flex: 'none',
        width: compact ? 'auto' : 232,
        marginBottom: compact ? space.lg : 0,
        display: 'flex',
        flexDirection: compact ? 'row' : 'column',
        gap: 4,
        overflowX: compact ? 'auto' : undefined,
      }}
    >
      {compact ? null : (
        <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 700, color: color.inkSecondary, padding: '0 12px 8px' }}>
          {t(multi ? 'This branch’s details' : 'Gym details')}
        </div>
      )}
      {sections.map((s) => {
        const on = s.id === open;
        return (
          <a
            key={s.id}
            href={`#${s.path}`}
            aria-current={on ? 'page' : undefined}
            style={{
              minHeight: 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: space.sm,
              padding: '0 12px',
              borderRadius: radius.md,
              whiteSpace: 'nowrap',
              background: on ? color.surfaceSunken : 'transparent',
              color: on ? color.ink : color.inkSecondary,
              fontFamily: font.body,
              fontSize: 14,
              fontWeight: on ? 700 : 600,
              textDecoration: 'none',
            }}
          >
            <span>{t(s.label)}</span>
            {s.pill ? <Pill tone={PILL_TONE[s.pill.tone]}>{t(s.pill.text)}</Pill> : null}
          </a>
        );
      })}
    </nav>
  );
}

function SectionBody({ id }: { id: SectionId }) {
  switch (id) {
    case 'basics':
      return <BasicsSection />;
    case 'brand':
      return <BrandingScreen />;
    case 'hours':
      return <GymTimingsScreen />;
    case 'payments':
      return <PaymentsSection />;
    case 'web':
      return <WebPageScreen />;
    case 'plans':
      return <PlansSection />;
  }
}

function useFlash(): [string | null, (m: string) => void] {
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);
  return [toast, setToast];
}

/** Basics: name, phone (+ WhatsApp), address. Saves only these; another gym opened under it starts the boxes again. */
function BasicsSection() {
  const { snapshot, updateGym } = useCrm();
  const { gym } = snapshot;
  const { renameCloudGym } = useShop();
  const { multi } = useBranches();
  const pagesOpen = usePagesOpenState() === true;
  const [name, setName] = useState(gym.name);
  const [phoneDraft, setPhoneDraft] = useGymPhoneDraft(gym);
  const [address, setAddress] = useState(gym.address ?? '');
  const formKey = gymFormKey(gym);
  const [formFor, setFormFor] = useState(formKey);
  if (formFor !== formKey) {
    setFormFor(formKey);
    setName(gym.name);
    setPhoneDraft({ phone: gym.phone ?? '', whatsApp: false, touched: false });
    setAddress(gym.address ?? '');
  }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [toast, flash] = useFlash();

  const save = async () => {
    const problem = checkGymDetails({ name, gstin: '' });
    setNameError(problem?.field === 'name' ? problem.message : null);
    if (problem?.field === 'name') return;
    setSaving(true);
    setError(null);
    try {
      await updateGym({ name: name.trim(), ...gymPhonePatch(phoneDraft), address: address.trim() || null });
      // The app shows members the gym's name, so a rename goes to the cloud too.
      await renameCloudGym(name.trim());
      setPhoneDraft({ ...phoneDraft, touched: false });
      flash(t('Saved.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not save your gym details.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title={t(multi ? 'This branch’s details' : 'Gym details')} subtitle={t('Type each fact once. Members see the same details in the app, on receipts and on your web page.')} />
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {toast && <Toast message={toast} />}
      <Card style={{ marginBottom: space.lg }}>
        <SectionTitle>{t('Basics')}</SectionTitle>
        <TextField
          label={t(multi ? 'Branch name' : 'Gym name')}
          value={name}
          onChange={setName}
          error={nameError}
          hint={t(multi ? SETTING_LINES.branchName : SETTING_LINES.gymName)}
        />
        <GymPhoneFields
          draft={phoneDraft}
          onChange={setPhoneDraft}
          hint={t(pagesOpen ? SETTING_LINES.phone : SETTING_LINES.phoneNoPage)}
          switchLabel={t('This number is on WhatsApp')}
        />
        <TextField label={t('Address')} value={address} onChange={setAddress} multiline hint={t(pagesOpen ? SETTING_LINES.address : SETTING_LINES.addressNoPage)} />
        <div style={{ marginTop: space.lg }}>
          <Button onClick={save} disabled={saving} needsInternet>
            {saving ? t('Saving…') : t('Save details')}
          </Button>
        </div>
      </Card>
    </>
  );
}

/** Payments: the UPI ID and GSTIN (saved together), the Join online switch, then the old Payments screen. */
function PaymentsSection() {
  const [join, setJoin] = useState<JoinOnlineState | 'missing' | null>(null);
  const off = join !== null && join !== 'missing' && !join.joinOnline;
  return (
    <PaymentsScreen
      embedded
      joinOnlineOff={off}
      top={
        <>
          <MoneyDetailsCard />
          <JoinOnlineCard state={join} onState={setJoin} />
        </>
      }
    />
  );
}

function MoneyDetailsCard() {
  const { snapshot, updateGym } = useCrm();
  const { gym } = snapshot;
  const { multi } = useBranches();
  const [upiId, setUpiId] = useState(gym.upiId ?? '');
  const [gstin, setGstin] = useState(gym.gstin ?? '');
  const formKey = gymFormKey(gym);
  const [formFor, setFormFor] = useState(formKey);
  if (formFor !== formKey) {
    // UAT 5 Nov 2026 (money): another gym opened under this screen: never give it the old gym's UPI ID.
    setFormFor(formKey);
    setUpiId(gym.upiId ?? '');
    setGstin(gym.gstin ?? '');
  }
  const [upiError, setUpiError] = useState<string | null>(null);
  const [gstError, setGstError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, flash] = useFlash();

  const save = async () => {
    const problem = checkGymDetails({ name: gym.name || 'x', gstin });
    setGstError(problem?.field === 'gstin' ? problem.message : null);
    const upiProblem = upiIdError(upiId);
    setUpiError(upiProblem);
    if (problem?.field === 'gstin' || upiProblem) return;
    setSaving(true);
    setError(null);
    try {
      await updateGym({ upiId: cleanUpiId(upiId), gstin: gstin.trim().toUpperCase() || null });
      flash(t('Saved.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not save your gym details.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>{t('How members pay you')}</SectionTitle>
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {toast && <Toast message={toast} />}
      <TextField
        label={t('Gym UPI ID (optional)')}
        value={upiId}
        onChange={(v) => {
          setUpiId(v);
          setUpiError(null);
        }}
        placeholder="irontemple@okhdfc"
        error={upiError}
        hint={t(SETTING_LINES.upiId)}
      />
      <TextField
        label={t('GSTIN (optional)')}
        value={gstin}
        onChange={setGstin}
        error={gstError}
        hint={t(multi ? SETTING_LINES.gstinBranch : SETTING_LINES.gstin)}
      />
      <div style={{ marginTop: space.lg }}>
        <Button onClick={save} disabled={saving} needsInternet>
          {saving ? t('Saving…') : t('Save payment details')}
        </Button>
      </div>
    </Card>
  );
}

function JoinOnlineCard({ state, onState }: { state: JoinOnlineState | 'missing' | null; onState: (s: JoinOnlineState | 'missing' | null) => void }) {
  const { session } = useAuth();
  const key = session?.online ? session.ownerKey : null;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    if (!key) return;
    fetchJoinOnline(key).then(
      (s) => live && onState(s),
      (e) => {
        console.warn('[join online] could not read the switch', e instanceof Error ? e.message : e);
        if (live) onState(null);
      },
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!key) return null;
  if (state === 'missing') {
    return (
      <Card style={{ marginBottom: space.lg }}>
        <SectionTitle>{t('Join online')}</SectionTitle>
        <p style={para}>{t('The Join online switch is not ready yet. People can still ask to join, as now.')}</p>
      </Card>
    );
  }
  if (!state) return null;

  const change = async (on: boolean) => {
    setBusy(true);
    setProblem(null);
    try {
      await saveJoinOnline(key, on);
      onState({ ...state, joinOnline: on });
      // The share button, poster, join link and trial card ask again now.
      forgetSelfJoin();
    } catch (e) {
      console.warn('[join online] not saved', e instanceof Error ? e.message : e);
      setProblem(t(joinOnlineErrorWords(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>{t('Join online')}</SectionTitle>
      {problem ? <ErrorBanner>{problem}</ErrorBanner> : null}
      <CheckField checked={state.joinOnline} disabled={busy || !state.canEdit} onChange={(v) => void change(v)} hint={t(joinOnlineLine(state))}>
        {t('People can ask to join online')}
      </CheckField>
      <p style={{ ...para, fontSize: 13, marginTop: space.sm }}>
        {state.canEdit ? t('Your web page follows within a few minutes.') : t('Only the owner can change this.')}
      </p>
      {state.joinOnline && !state.blocked && !state.hasOnlinePlan ? (
        <div style={{ marginTop: space.md }}>
          <Button variant="ghost" onClick={() => navigate('/plans')}>
            {t('Open Plans')}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

function PlansSection() {
  const { snapshot } = useCrm();
  const n = snapshot.plans.filter((p) => p.active).length;
  return (
    <>
      <PageHeader title={t('Plans')} subtitle={t('The plans you sell. They show on your web page and when people join online.')} />
      <Card style={{ marginBottom: space.lg }}>
        <p style={para}>{n === 0 ? t('No plans yet. Add your first plan so members can join.') : n === 1 ? t('You sell 1 plan.') : t('You sell {n} plans.', { n })}</p>
        <div style={{ marginTop: space.lg }}>
          <Button onClick={() => navigate('/plans')}>{t('Open Plans')}</Button>
        </div>
      </Card>
    </>
  );
}
