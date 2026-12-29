/**
 * Settings → Branding (gym branding, Level 1): the gym's look inside the MettleUp member app.
 *
 * The owner uploads a logo and picks ONE colour (optionally a background tone and bold italic
 * headings); the shared palette engine builds everything else — shades, the words on the colour,
 * chart colours — checks every pair for readability, nudges a colour that would be hard to read,
 * and the phone beside the form shows the result live. Save sends it to the cloud
 * (owner_set_brand). New members get it straight after joining; members already in the gym once
 * their app has checked with the gym (on opening, and on coming back at most once an hour), the
 * next time they open or come back to the app, under the gym's logo and never mid-workout
 * (apps/mobile theme/gymTheme.ts). "Use MettleUp's look" clears it.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { brandReport, normalizeHex, suggestBrandColour, type BrandPalette, type GymBrand, type HeadingStyle, type LogoColour, type LogoSuggestion } from '@forgeai/theme';

import * as api from '../shop/api';
import { useBranches } from '../branches/context';
import { t } from '../lang/lang';
import { SETTING_LINES } from '../logic/settingLines';
import { JoinCodeCard } from '../shop/JoinCode';
import { useShop } from '../shop/ShopProvider';
import { useCrm } from '../store';
import { tickGetStarted } from '../ui/GetStartedCard';
import { AppReachLine } from '../ui/AppReachLine';
import { Button, Card, ErrorBanner, PageHeader, SectionTitle, Sheet, Toast, color, font, radius, space, useIsCompact } from '../ui/kit';
import { radioKeys } from '../ui/radioKeys';
import { navigate } from '../ui/router';
import { ownBrand } from '../logic/ownForms';
import { forgetTyped, useUnsavedWork } from '../ui/unsavedWork';
import { CLEAR_ARGS, LOGO_WORDS, brandErrorWords, logoSuggestionLines, draftChanged, draftFromBrand, hexError, previewPalette, shortcutColoursOf, type BrandDraft } from './brandLogic';
import { LogoError, prepareLogo, readLogoColours, readSavedLogoColours, uploadGymLogo, type LogoPrep } from './logoUpload';
import { gymLogos } from './GymLogo';
import { PhonePreview } from './PhonePreview';
import { ShortcutPreview } from './ShortcutPreview';

/**
 * What Save promises, exactly as the phone behaves (apps/mobile theme/gymTheme.ts): it checks
 * with the gym when the app opens, and when the member comes back to it at most once an hour; a
 * new look then shows the next time they open or come back to the app — never mid-workout.
 */
const savedWords = () =>
  'Saved. New members see it at once. Members who already joined see it on a later visit to the app. The app checks at most once an hour, and never in the middle of a workout.';

export function BrandingScreen() {
  const { cloud } = useShop();
  return (
    <>
      <PageHeader
        title="Branding"
        // Fresh eyes (14 Nov 2026): the logo also shows at the top of this admin app (R-495).
        subtitle="Your gym's logo and colours in the MettleUp app. Your logo also shows at the top of this admin app."
        actions={
          <Button variant="ghost" onClick={() => navigate('/settings')}>
            Back to Settings
          </Button>
        }
      />
      {cloud ? (
        <BrandingForm ownerKey={cloud.ownerKey} cloudGymId={cloud.gymId} gymName={cloud.name} />
      ) : (
        <JoinCodeCard title={t('Turn on the member app first')} />
      )}
    </>
  );
}

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; saved: GymBrand | null };

function BrandingForm({ ownerKey, cloudGymId, gymName }: { ownerKey: string; cloudGymId: string; gymName: string }) {
  const { handleError } = useShop();
  const gymId = useCrm().snapshot.gym.gymId;
  const compact = useIsCompact();
  const { multi } = useBranches();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [draft, setDraft] = useState<BrandDraft>(() => draftFromBrand(null));
  /** The form as earlier taps on Save sent it, when no answer came (R-1205): then Save can be tapped again. */
  const [tried, setTried] = useState<BrandDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  // R-160: the colours read from the logo (null: not read yet; 'reading'; 'failed').
  const [fromLogo, setFromLogo] = useState<LogoRead>(null);
  const closeClear = useCallback(() => setConfirmClear(false), []);
  const toastTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  const flash = (m: string) => {
    setToast(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  };

  // 7 Nov 2026: load the saved look ONCE per gym key. It used to reload (and wipe the owner's
  // unsaved logo and colour) each time the gym's data refreshed. Refs keep the latest helpers.
  const handleErrorRef = useRef(handleError);
  handleErrorRef.current = handleError;
  const gymIdRef = useRef(gymId);
  gymIdRef.current = gymId;
  const fetchBrand = useCallback(async () => {
    setLoad({ state: 'loading' });
    try {
      const g = await api.ownerGym(ownerKey);
      const saved = g.brand ?? null;
      if (saved) tickGetStarted(gymIdRef.current, 'brand');
      // R-495: the header's logo follows what the server says.
      gymLogos.set(cloudGymId, saved);
      setDraft(draftFromBrand(saved));
      setLoad({ state: 'ready', saved });
    } catch (e) {
      setLoad({ state: 'error', message: handleErrorRef.current(e) });
    }
  }, [ownerKey, cloudGymId]);

  useEffect(() => {
    void fetchBrand();
  }, [fetchBrand]);

  // The last palette that could be built: a half-typed code keeps the phone as it was.
  const live = useMemo(() => previewPalette(draft), [draft]);
  const lastGood = useRef<BrandPalette | null>(null);
  if (live) lastGood.current = live;
  const palette = live ?? lastGood.current ?? previewPalette(draftFromBrand(null))!;
  const report = useMemo(() => (live ? brandReport(live) : []), [live]);

  useUnsavedWork(load.state === 'ready' && (draftChanged(draft, load.saved) || tried.length > 0));

  if (load.state === 'loading') {
    return (
      <Card>
        <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
          Loading your gym’s look…
        </p>
      </Card>
    );
  }
  if (load.state === 'error') {
    return (
      <Card>
        <ErrorBanner>{load.message}</ErrorBanner>
        <Button variant="ghost" onClick={() => void fetchBrand()}>
          Try again
        </Button>
      </Card>
    );
  }

  const saved = load.saved;
  const changed = draftChanged(draft, saved) || tried.length > 0;
  const set = (patch: Partial<BrandDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const save = async () => {
    if (!live || saving) return;
    setSaving(true);
    setError(null);
    try {
      // Only what was changed here goes on top of the newest look (R-1205).
      const newest = (await api.ownerGym(ownerKey)).brand ?? null;
      setTried([...tried, draft]);
      const next = await api.setBrand(ownerKey, ownBrand(saved, draft, newest, tried));
      setTried([]);
      setLoad({ state: 'ready', saved: next });
      // R-495: the new logo shows in the header at once (no reload).
      gymLogos.set(cloudGymId, next);
      setDraft(draftFromBrand(next));
      tickGetStarted(gymId, 'brand');
      forgetTyped();
      flash(savedWords());
    } catch (e) {
      setError(brandErrorWords(e));
    } finally {
      setSaving(false);
    }
  };

  const clear = async () => {
    setConfirmClear(false);
    setSaving(true);
    setError(null);
    try {
      await api.setBrand(ownerKey, CLEAR_ARGS);
      setLoad({ state: 'ready', saved: null });
      gymLogos.set(cloudGymId, null);
      setDraft(draftFromBrand(null));
      setTried([]);
      flash('Back to MettleUp’s look.');
    } catch (e) {
      setError(brandErrorWords(e));
    } finally {
      setSaving(false);
    }
  };

  const preview = (
    <div style={{ display: 'grid', justifyItems: 'center', gap: space.md }}>
      <PhonePreview palette={palette} gymName={gymName} logoUrl={draft.logoUrl} heading={draft.heading} scale={compact ? 0.86 : 1} />
      <p style={{ margin: 0, maxWidth: 300, textAlign: 'center', fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
        This preview shows how your gym's colours look in the member app. The app shows your logo for a second when it opens. Then it shows these colours.
      </p>
    </div>
  );

  return (
    <>
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <AppReachLine margin={`0 0 ${space.lg}px`} />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: compact ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) 320px',
          gap: space.xl,
          alignItems: 'start',
        }}
      >
        <div style={{ display: 'grid', gap: space.lg, minWidth: 0 }}>
          {compact && preview}

          <LogoCard
            ownerKey={ownerKey}
            logoUrl={draft.logoUrl}
            gymName={gymName}
            gymColours={shortcutColoursOf(draft)}
            bg={palette.color.bg}
            disabled={saving}
            onBusy={setUploading}
            onLogo={(url) => {
              set({ logoUrl: url });
              if (!url) setFromLogo(null);
            }}
            onColours={setFromLogo}
          />

          <Card>
            <SectionTitle>Colour</SectionTitle>
            <LogoColourSuggestion
              read={fromLogo}
              logoUrl={draft.logoUrl}
              accent={normalizeHex(draft.accent)}
              onRead={setFromLogo}
              onUse={(hex) => set({ accent: hex })}
            />
            <ColourField
              label="Your brand colour"
              hint={t(SETTING_LINES.brandColour)}
              value={draft.accent}
              onChange={(v) => set({ accent: v })}
            />
            <div style={{ marginTop: space.lg }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: space.sm, minHeight: 44, cursor: 'pointer', fontFamily: font.body, fontSize: 14, color: color.ink }}>
                <input type="checkbox" checked={draft.useBg} onChange={(e) => set({ useBg: e.target.checked })} style={{ width: 20, height: 20, accentColor: color.accent }} />
                Use my own background tone
              </label>
              {draft.useBg && (
                <ColourField
                  label="Background tone"
                  hint={t(SETTING_LINES.brandBackground)}
                  value={draft.bg}
                  onChange={(v) => set({ bg: v })}
                />
              )}
            </div>
          </Card>

          <Card>
            <SectionTitle>Headings</SectionTitle>
            <div role="radiogroup" aria-label="Heading style" style={{ display: 'grid', gap: space.sm }}>
              {(
                [
                  ['normal', 'Normal', 'MettleUp’s own headings'],
                  ['bold-italic', 'Bold italic', 'Slanted headings, for a sporty look'],
                ] as [HeadingStyle, string, string][]
              ).map(([value, label, note]) => (
                <label
                  key={value}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: space.md,
                    minHeight: 48,
                    padding: `0 ${space.md}px`,
                    borderRadius: radius.md,
                    border: `1px solid ${draft.heading === value ? color.accent : color.border}`,
                    background: draft.heading === value ? color.accentSoft : 'transparent',
                    cursor: 'pointer',
                  }}
                >
                  <input type="radio" name="heading" checked={draft.heading === value} onChange={() => set({ heading: value })} style={{ width: 18, height: 18, accentColor: color.accent }} />
                  <span style={{ fontFamily: font.display, fontWeight: 700, fontSize: 15, color: color.ink, whiteSpace: 'nowrap', paddingRight: 2, fontStyle: value === 'bold-italic' ? 'italic' : undefined }}>{label}</span>
                  <span style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>{note}</span>
                </label>
              ))}
            </div>
          </Card>

          <Card>
            <SectionTitle>Easy to read?</SectionTitle>
            {live ? (
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: space.sm }}>
                {report.map((line) => {
                  const note = /lightened|darkened|lifted|instead/.test(line);
                  return (
                    <li key={line} style={{ display: 'flex', gap: space.sm, alignItems: 'flex-start', fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
                      <CheckMark kind={note ? 'note' : 'ok'} />
                      <span>{line}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkMuted }}>
                Finish typing the colour code to check it.
              </p>
            )}
            {live && live.nudges.some((n) => n.what === 'accent' || n.what === 'background') && (
              <p style={{ margin: `${space.md}px 0 0`, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
                Members see the changed colour, so it is easy to read. Save keeps the colour you picked.
              </p>
            )}
          </Card>

          {/* R-1207, line 13: each branch is its own gym with its own look. */}
          {multi && (
            <p data-testid="brand-branch-line" style={{ margin: 0, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
              {t('This look is for {branch} only. To change the look of another branch, first open that branch at the top of the screen.', { branch: gymName })}
            </p>
          )}
          <div style={{ display: 'flex', gap: space.sm, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button onClick={() => void save()} disabled={!live || !changed || saving || uploading}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
            {saved && (
              <Button variant="quiet" tone="danger" onClick={() => setConfirmClear(true)} disabled={saving || uploading}>
                Use MettleUp’s look
              </Button>
            )}
            {!changed && saved && (
              <span style={{ fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>
                Saved
                {saved.updatedAt ? ` · ${new Date(saved.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}
              </span>
            )}
          </div>
        </div>

        {!compact && <div style={{ position: 'sticky', top: space.xl }}>{preview}</div>}
      </div>

      {confirmClear && (
        <Sheet
          title="Go back to MettleUp’s look?"
          onClose={closeClear}
          footer={
            <>
              <Button variant="ghost" onClick={closeClear}>
                Keep my look
              </Button>
              <Button tone="danger" onClick={() => void clear()}>
                Use MettleUp’s look
              </Button>
            </>
          }
        >
          <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
            This removes your logo and colours from the member app. Members see MettleUp’s look on a later visit to the app, never in the middle of a workout.
          </p>
        </Sheet>
      )}
      {toast && <Toast message={toast} />}
    </>
  );
}

/** R-160: what the logo's colours look like to the form (null: not read). */
type LogoRead = null | 'reading' | 'failed' | { colours: LogoColour[]; suggestion: LogoSuggestion | null };

/**
 * R-160: the brand colour suggested from the logo (read on this computer, no AI). The owner takes
 * it with one press, picks another colour of the logo, or ignores it and picks their own below.
 */
function LogoColourSuggestion({
  read,
  logoUrl,
  accent,
  onRead,
  onUse,
}: {
  read: LogoRead;
  logoUrl: string | null;
  accent: string | null;
  onRead: (r: LogoRead) => void;
  onUse: (hex: string) => void;
}) {
  const note = (text: string) => (
    <p role="status" style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>
      {text}
    </p>
  );
  if (read === null) {
    if (!logoUrl) return null;
    return (
      <div style={{ marginBottom: space.md }}>
        <Button
          variant="ghost"
          onClick={() => {
            onRead('reading');
            void readSavedLogoColours(logoUrl).then((r) => onRead(r ?? 'failed'));
          }}
        >
          {LOGO_WORDS.suggestButton}
        </Button>
      </div>
    );
  }
  if (read === 'reading') return note(LOGO_WORDS.reading);
  if (read === 'failed') return note(LOGO_WORDS.failed);
  const s = read.suggestion;
  if (!s) return note(LOGO_WORDS.none);
  const inUse = accent === s.suggested;
  const others = read.colours.slice(1).map((c) => suggestBrandColour(c.hex));
  return (
    <div
      data-testid="logo-colour"
      style={{ marginBottom: space.lg, padding: space.md, borderRadius: radius.md, border: `1px solid ${color.border}`, background: color.surfaceSunken }}
    >
      <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: space.sm }}>{LOGO_WORDS.title}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: space.md, flexWrap: 'wrap' }}>
        <div
          aria-hidden
          style={{ width: 52, height: 44, borderRadius: radius.md, background: s.suggested, color: s.onColour, display: 'grid', placeItems: 'center', fontFamily: font.display, fontWeight: 800, fontSize: 16, border: `1px solid ${color.borderStrong}` }}
        >
          Aa
        </div>
        <span style={{ fontFamily: font.mono, fontSize: 15, color: color.ink }}>{s.suggested}</span>
        <Button variant={inUse ? 'quiet' : 'primary'} disabled={inUse} onClick={() => onUse(s.suggested)}>
          {inUse ? LOGO_WORDS.inUse : LOGO_WORDS.use}
        </Button>
      </div>
      <ul style={{ margin: `${space.sm}px 0 0`, padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
        {logoSuggestionLines(s).map((line) => (
          <li key={line.text} style={{ display: 'flex', gap: space.sm, alignItems: 'flex-start', fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
            <CheckMark kind={line.ok ? 'ok' : 'note'} />
            <span>{line.text}</span>
          </li>
        ))}
      </ul>
      <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>{LOGO_WORDS.afterSave}</p>
      {others.length > 0 && (
        <div style={{ marginTop: space.md }}>
          <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginBottom: 6 }}>{LOGO_WORDS.others}</div>
          <div style={{ display: 'flex', gap: space.sm, flexWrap: 'wrap' }}>
            {others.map((o) => (
              <button
                key={o.suggested}
                type="button"
                aria-label={`${LOGO_WORDS.use}: ${o.suggested}`}
                aria-pressed={accent === o.suggested}
                title={o.suggested}
                onClick={() => onUse(o.suggested)}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: radius.md,
                  background: o.suggested,
                  border: `2px solid ${accent === o.suggested ? color.ink : color.borderStrong}`,
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CheckMark({ kind }: { kind: 'ok' | 'note' }) {
  return (
    <svg aria-hidden width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={kind === 'ok' ? color.goodText : color.warning} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }}>
      {kind === 'ok' ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5v.01" /></>}
    </svg>
  );
}

function ColourField({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (v: string) => void }) {
  const err = hexError(value);
  const hex = normalizeHex(value);
  const id = label.replace(/\W+/g, '-').toLowerCase();
  return (
    <div style={{ marginTop: space.md }}>
      <label htmlFor={`${id}-hex`} style={{ display: 'block', fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>
        {label}
      </label>
      <div style={{ display: 'flex', gap: space.sm, alignItems: 'stretch' }}>
        <input
          type="color"
          aria-label={`${label}: picker`}
          value={(hex ?? '#000000').toLowerCase()}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          style={{ width: 52, minHeight: 44, padding: 2, border: `1px solid ${color.borderStrong}`, borderRadius: radius.md, background: color.surfaceSunken, cursor: 'pointer' }}
        />
        <input
          id={`${id}-hex`}
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          onBlur={() => hex && onChange(hex)}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={Boolean(err)}
          aria-describedby={`${id}-note`}
          style={{
            width: 132,
            minHeight: 44,
            padding: '10px 12px',
            background: color.surfaceSunken,
            border: `1px solid ${err ? color.critical : color.borderStrong}`,
            borderRadius: radius.md,
            color: color.ink,
            fontFamily: font.mono,
            fontSize: 15,
            letterSpacing: 0.5,
            outline: 'none',
          }}
        />
      </div>
      <div id={`${id}-note`} style={{ fontFamily: font.body, fontSize: 12, color: err ? color.criticalText : color.inkMuted, marginTop: 5 }}>
        {err ?? hint}
      </div>
    </div>
  );
}

/** R-573: the light screen the before/after choice shows each logo on, beside the app's own dark screen. */
const LIGHT_SWATCH = '#F1F2F4';

/** R-573: a picked logo whose plain background came off, waiting for the owner to pick before it uploads. */
interface LogoChoice {
  original: File;
  cleaned: File;
  originalUrl: string;
  cleanedUrl: string;
  background: LogoBackground;
  pick: 'clean' | 'original';
}

type LogoBackground = Extract<LogoPrep, { kind: 'cleaned' }>['background'];

const BACKGROUND_WORDS: Record<LogoBackground, string> = {
  white: 'white background',
  black: 'black background',
  coloured: 'coloured background',
};

function LogoCard({
  ownerKey,
  logoUrl,
  gymName,
  gymColours,
  bg,
  disabled,
  onBusy,
  onLogo,
  onColours,
}: {
  ownerKey: string;
  logoUrl: string | null;
  gymName: string;
  gymColours: readonly string[];
  bg: string;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onLogo: (url: string | null) => void;
  onColours: (read: LogoRead) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<null | 'checking' | 'uploading'>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // R-573: the before/after choice (null: none open), and what the logo now in the form is.
  const [choice, setChoice] = useState<LogoChoice | null>(null);
  const [used, setUsed] = useState<null | 'cleaned' | 'busy'>(null);
  const choiceRef = useRef<LogoChoice | null>(null);
  choiceRef.current = choice;
  const dropChoice = useCallback(() => {
    const c = choiceRef.current;
    if (c) {
      URL.revokeObjectURL(c.originalUrl);
      URL.revokeObjectURL(c.cleanedUrl);
    }
    setChoice(null);
  }, []);
  useEffect(() => dropChoice, [dropChoice]);

  const upload = async (file: File, kind: null | 'cleaned' | 'busy') => {
    setBusy('uploading');
    onBusy(true);
    setError(null);
    try {
      // R-160: the colours are read from the picture on this computer while it uploads.
      const [url, colours] = await Promise.all([uploadGymLogo(ownerKey, file), readLogoColours(file)]);
      onLogo(url);
      onColours(colours ?? 'failed');
      setUsed(kind);
      dropChoice();
    } catch (e) {
      setError(e instanceof LogoError ? e.message : 'The logo didn’t upload. Please try again.');
    } finally {
      setBusy(null);
      onBusy(false);
    }
  };

  const take = async (file: File | undefined) => {
    if (!file || busy) return;
    dropChoice();
    setError(null);
    setBusy('checking');
    onBusy(true);
    // R-573: a plain white or coloured background comes off on this computer; the owner sees both before upload.
    const prep = await prepareLogo(file);
    setBusy(null);
    onBusy(false);
    if (prep.kind === 'cleaned') {
      setChoice({
        original: file,
        cleaned: prep.cleaned,
        originalUrl: URL.createObjectURL(file),
        cleanedUrl: URL.createObjectURL(prep.cleaned),
        background: prep.background,
        pick: 'clean',
      });
      return;
    }
    await upload(file, prep.why === 'busy' ? 'busy' : null);
  };

  const working = busy !== null;
  const showTip = !choice && used !== 'cleaned';

  return (
    <div data-testid="logo-card">
    <Card>
      <SectionTitle>Logo</SectionTitle>
      <div style={{ display: 'flex', gap: space.lg, alignItems: 'center', flexWrap: 'wrap' }}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void take(e.dataTransfer.files?.[0]);
          }}
          style={{
            position: 'relative',
            width: 120,
            height: 120,
            borderRadius: radius.lg,
            background: bg,
            border: `1px solid ${color.border}`,
            display: 'grid',
            placeItems: 'center',
            outline: over ? `2px dashed ${color.accent}` : 'none',
            outlineOffset: 3,
          }}
        >
          {logoUrl ? (
            <img src={logoUrl} alt="Your logo" style={{ width: 96, height: 96, objectFit: 'contain' }} />
          ) : (
            <span style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, textAlign: 'center', padding: space.sm }}>
              No logo yet
            </span>
          )}
          {working && (
            <div role="status" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', borderRadius: radius.lg, background: 'rgba(7,8,12,0.72)', color: '#F4F4F5', fontFamily: font.body, fontSize: 13, fontWeight: 700, textAlign: 'center', padding: space.sm }}>
              {busy === 'checking' ? 'Checking your logo…' : 'Uploading…'}
            </div>
          )}
        </div>
        <div style={{ display: 'grid', gap: space.sm, flex: '1 1 200px', minWidth: 0 }}>
          <div style={{ display: 'flex', gap: space.sm, flexWrap: 'wrap' }}>
            <Button variant="ghost" disabled={working || disabled} onClick={() => fileRef.current?.click()}>
              {logoUrl ? 'Change logo' : 'Upload logo'}
            </Button>
            {logoUrl && (
              <Button
                variant="quiet"
                tone="danger"
                disabled={working || disabled}
                onClick={() => {
                  setUsed(null);
                  onLogo(null);
                }}
              >
                Remove logo
              </Button>
            )}
          </div>
          <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
            Use only a logo that your gym has the right to use. A square logo works best. If it sits on a plain white or coloured box, we take the box off for you. Members see your logo big when the app opens, and small at the top of each tab. You can also drag it onto the box.
          </div>
          {/* R-192 (30 Oct 2026) made this tip the only help; R-573 (15 Nov 2026) takes plain boxes off here, so the
              tip is for a photo or a pattern behind the logo, and it hides once the cleaned logo is in use. */}
          {showTip && (
            <div data-testid="logo-tip" style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, background: color.surfaceSunken, borderRadius: radius.md, padding: space.sm }}>
              <div style={{ fontWeight: 700, color: color.ink }}>
                {used === 'busy' ? 'Your logo has a photo or a pattern behind it.' : 'Is there a photo or a pattern behind your logo?'}
              </div>
              {used === 'busy'
                ? 'We can only take off a plain background, so we kept your logo as it is. It looks much better on the app’s dark screens without the background. You can remove it for free:'
                : 'We take off a plain background for you, but not a photo or a pattern. You can remove those for free:'}
              <ol style={{ margin: `${space.xs}px 0`, paddingLeft: 18 }}>
                <li>Open ChatGPT or Google Gemini on your phone or computer, and upload your logo.</li>
                <li>Type this: “Remove the background. Give me a PNG with a see-through background.”</li>
                <li>Download the new picture and upload it here.</li>
              </ol>
              If you see a grey and white checkerboard behind the logo, the background is still there. Try again, or try the other app.
            </div>
          )}
          {error && (
            <div role="alert" style={{ fontFamily: font.body, fontSize: 13, color: color.criticalText }}>
              {error}
            </div>
          )}
        </div>
      </div>
      {choice && (
        <LogoChoicePanel
          choice={choice}
          darkBg={bg}
          busy={working}
          onPick={(pick) => setChoice((c) => (c ? { ...c, pick } : c))}
          onUpload={() => void upload(choice.pick === 'clean' ? choice.cleaned : choice.original, choice.pick === 'clean' ? 'cleaned' : null)}
          onCancel={dropChoice}
        />
      )}
      {/* T74 (R-356): the logo as the round icon members can add to their phone's home screen. */}
      {logoUrl && !working && !choice && <ShortcutPreview logoUrl={logoUrl} gymName={gymName} gymColours={gymColours} />}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        hidden
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void take(file);
        }}
      />
    </Card>
    </div>
  );
}

/**
 * R-573: the logo with its plain background taken off next to the logo as it was, each on the app's dark screen
 * and on a light one. The cleaned logo is picked to start with; nothing uploads until "Upload this logo".
 */
function LogoChoicePanel({
  choice,
  darkBg,
  busy,
  onPick,
  onUpload,
  onCancel,
}: {
  choice: LogoChoice;
  darkBg: string;
  busy: boolean;
  onPick: (pick: LogoChoice['pick']) => void;
  onUpload: () => void;
  onCancel: () => void;
}) {
  const what = BACKGROUND_WORDS[choice.background];
  const options: { pick: LogoChoice['pick']; url: string; title: string; note: string }[] = [
    { pick: 'clean', url: choice.cleanedUrl, title: 'Without the background', note: 'Best for the app' },
    { pick: 'original', url: choice.originalUrl, title: 'Keep my logo as it is', note: `With its ${what}` },
  ];
  return (
    <div
      data-testid="logo-choice"
      style={{ marginTop: space.lg, padding: space.md, borderRadius: radius.md, border: `1px solid ${color.border}`, background: color.surfaceSunken, display: 'grid', gap: space.md }}
    >
      <div>
        <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.ink }}>We took the {what} off your logo.</div>
        <p style={{ margin: '4px 0 0', fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
          Your logo looks better on the app’s dark screens without a box around it. Pick the one you want, then tap “Upload this logo”.
        </p>
      </div>
      <div role="radiogroup" aria-label="Which logo to use" onKeyDown={radioKeys} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: space.sm }}>
        {options.map((o) => {
          const on = choice.pick === o.pick;
          return (
            <button
              key={o.pick}
              type="button"
              role="radio"
              aria-checked={on}
              data-pick={o.pick}
              disabled={busy}
              onClick={() => onPick(o.pick)}
              style={{
                display: 'grid',
                gap: space.sm,
                justifyItems: 'start',
                textAlign: 'left',
                padding: space.sm,
                borderRadius: radius.md,
                border: `2px solid ${on ? color.accent : color.border}`,
                background: on ? color.accentSoft : 'transparent',
                cursor: busy ? 'default' : 'pointer',
                minWidth: 0,
              }}
            >
              <div style={{ display: 'flex', gap: space.sm }}>
                {[
                  ['Dark screen', darkBg],
                  ['Light screen', LIGHT_SWATCH],
                ].map(([label, swatch]) => (
                  <div key={label} style={{ display: 'grid', gap: 3, justifyItems: 'center' }}>
                    <div style={{ width: 64, height: 64, borderRadius: radius.md, background: swatch, border: `1px solid ${color.border}`, display: 'grid', placeItems: 'center' }}>
                      <img src={o.url} alt="" style={{ width: 52, height: 52, objectFit: 'contain' }} />
                    </div>
                    <span aria-hidden style={{ fontFamily: font.body, fontSize: 11, color: color.inkMuted }}>
                      {label}
                    </span>
                  </div>
                ))}
              </div>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.ink }}>
                <span
                  aria-hidden
                  style={{ width: 16, height: 16, flexShrink: 0, borderRadius: '50%', border: `2px solid ${on ? color.accent : color.borderStrong}`, boxShadow: on ? `inset 0 0 0 3px ${color.surfaceSunken}` : undefined, background: on ? color.accent : 'transparent' }}
                />
                {o.title}
              </span>
              <span style={{ paddingLeft: 22, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>{o.note}</span>
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: space.sm, flexWrap: 'wrap' }}>
        <Button onClick={onUpload} disabled={busy}>
          {busy ? 'Uploading…' : 'Upload this logo'}
        </Button>
        <Button variant="quiet" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
