/**
 * F314: the family discount on the Payment step of a sale. The desk taps the link and picks the family member from the
 * gym's own list; the gym's number is then filled in. The state is in `useSale` (SellMembershipSheet.tsx), the rules are
 * in logic/familyDiscount.ts. The panel never guesses who is family.
 */

import { useState } from 'react';

import { t } from '../../lang/lang';
import { formatDay } from '../../logic/dates';
import { familyCandidates, familyRateWords, familyStatus } from '../../logic/familyDiscount';
import { formatPhone } from '../../logic/members';
import { formatINR } from '../../logic/money';
import { useCrm } from '../../store';
import type { MemberView } from '../../types';
import { TextField, TOUCH, color, font, radius, space } from '../kit';
import { CheckRow } from './MemberSteps';
import type { Sale } from './SellMembershipSheet';

const linkButton: React.CSSProperties = { background: 'none', border: 0, padding: 0, minHeight: TOUCH, minWidth: 0, maxWidth: '100%', textAlign: 'left', overflowWrap: 'anywhere', color: color.accentBright, fontFamily: font.body, fontSize: 14, cursor: 'pointer', textDecoration: 'underline' };
/** Links that go on a new line on a phone: each is 44 px high already, so the lines need no gap of their own. */
export const linkRow: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: space.lg, rowGap: 0, minWidth: 0 };
const line: React.CSSProperties = { marginTop: space.xs, fontFamily: font.body, fontSize: 13, color: color.inkSecondary, overflowWrap: 'anywhere' };
const amber: React.CSSProperties = { ...line, color: color.warning };

/** The link in the row of links: one tap for the person of the previous sale, else it opens the search. */
export function FamilyLink({ sale, onSearch }: { sale: Sale; onSearch: () => void }) {
  const { familyRate, familyPrev } = sale;
  if (!sale.familyOffered || familyRate === null) return null;
  const rate = familyRateWords(familyRate);
  return (
    <button type="button" data-testid="sale-family" onClick={() => (familyPrev ? sale.pickFamily(familyPrev.member.id) : onSearch())} style={linkButton}>
      {familyPrev
        ? t('Family discount with {name} again ({rate})', { name: familyPrev.member.fullName, rate })
        : t('Family discount ({rate})', { rate })}
    </button>
  );
}

/** Under the row of links: why there is no link, the picked person, and the search. */
export function FamilyPick({ sale, searching, setSearching }: { sale: Sale; searching: boolean; setSearching: (open: boolean) => void }) {
  const { familyView } = sale;
  return (
    <>
      {sale.familyTooHigh && sale.familyRate !== null && (
        <div data-testid="family-too-high" style={amber}>
          {t('The family discount of {rate} is more than this plan’s price. You can type a lower discount yourself.', { rate: familyRateWords(sale.familyRate) })}
        </div>
      )}
      {sale.familyOn && (
        <div data-testid="family-picked" style={{ marginTop: space.md }}>
          <div style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, color: color.ink, overflowWrap: 'anywhere' }}>{familyWords(sale)}</div>
          {/* Two people can have one name: the number says which one was picked. */}
          {familyView?.member.phone && <div data-testid="family-picked-phone" style={line}>{formatPhone(familyView.member.phone)}</div>}
          {familyView && !sale.familyEmpty && !sale.familyZero && familyStatus(familyView).kind === 'none' && (
            <div style={amber}>{t('{name} has no plan now. To take the discount off, tap “Remove family discount”.', { name: familyView.member.fullName })}</div>
          )}
          {sale.familyEmpty && <div style={amber}>{t('There is no amount in the discount box, so no discount is given.')}</div>}
          {sale.familyZero && <div style={amber}>{t('This discount comes to ₹0, so no discount is given.')}</div>}
          <div style={linkRow}>
            <button type="button" data-testid="family-change-person" onClick={() => setSearching(true)} style={linkButton}>
              {t('Change person')}
            </button>
            <button
              type="button"
              data-testid="family-remove"
              onClick={() => {
                setSearching(false);
                sale.removeFamily();
              }}
              style={linkButton}
            >
              {t('Remove family discount')}
            </button>
          </div>
          <div data-testid="reason-private-line" style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
            Only your gym sees the reason. It is not printed on the receipt.
          </div>
        </div>
      )}
      {searching && (sale.familyOn || sale.familyOffered) && (
        <FamilySearch
          buyerId={sale.buyerId}
          added={sale.familyOn}
          onPick={(id) => {
            sale.pickFamily(id);
            setSearching(false);
          }}
          onClose={() => setSearching(false)}
        />
      )}
    </>
  );
}

function FamilySearch({ buyerId, added, onPick, onClose }: { buyerId: string | null; added: boolean; onPick: (id: string) => void; onClose: () => void }) {
  const { memberViews } = useCrm();
  const [query, setQuery] = useState('');
  const hits = familyCandidates(memberViews, buyerId, query);
  return (
    <div data-testid="family-search">
      <TextField
        label={t('Who from their family is on your list?')}
        value={query}
        onChange={setQuery}
        placeholder={t('Name or phone number')}
        autoFocus
      />
      {hits.length > 0 && !added && (
        <div data-testid="family-not-yet" style={{ ...line, color: color.warning }}>
          {t('No discount is added yet. Tap the person to add it.')}
        </div>
      )}
      {hits.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: space.sm, marginTop: space.sm }}>
          {hits.map((v) => (
            <button
              key={v.member.id}
              type="button"
              data-testid="family-hit"
              onClick={() => onPick(v.member.id)}
              style={{ appearance: 'none', width: '100%', minHeight: TOUCH, padding: '8px 12px', borderRadius: radius.md, border: `1px solid ${color.borderStrong}`, background: 'transparent', color: color.ink, fontFamily: font.body, textAlign: 'left', overflowWrap: 'anywhere', cursor: 'pointer' }}
            >
              <strong style={{ display: 'block', fontSize: 14 }}>{v.member.fullName}</strong>
              {v.member.phone && <small style={{ display: 'block', fontSize: 12, color: color.inkSecondary }}>{formatPhone(v.member.phone)}</small>}
              <small style={{ display: 'block', fontSize: 12, color: color.inkSecondary }}>{statusWords(v)}</small>
            </button>
          ))}
        </div>
      )}
      {query.trim().length >= 2 && hits.length === 0 && (
        <div role="status" style={line}>
          {added
            ? t('Nobody on your list matches. Check the spelling, or tap “Close search” to keep the person you picked.')
            : t('Nobody on your list matches. Check the spelling, or tap “Give a discount” to type a discount yourself.')}
        </div>
      )}
      <button type="button" data-testid="family-close-search" onClick={onClose} style={linkButton}>
        {t('Close search')}
      </button>
    </div>
  );
}

function statusWords(v: MemberView): string {
  const s = familyStatus(v);
  if (s.kind === 'till') return t('Plan till {day}', { day: formatDay(s.day) });
  if (s.kind === 'starts') return t('Plan starts {day}', { day: formatDay(s.day) });
  return t('No plan now');
}

/** "Family discount with Ravi Kumar"; without the name when he was removed from the records meanwhile. */
function familyWords(sale: Sale): string {
  return sale.familyView ? t('Family discount with {name}', { name: sale.familyView.member.fullName }) : t('Family discount');
}

/** "Check and save": the sum and the name, before the sale is saved. */
export function FamilyCheckRow({ sale, onChange }: { sale: Sale; onChange: () => void }) {
  if (!sale.familyOn || !sale.needsReason || sale.shownDiscountP === null) return null;
  const amount = formatINR(sale.shownDiscountP);
  return (
    <CheckRow
      testId="r978-check-discount"
      label={t('Discount')}
      value={sale.familyView ? t('{amount} · Family discount with {name}', { amount, name: sale.familyView.member.fullName }) : `${amount} · ${t('Family discount')}`}
      onChange={onChange}
    />
  );
}
