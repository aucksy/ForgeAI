/**
 * F470 brainstorm (lab branch only): 3 ways to order the same facts on the member's receipt.
 *  a  "Payment first": how much was paid, then what is due, then the plan.
 *  b  "Plan first": the plan and its two dates, then the money.
 *  c  "Bill": one table that adds up line by line, as a shop bill does.
 * Same paper, same ink, same words; only the order and the weight differ. Every meaning is in words and lines, never in
 * a colour, so a black and white print says the same.
 */
import { headerLogo, type LogoBrand } from '../brand/headerLogo';
import type { GymRecord } from '../data/adapter';
import { formatDay } from '../logic/dates';
import { formatINR } from '../logic/money';
import type { Paise } from '../logic/money';
import { isPtMembership, ptTotal } from '../logic/pt';
import { buildReceiptDoc, extensionWords, termAsSold, type ReceiptDoc as PrintedDoc } from '../logic/receiptDoc';
import type { Member, Membership, Payment } from '../types';

/** Today's receipt facts, plus the plan's facts one by one. */
type ReceiptDoc = PrintedDoc & { plan: ReceiptPlan | null; brand: LogoBrand | null };

/** F470: what the receipt says about the plan, as sold. */
interface ReceiptPlan {
  kind: 'plan' | 'pt';
  /** Null for an imported plan with no name. */
  name: string | null;
  from: string;
  to: string;
  extensions: string[];
  sessions: number | null;
  trainer: string | null;
  cancelled: boolean;
  /** The price before any discount. */
  priceP: Paise;
  priceLabel: string;
  discountP: Paise;
  joiningFeeP: Paise;
  totalP: Paise;
  /** Money on this plan from other receipts (0 when none). */
  otherPaidP: Paise;
}

function receiptPlanOf(m: Membership, balanceP: Paise, countedP: Paise): ReceiptPlan {
  const sold = termAsSold(m);
  const pt = isPtMembership(m);
  const name = m.planName.trim();
  const discountP = Math.max(0, m.listPriceP - m.priceP);
  const totalP = m.priceP + m.joiningFeeP;
  return {
    kind: pt ? 'pt' : 'plan',
    name: name && name !== 'Imported plan' ? name : null,
    from: formatDay(sold.startsOn),
    to: formatDay(sold.endsOn),
    extensions: sold.extensions.map(extensionWords),
    sessions: pt ? ptTotal(m) : null,
    trainer: m.trainer?.trim() || null,
    cancelled: m.cancelled,
    priceP: m.priceP + discountP,
    priceLabel: discountP > 0 && m.ownPrice ? 'Price before discount' : pt ? 'PT pack price' : 'Plan price',
    discountP,
    joiningFeeP: m.joiningFeeP,
    totalP,
    otherPaidP: Math.max(0, totalP - balanceP - countedP),
  };
}

export type Look = 'a' | 'b' | 'c';

export function lookFromAddress(): Look | null {
  const v = new URLSearchParams(window.location.search).get('look');
  return v === 'a' || v === 'b' || v === 'c' ? v : null;
}

const CSS = `
.rl { container-type: inline-size; color: #101014; font-size: 14px; line-height: 1.45; font-variant-numeric: tabular-nums; }
.rl-in { padding: 20px 16px 16px; }
.rl p, .rl h2, .rl h3, .rl dl, .rl dd { margin: 0; }
.rl * { overflow-wrap: anywhere; }
.rl-soft { color: #4A4F5C; }
.rl-num { white-space: nowrap; }
.rl-head { display: flex; gap: 12px; align-items: flex-start; padding-bottom: 14px; border-bottom: 2px solid #101014; }
.rl-gym { min-width: 0; flex: 1; }
.rl-gym h2 { font-size: 18px; line-height: 1.25; font-weight: 800; text-wrap: balance; }
.rl-gym p { font-size: 13px; color: #4A4F5C; white-space: pre-wrap; }
.rl-id { font-size: 13px; padding: 10px 0; border-bottom: 1px solid #D8DBE2; display: flex; justify-content: space-between; gap: 4px 16px; flex-wrap: wrap; }
.rl-id b { font-weight: 700; }
.rl-sec { margin-top: 20px; }
.rl-sec h3 { font-size: 15px; font-weight: 800; margin-bottom: 6px; }
.rl-rows { display: grid; }
.rl-rows > div { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; border-bottom: 1px solid #D8DBE2; }
.rl-rows dt { color: #4A4F5C; }
.rl-rows dd { text-align: right; font-weight: 600; }
.rl-rows > div.sum { border-top: 1px solid #101014; border-bottom-color: #101014; }
.rl-rows > div.sum dt, .rl-rows > div.last dt { color: #101014; font-weight: 700; }
.rl-rows > div.sum dd, .rl-rows > div.last dd { font-weight: 800; }
.rl-rows > div.last { border-bottom: 2px solid #101014; font-size: 16px; }
.rl-big { font-size: 34px; line-height: 1.15; font-weight: 800; letter-spacing: -0.02em; }
.rl-gone { text-decoration: line-through; text-decoration-thickness: 2px; }
.rl-due { margin-top: 14px; padding: 10px 14px; border: 2px solid #101014; border-radius: 6px; }
.rl-due strong { font-size: 17px; font-weight: 800; }
.rl-paid { margin-top: 14px; padding: 10px 14px; border: 1px solid #9AA0AC; border-radius: 6px; font-weight: 700; }
.rl-void { margin-bottom: 16px; padding: 10px 14px; border: 3px solid #C0392B; border-radius: 6px; color: #C0392B; }
.rl-void strong { display: block; font-size: 17px; font-weight: 800; }
.rl-dates { display: grid; grid-template-columns: 1fr 1fr; margin-top: 12px; border: 1px solid #101014; border-radius: 6px; }
.rl-dates > div { padding: 10px 14px; }
.rl-dates > div + div { border-left: 1px solid #101014; }
.rl-dates b { display: block; font-size: 18px; line-height: 1.25; font-weight: 800; }
.rl-cols { display: grid; gap: 0 32px; }
.rl-foot { margin-top: 24px; padding-top: 10px; border-top: 1px solid #D8DBE2; font-size: 12px; color: #4A4F5C; display: flex; justify-content: space-between; gap: 6px 16px; flex-wrap: wrap; }
.rl table { width: 100%; border-collapse: collapse; margin-top: 16px; }
.rl th { text-align: left; font-size: 13px; font-weight: 700; padding: 6px 0; border-bottom: 1px solid #101014; }
.rl td { padding: 8px 0; border-bottom: 1px solid #D8DBE2; vertical-align: top; }
.rl td + td, .rl th + th { text-align: right; padding-left: 16px; white-space: nowrap; font-weight: 600; }
.rl tr.sum td { border-top: 1px solid #101014; font-weight: 800; }
.rl tr.last td { border-top: 2px solid #101014; border-bottom: 2px solid #101014; font-size: 17px; font-weight: 800; }
@container (min-width: 560px) {
  .rl-in { padding: 32px; }
  .rl-gym h2 { font-size: 22px; }
  .rl-gym p { max-width: 420px; }
  .rl-big { font-size: 44px; }
  .rl-cols { grid-template-columns: 1fr 1fr; }
}
@media print { .rl-in { padding: 0 !important; } .rl-sec, .rl-due, .rl-paid, .rl-foot { break-inside: avoid; } }
`;

/** What the picture test hands over: rows as the panel keeps them, under this browser key. */
interface Case { gym: GymRecord; payment: Payment; member: Member; membership: Membership | null; memberPayments: Payment[]; today: string; brand: LogoBrand | null }

/** The page at ?look=a|b|c: one option, from the same buildReceiptDoc() the live receipt uses, on the same paper. */
export function ReceiptLookPage({ look }: { look: Look }) {
  const c = JSON.parse(localStorage.getItem('f470') ?? 'null') as Case | null;
  if (!c) return null;
  const doc = buildReceiptDoc(c);
  const plan = c.membership && doc.balanceP !== null ? receiptPlanOf(c.membership, doc.balanceP, doc.voided ? 0 : doc.amountP) : null;
  return (
    <main style={{ maxWidth: 720, margin: '0 auto', fontFamily: "'Manrope', system-ui, sans-serif" }}>
      <div className="print-sheet" style={{ borderRadius: 0 }}>
        <ReceiptLook look={look} doc={{ ...doc, plan, brand: c.brand }} />
      </div>
    </main>
  );
}

function LogoTile({ doc }: { doc: ReceiptDoc }) {
  const logo = headerLogo(doc.gymName, doc.brand);
  if (!logo) return null;
  return (
    <span data-testid="look-logo" style={{ flexShrink: 0, display: 'grid', placeItems: 'center', width: 56, height: 56, boxSizing: 'border-box', padding: 3, borderRadius: 6, background: logo.tile, border: '1px solid #D8DBE2' }}>
      <img src={logo.src} alt={logo.alt} style={{ display: 'block', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
    </span>
  );
}

function ReceiptLook({ look, doc }: { look: Look; doc: ReceiptDoc }) {
  return (
    <div className="rl print-exact" data-testid={`receipt-look-${look}`}>
      <style>{CSS}</style>
      <div className="rl-in">
        {doc.voided && (
          <div className="rl-void" role="alert">
            <strong>Cancelled: this receipt does not count</strong>
            {doc.voidReason && <span>Reason: {doc.voidReason}</span>}
          </div>
        )}
        <Head doc={doc} />
        {look === 'a' && <PaymentFirst doc={doc} />}
        {look === 'b' && <PlanFirst doc={doc} />}
        {look === 'c' && <Bill doc={doc} />}
        {doc.taxNote && <p className="rl-soft" style={{ marginTop: 8, fontSize: 13 }}>{doc.taxNote}</p>}
        <footer className="rl-foot">
          <span>
            {doc.taxInvoice ? `Computer-generated tax invoice. For ${doc.gymName}: ____________________ Authorised signatory` : 'Computer-generated receipt. Valid without a signature.'}
          </span>
          <span>Made with MettleUp</span>
        </footer>
      </div>
    </div>
  );
}

function Head({ doc }: { doc: ReceiptDoc }) {
  return (
    <>
      <header className="rl-head">
        <LogoTile doc={doc} />
        <div className="rl-gym">
          <h2>{doc.gymName}</h2>
          {doc.gymAddress && <p>{doc.gymAddress}</p>}
          {doc.gymPhone && <p>Phone: {doc.gymPhone}</p>}
          {doc.gstin && <p>GSTIN: {doc.gstin}</p>}
          {doc.taxInvoice && (
            <p>
              {doc.taxInvoice.placeOfSupply ? `Place of supply: ${doc.taxInvoice.placeOfSupply} · ` : ''}Reverse charge: {doc.taxInvoice.reverseCharge}
            </p>
          )}
        </div>
      </header>
      <div className="rl-id">
        <span>
          {doc.heading} <b>{doc.receiptNo}</b>
        </span>
        <span>{doc.paidOnLabel}</span>
      </div>
    </>
  );
}

const planName = (doc: ReceiptDoc) => doc.plan?.name ?? (doc.plan?.kind === 'pt' ? 'Personal training pack' : 'Membership');

/** The sum that explains the total. `paid`: also what was paid and what is left. */
function sumRows(doc: ReceiptDoc, paid: boolean): { k: string; label: string; amount: string; tone?: 'sum' | 'last' }[] {
  const p = doc.plan;
  if (!p) return [{ k: 'only', label: 'Payment received', amount: formatINR(doc.voided ? 0 : doc.amountP), tone: 'last' }];
  const rows: { k: string; label: string; amount: string; tone?: 'sum' | 'last' }[] = [];
  if (p.discountP > 0 || p.joiningFeeP > 0) {
    rows.push({ k: 'price', label: p.priceLabel, amount: formatINR(p.priceP) });
    if (p.discountP > 0) rows.push({ k: 'disc', label: 'Discount', amount: `− ${formatINR(p.discountP)}` });
    if (p.joiningFeeP > 0) rows.push({ k: 'fee', label: 'Joining fee (one time)', amount: `+ ${formatINR(p.joiningFeeP)}` });
  }
  rows.push({ k: 'total', label: p.kind === 'pt' ? 'PT pack total' : 'Plan total', amount: formatINR(p.totalP), tone: 'sum' });
  if (!paid) return rows;
  if (!doc.voided) rows.push({ k: 'this', label: 'Paid on this receipt', amount: formatINR(doc.amountP) });
  if (p.otherPaidP > 0) rows.push({ k: 'other', label: 'Paid on other receipts', amount: formatINR(p.otherPaidP) });
  rows.push({ k: 'due', label: `Still due on ${formatDay(doc.balanceAsOn)}`, amount: formatINR(doc.balanceP ?? 0), tone: 'last' });
  return rows;
}

function Rows({ rows }: { rows: { k: string; label: string; amount: React.ReactNode; tone?: 'sum' | 'last' }[] }) {
  return (
    <dl className="rl-rows">
      {rows.map((r) => (
        <div key={r.k} className={r.tone}>
          <dt>{r.label}</dt>
          <dd>{r.amount}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What is left to pay, or that nothing is. A cancelled receipt says neither here. */
function DueBox({ doc }: { doc: ReceiptDoc }) {
  if (doc.voided || doc.balanceP === null || doc.plan?.cancelled) return null;
  const what = doc.plan?.kind === 'pt' ? 'this PT pack' : 'this plan';
  if (doc.balanceP <= 0) return <p className="rl-paid">Paid in full. Nothing is due on {what}.</p>;
  return (
    <div className="rl-due">
      <strong>{formatINR(doc.balanceP)} is still due</strong>
      <p>{doc.payByLine ? `${doc.payByLine}.` : `Please pay it at the front desk.`}</p>
    </div>
  );
}

function planFacts(doc: ReceiptDoc, dates: boolean) {
  const p = doc.plan;
  if (!p) return [];
  return [
    { k: 'plan', label: p.kind === 'pt' ? 'PT pack name' : 'Plan name', amount: planName(doc) },
    ...(p.sessions ? [{ k: 'n', label: 'Sessions', amount: String(p.sessions) }] : []),
    ...(p.trainer ? [{ k: 'tr', label: 'Trainer', amount: p.trainer }] : []),
    ...(dates ? [{ k: 'from', label: 'Starts on', amount: p.from }, { k: 'to', label: 'Ends on', amount: p.to }] : []),
  ];
}

function PlanNotes({ doc }: { doc: ReceiptDoc }) {
  const p = doc.plan;
  const lines = [...(p?.extensions ?? []), ...(p?.cancelled ? ['This plan was cancelled.'] : [])];
  return (
    <>
      {lines.map((l) => (
        <p key={l} style={{ marginTop: 6, fontWeight: 600 }}>{l}</p>
      ))}
    </>
  );
}

function paymentFacts(doc: ReceiptDoc, o: { amount?: boolean } = {}) {
  return [
    ...(o.amount ? [{ k: 'amt', label: 'Amount', amount: <span className={doc.voided ? 'rl-gone' : undefined}>{formatINR(doc.amountP)}</span> }] : []),
    { k: 'on', label: 'Paid on', amount: doc.paidOnLabel },
    { k: 'by', label: 'Paid by', amount: doc.method },
    ...(doc.reference ? [{ k: 'ref', label: 'Payment reference', amount: doc.reference }] : []),
    ...(doc.collectedByName ? [{ k: 'who', label: 'Received by', amount: doc.collectedByName }] : []),
  ];
}

function memberFacts(doc: ReceiptDoc) {
  return [
    { k: 'name', label: 'Member name', amount: doc.memberName },
    ...(doc.memberPhone ? [{ k: 'ph', label: 'Mobile', amount: <span className="rl-num">{doc.memberPhone}</span> }] : []),
  ];
}

function PaymentFirst({ doc }: { doc: ReceiptDoc }) {
  return (
    <>
      <div className="rl-sec">
        <p className={`rl-big${doc.voided ? ' rl-gone' : ''}`}>{formatINR(doc.amountP)}</p>
        <p style={{ fontSize: 16, fontWeight: 700 }}>
          {doc.voided ? 'Was received from' : 'Received from'} {doc.memberName}
        </p>
        <p>
          {doc.paidOnLabel}, by {doc.method}
          {doc.collectedByName ? `. Received by ${doc.collectedByName}.` : '.'}
        </p>
        <p className="rl-soft" style={{ fontSize: 13 }}>{doc.amountWords}</p>
      </div>
      <DueBox doc={doc} />
      <div className="rl-cols">
        {doc.plan && (
          <section className="rl-sec">
            <h3>{doc.plan.kind === 'pt' ? 'PT pack details' : 'Plan details'}</h3>
            <Rows rows={planFacts(doc, true)} />
            <PlanNotes doc={doc} />
          </section>
        )}
        <section className="rl-sec">
          <h3>{doc.plan ? 'How the total is made' : 'Payment'}</h3>
          <Rows rows={sumRows(doc, true)} />
        </section>
      </div>
      {(doc.reference || doc.memberPhone) && (
        <p className="rl-soft" style={{ marginTop: 14, fontSize: 13 }}>
          {[doc.memberPhone && `Member’s mobile: ${doc.memberPhone}`, doc.reference && `Payment reference: ${doc.reference}`].filter(Boolean).join(' · ')}
        </p>
      )}
    </>
  );
}

function PlanFirst({ doc }: { doc: ReceiptDoc }) {
  const p = doc.plan;
  return (
    <>
      <div className="rl-sec">
        <p>{doc.memberName}{doc.memberPhone ? <span className="rl-soft"> · <span className="rl-num">{doc.memberPhone}</span></span> : null}</p>
        <p style={{ fontSize: 24, lineHeight: 1.25, fontWeight: 800 }}>{p ? planName(doc) : 'Payment received'}</p>
        {p && (p.sessions || p.trainer) && <p>{[p.sessions && `${p.sessions} sessions`, p.trainer && `Trainer: ${p.trainer}`].filter(Boolean).join(' · ')}</p>}
        {p && (
          <div className="rl-dates">
            <div>Starts on<b>{p.from}</b></div>
            <div>Ends on<b>{p.to}</b></div>
          </div>
        )}
        <PlanNotes doc={doc} />
      </div>
      <div className="rl-cols">
        <section className="rl-sec">
          <h3>This payment</h3>
          <Rows rows={paymentFacts(doc, { amount: true })} />
          <p className="rl-soft" style={{ marginTop: 6, fontSize: 13 }}>{doc.amountWords}</p>
        </section>
        <section className="rl-sec">
          <h3>{p ? 'What the plan costs' : 'Total'}</h3>
          <Rows rows={sumRows(doc, true)} />
          {!doc.voided && doc.payByLine && <p style={{ marginTop: 6, fontWeight: 700 }}>{doc.payByLine}.</p>}
        </section>
      </div>
    </>
  );
}

function Bill({ doc }: { doc: ReceiptDoc }) {
  const p = doc.plan;
  const all = sumRows(doc, true);
  const first = p ? (all[0]!.k === 'total' ? { label: p.priceLabel, amount: formatINR(p.priceP) } : all[0]!) : null;
  const rest = p ? (all[0]!.k === 'total' ? all : all.slice(1)) : all;
  return (
    <>
      <div className="rl-cols">
        <section className="rl-sec">
          <h3>Received from</h3>
          <Rows rows={memberFacts(doc)} />
        </section>
        <section className="rl-sec">
          <h3>Payment</h3>
          <Rows rows={paymentFacts(doc)} />
        </section>
      </div>
      <table>
        <thead>
          <tr><th>Details</th><th>Amount</th></tr>
        </thead>
        <tbody>
          {p && first && (
            <tr>
              <td>
                <strong>{planName(doc)}</strong>
                <div>{p.from} to {p.to}</div>
                {(p.sessions || p.trainer) && <div className="rl-soft">{[p.sessions && `${p.sessions} sessions`, p.trainer && `Trainer: ${p.trainer}`].filter(Boolean).join(' · ')}</div>}
                <PlanNotes doc={doc} />
              </td>
              <td>{first.amount}</td>
            </tr>
          )}
          {rest.map((r) => (
            <tr key={r.k} className={r.tone}><td>{r.label}</td><td>{r.amount}</td></tr>
          ))}
        </tbody>
      </table>
      {!doc.voided && doc.payByLine && <p style={{ marginTop: 8, fontWeight: 700 }}>{doc.payByLine}.</p>}
      <p className="rl-soft" style={{ marginTop: 8, fontSize: 13 }}>
        {doc.voided ? 'This receipt was for: ' : 'Paid on this receipt: '}{doc.amountWords}
      </p>
    </>
  );
}
