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

export type Look = 'a' | 'b' | 'c' | 'd' | 'e';

export function lookFromAddress(): Look | null {
  const v = new URLSearchParams(window.location.search).get('look');
  return v === 'a' || v === 'b' || v === 'c' || v === 'd' || v === 'e' ? v : null;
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
  if (look === 'd' || look === 'e') {
    return (
      <div className="rx print-exact" data-testid={`receipt-look-${look}`}>
        <style>{RX}</style>
        {look === 'd' ? <TwoCards doc={doc} /> : <Pass doc={doc} />}
      </div>
    );
  }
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

const RX = `
.rx{container-type:inline-size;color:#101014;font-size:14px;line-height:1.45;font-variant-numeric:tabular-nums}
:where(.rx) :where(p,h2,h3,dl,dd){margin:0;padding:0}
:where(.rx) *{overflow-wrap:anywhere;box-sizing:border-box}
.rx .num{white-space:nowrap}.rx .soft{color:#4A4F5C}
.rx-in{padding:16px}
.rx-gym{display:flex;align-items:center;gap:12px;margin-bottom:14px}
.rx-gym h2{font-size:18px;line-height:1.25;font-weight:800;text-wrap:balance}
.rx-logo{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:3px;border-radius:10px;border:1px solid #D8DBE2;background:#fff}
.rx-logo img{display:block;max-width:100%;max-height:100%;object-fit:contain}
.rx-gym p{font-size:13px;color:#4A4F5C}
/* small facts: label over value, two or more in a line, never a long list */
.rx-det{margin-top:16px}
.rx-det h3{font-size:13px;font-weight:700;color:#4A4F5C;margin-bottom:6px}
.rx-facts{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px;font-size:13px}
.rx-facts dt{color:#4A4F5C;font-size:12px}.rx-facts dd{font-weight:600}
.rx-foot{margin-top:16px;padding-top:10px;border-top:1px solid #D8DBE2;font-size:12px;color:#4A4F5C}
.rx-foot p+p{margin-top:2px}
.rx-void{margin-bottom:14px;padding:10px 14px;border:3px solid #C0392B;border-radius:10px;color:#C0392B}
.rx-void strong{display:block;font-size:17px;font-weight:800}
.gone{text-decoration:line-through;text-decoration-thickness:2px}
/* D: two cards. Payment, then membership, then small details */
.d-card{border-radius:16px;padding:16px;border:1px solid #D8DBE2}
.d-card+.d-card{margin-top:12px}
.d-pay{background:#E9F6EF;border-color:#0E7A4B}
.d-cap{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700}
.d-pay .d-cap{color:#0B6340}.d-cap svg{flex:none}
.d-amt{font-size:46px;line-height:1.1;font-weight:800;letter-spacing:-.03em;margin-top:4px}
.d-bar{height:12px;border-radius:6px;background:#fff;border:1px solid #0E7A4B;overflow:hidden;margin-top:14px}
.d-bar i{display:block;height:100%;background:#0E7A4B}
.d-ends{display:flex;justify-content:space-between;gap:12px;margin-top:6px}
.d-ends b{display:block;font-size:17px;font-weight:800;line-height:1.25}
.d-ends span{font-size:13px}.d-ends>div+div{text-align:right}
.d-mem .d-cap{color:#4A4F5C}
.d-plan{font-size:24px;line-height:1.2;font-weight:800;margin-top:2px;letter-spacing:-.01em}
.d-line{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:10px;margin-top:12px}
.d-line b{display:block;font-size:16px;font-weight:800;line-height:1.25}.d-line span{font-size:13px;color:#4A4F5C}
.d-line i{display:block;height:0;border-top:2px dashed #9AA0AC}
.d-line>div:last-child{text-align:right}
.d-sum{display:flex;flex-wrap:wrap;gap:2px 8px;font-size:13px;margin-top:10px}
/* E: a pass. Dark membership card on top, tear line, then paid and due side by side */
.e-pass{border:1px solid #101014;border-radius:18px;overflow:hidden}
.e-top{background:#101014;color:#fff;padding:16px}
.e-top .soft{color:#C3C7D1}
.e-row{display:flex;align-items:center;gap:12px}
.e-row h2{font-size:16px;line-height:1.25;font-weight:700}
.e-plan{font-size:28px;line-height:1.15;font-weight:800;letter-spacing:-.02em;margin-top:16px}
.e-who{font-size:15px;margin-top:2px}
.e-dates{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}
.e-dates span{font-size:13px;color:#C3C7D1}.e-dates b{display:block;font-size:19px;line-height:1.25;font-weight:800}
.e-tear{position:relative;height:0;border-top:2px dashed #9AA0AC;margin:0 14px}
.e-tear::before,.e-tear::after{content:"";position:absolute;top:-10px;width:18px;height:18px;border-radius:50%;background:#fff;border:1px solid #101014}
.e-tear::before{left:-24px}.e-tear::after{right:-24px}
.e-money{display:grid;grid-template-columns:1fr 1fr}
.e-money>div{padding:16px}.e-money>div+div{border-left:1px solid #D8DBE2}
.e-money span{font-size:13px;display:block}.e-money b{display:block;font-size:30px;line-height:1.2;font-weight:800;letter-spacing:-.02em}
.e-money .lab{display:flex;gap:6px;align-items:center;font-size:14px;font-weight:700}
.e-money .ok{color:#0B6340}.e-money .due{color:#A33A00}

.rx-facts .wide{grid-column:1 / -1}
.rx-note{margin-top:8px;font-weight:600}
.d-full{margin-top:12px;padding-top:12px;border-top:1px solid #0E7A4B;font-size:17px;font-weight:800;color:#0B6340}
.d-card.is-void{background:#fff;border-color:#C0392B}.is-void .d-cap{color:#C0392B}
.e-top .rx-logo{border-color:#fff}
.e-money>div.one{grid-column:1 / -1}
@container (min-width:560px){
 .rx-in{padding:32px}.rx-gym h2{font-size:22px}.rx-logo{width:56px;height:56px}
 .d-two{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:stretch}.d-two.solo{grid-template-columns:1fr}
 .d-card{padding:20px}.d-card+.d-card{margin-top:0}
 .rx-facts{grid-template-columns:repeat(4,1fr)}
 .e-pass{display:grid;grid-template-columns:1.1fr 1fr}.e-pass.solo{grid-template-columns:1fr}.e-top{padding:24px}
 .e-tear{display:none}.e-money{grid-template-columns:1fr;border-left:2px dashed #9AA0AC}
 .e-money>div{padding:20px 24px}.e-money>div+div{border-left:0;border-top:1px solid #D8DBE2}
}
@media print{.rx-in{padding:0 !important}.d-card,.e-pass,.rx-det,.rx-foot{break-inside:avoid}}
`;

const Tick = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="10" fill="#0E7A4B" />
    <path d="M5.5 10.3l3 3 6-6.4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function RxLogo({ doc }: { doc: ReceiptDoc }) {
  const logo = headerLogo(doc.gymName, doc.brand);
  if (!logo) return null;
  return (
    <span className="rx-logo" data-testid="look-logo" style={{ background: logo.tile }}>
      <img src={logo.src} alt={logo.alt} />
    </span>
  );
}

/** "by Sat, 31 Oct 2026" out of the live line "Pay the rest by Sat, 31 Oct 2026". */
const byWhen = (doc: ReceiptDoc) => (doc.payByLine ? doc.payByLine.replace(/^.*?\bby\b/, 'by') : 'at the front desk');
/** The plan part shows money still to pay (never on a cancelled receipt or plan). */
const dueP = (doc: ReceiptDoc) => (doc.voided || doc.plan?.cancelled || doc.balanceP === null ? null : Math.max(0, doc.balanceP));
const paidSoFarP = (doc: ReceiptDoc) => (doc.plan && doc.balanceP !== null ? doc.plan.totalP - doc.balanceP : doc.amountP);
const ptLine = (p: ReceiptPlan) => [p.sessions && `${p.sessions} sessions`, p.trainer && `Trainer: ${p.trainer}`].filter(Boolean).join(', ');
const memberTitle = (p: ReceiptPlan) => (p.kind === 'pt' ? 'Personal training' : 'Membership');

/** Small facts, two in a line: never a long list. The price sum is one sentence. */
function RxDetails({ doc, receiptNo }: { doc: ReceiptDoc; receiptNo?: boolean }) {
  const p = doc.plan;
  const sum = p && (p.discountP > 0 || p.joiningFeeP > 0)
    ? [formatINR(p.priceP), p.discountP > 0 && `− ${formatINR(p.discountP)} discount`, p.joiningFeeP > 0 && `+ ${formatINR(p.joiningFeeP)} joining fee`].filter(Boolean).join(' ') + ` = ${formatINR(p.totalP)}`
    : null;
  const facts: [string, string][] = [];
  if (receiptNo) facts.push(['Receipt number', doc.receiptNo]);
  if (doc.collectedByName) facts.push(['Received by', doc.collectedByName]);
  if (doc.reference) facts.push(['Payment reference', doc.reference]);
  if (doc.memberPhone) facts.push(['Member’s mobile', doc.memberPhone]);
  return (
    <section className="rx-det">
      <h3>Details</h3>
      <dl className="rx-facts">
        {sum && <div className="wide"><dt>Plan total</dt><dd>{sum}</dd></div>}
        {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        <div className="wide"><dt>Amount in words</dt><dd>{doc.amountWords}</dd></div>
      </dl>
    </section>
  );
}

function RxFoot({ doc }: { doc: ReceiptDoc }) {
  return (
    <footer className="rx-foot">
      <p>{[doc.gymName, doc.gymAddress].filter(Boolean).join(', ')}{doc.gymPhone && <>. Phone: <span className="num">{doc.gymPhone}</span></>}</p>
      {!doc.voided && <p>Computer-generated receipt. Valid without a signature.</p>}
      <p>Made with MettleUp</p>
    </footer>
  );
}

function RxVoid({ doc }: { doc: ReceiptDoc }) {
  if (!doc.voided) return null;
  return (
    <div className="rx-void" role="alert">
      <strong>Cancelled: this receipt does not count</strong>
      {doc.voidReason && <span>Reason: {doc.voidReason}</span>}
    </div>
  );
}

function RxNotes({ doc }: { doc: ReceiptDoc }) {
  const p = doc.plan;
  return <>{[...(p?.extensions ?? []), ...(p?.cancelled ? ['This plan was cancelled.'] : [])].map((l) => <p key={l} className="rx-note">{l}</p>)}</>;
}

/** D "Two cards": the payment card (paid, and how much of the plan is paid), then the membership card, then details. */
function TwoCards({ doc }: { doc: ReceiptDoc }) {
  const p = doc.plan;
  const due = p ? dueP(doc) : null;
  const paid = paidSoFarP(doc);
  return (
    <div className="rx-in">
      <RxVoid doc={doc} />
      <header className="rx-gym">
        <RxLogo doc={doc} />
        <div>
          <h2>{doc.gymName}</h2>
          <p>Receipt <span className="num">{doc.receiptNo}</span> for {doc.memberName}</p>
        </div>
      </header>
      <div className={`d-two${p ? '' : ' solo'}`}>
        <section className={`d-card d-pay${doc.voided ? ' is-void' : ''}`}>
          <p className="d-cap">{!doc.voided && <Tick />}{doc.voided ? 'Payment cancelled' : 'Payment received'}</p>
          <p className={`d-amt num${doc.voided ? ' gone' : ''}`}>{formatINR(doc.amountP)}</p>
          <p>{doc.paidOnLabel}, by {doc.method}</p>
          {p && due !== null && due > 0 && (
            <>
              <div className="d-bar"><i style={{ width: `${Math.round((paid / p.totalP) * 100)}%` }} /></div>
              <div className="d-ends">
                <div><b className="num">{formatINR(paid)}</b><span>paid of {formatINR(p.totalP)}</span></div>
                <div><b className="num">{formatINR(due)} due</b><span>{byWhen(doc)}</span></div>
              </div>
            </>
          )}
          {due === 0 && <p className="d-full">Paid in full</p>}
        </section>
        {p && (
          <section className="d-card d-mem">
            <p className="d-cap">{memberTitle(p)}</p>
            <p className="d-plan">{planName(doc)}</p>
            {ptLine(p) && <p>{ptLine(p)}</p>}
            <div className="d-line">
              <div><span>Starts</span><b className="num">{p.from}</b></div>
              <i />
              <div><span>Ends</span><b className="num">{p.to}</b></div>
            </div>
            <RxNotes doc={doc} />
          </section>
        )}
      </div>
      <RxDetails doc={doc} />
      <RxFoot doc={doc} />
    </div>
  );
}

/** E "Pass": the membership as a pass on top, then paid and due side by side under the tear line, then details. */
function Pass({ doc }: { doc: ReceiptDoc }) {
  const p = doc.plan;
  const due = p ? dueP(doc) : null;
  return (
    <div className="rx-in">
      <RxVoid doc={doc} />
      <div className={`e-pass${p ? '' : ' solo'}`}>
        <section className="e-top">
          <div className="e-row"><RxLogo doc={doc} /><h2>{doc.gymName}</h2></div>
          <p className="e-plan">{p ? planName(doc) : 'Payment received'}</p>
          <p className="e-who">{doc.memberName}</p>
          {p && ptLine(p) && <p className="e-who soft">{ptLine(p)}</p>}
          {p && (
            <div className="e-dates">
              <div><span>Starts</span><b className="num">{p.from}</b></div>
              <div><span>Ends</span><b className="num">{p.to}</b></div>
            </div>
          )}
          <RxNotes doc={doc} />
        </section>
        <div className="e-tear" />
        <section className="e-money">
          <div className={due === null ? 'one' : undefined}>
            <p className={`lab${doc.voided ? '' : ' ok'}`}>{!doc.voided && <Tick />}{doc.voided ? 'Payment cancelled' : 'Paid'}</p>
            <b className={`num${doc.voided ? ' gone' : ''}`}>{formatINR(doc.amountP)}</b>
            <span>{doc.paidOnLabel}, by {doc.method}</span>
          </div>
          {due !== null && (
            <div>
              <p className={`lab${due > 0 ? ' due' : ' ok'}`}>{due > 0 ? 'Still due' : 'Nothing due'}</p>
              <b className="num">{formatINR(due)}</b>
              <span>{due > 0 ? byWhen(doc) : 'Paid in full'}</span>
            </div>
          )}
        </section>
      </div>
      <RxDetails doc={doc} receiptNo />
      <RxFoot doc={doc} />
    </div>
  );
}
