/**
 * F470 (openspec/changes/receipt-payment-first): the receipt's paper, "Two cards" (his pick, 22 Dec 2026): the payment card
 * (what was paid, and how much of the plan is paid), the membership card (the plan and its two dates), then the small
 * details. The words, sums and rules come from the pure `logic/receiptDoc.ts`; this file only lays them out. What only the
 * desk may see is never here: it sits in the staff box of `screens/Receipt.tsx`.
 *
 * It is paper on screen too, so its inks are fixed and not the theme's. Meaning is in words and lines, never only in a
 * colour: a black and white print says the same. The classes are `.rcpt*` in index.css.
 */
import type { ReactNode } from 'react';

import { formatINR } from '../logic/money';
import { gymLine, planMoney, receiptFacts, type ReceiptDoc, type ReceiptFact } from '../logic/receiptDoc';

// Every ink reads at 4.5:1 or better on the paper it sits on (test/crm/receiptContrast.test.ts, which also holds index.css
// to this list).
export const PAPER = {
  ink: '#101014',
  inkSoft: '#4A4F5C',
  void: '#C0392B',
  good: '#0B6340',
  goodLine: '#0E7A4B',
  goodPaper: '#E9F6EF',
  paper: '#FFFFFF',
  rule: '#D8DBE2',
  dash: '#9AA0AC',
} as const;

/** `logo`: the gym's logo as the screen around the paper has it (the panel: GymLogo; the member's page: LogoTile), or nothing. */
export function ReceiptPaper({ doc, logo }: { doc: ReceiptDoc; logo: ReactNode }) {
  return (
    <div className="print-sheet print-exact rcpt" data-testid="receipt-paper">
      <div className="rcpt-in">
        {doc.voided && (
          <div className="rcpt-void" role="alert">
            <strong>Cancelled: this receipt does not count</strong>
            {doc.voidReason && <span>Reason: {doc.voidReason}</span>}
          </div>
        )}
        <header className="rcpt-gym">
          {logo}
          <div>
            <h2>{doc.gymName}</h2>
            <p>
              {doc.taxInvoice ? 'Tax invoice' : 'Receipt'} <span className="rcpt-num">{doc.receiptNo}</span> for {doc.memberName}
            </p>
          </div>
        </header>
        <div className={`rcpt-cards${doc.plan ? ' rcpt-both' : ''}`}>
          <PaymentCard doc={doc} />
          <MembershipCard doc={doc} />
        </div>
        <section className="rcpt-det" data-testid="receipt-details">
          <h3>Details</h3>
          <Facts facts={receiptFacts(doc)} />
        </section>
        <TaxBox doc={doc} />
        <End doc={doc} />
      </div>
    </div>
  );
}

function PaymentCard({ doc }: { doc: ReceiptDoc }) {
  return (
    <section className={`rcpt-card rcpt-pay${doc.voided ? ' rcpt-off' : ''}`} data-testid="receipt-payment">
      <h3>
        {!doc.voided && <Tick />}
        {doc.voided ? 'Payment cancelled' : 'Payment received'}
      </h3>
      <p className="rcpt-big rcpt-num"><span className={doc.voided ? 'rcpt-gone' : undefined}>{formatINR(doc.amountP)}</span></p>
      <p>{doc.methodWords ? `${doc.paidOnLabel}, by ${doc.methodWords}` : doc.paidOnLabel}</p>
      <PlanMoney doc={doc} />
    </section>
  );
}

function PlanMoney({ doc }: { doc: ReceiptDoc }) {
  const money = planMoney(doc);
  if (!money) return null;
  if (money.kind !== 'due') {
    return (
      <div className={`rcpt-full${money.kind === 'over' ? ' rcpt-over' : ''}`} data-testid="receipt-due">
        <strong>{money.title}</strong>
        {money.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    );
  }
  const [when, ...more] = money.lines;
  return (
    <div data-testid="receipt-due">
      {/* The bar only repeats the two amounts under it. Rounded down: it looks full only when nothing is due. */}
      <div className="rcpt-bar" aria-hidden="true">
        <i style={{ width: `${Math.floor((money.paidP / money.totalP) * 100)}%` }} />
      </div>
      <div className="rcpt-ends">
        <div>
          <b className="rcpt-num">{formatINR(money.paidP)}</b>
          {`paid of ${formatINR(money.totalP)}`}
        </div>
        <div>
          <b className="rcpt-num">{money.title}</b>
          {when}
        </div>
      </div>
      {more.map((line) => (
        <p key={line} className="rcpt-day">{line}</p>
      ))}
    </div>
  );
}

function MembershipCard({ doc }: { doc: ReceiptDoc }) {
  const plan = doc.plan;
  if (!plan) return null;
  const pack = plan.kind === 'pt';
  const training = [plan.sessions && `${plan.sessions} ${plan.sessions === 1 ? 'session' : 'sessions'}`, plan.trainer && `Trainer: ${plan.trainer}`].filter(Boolean).join(', ');
  return (
    <section className="rcpt-card" data-testid="receipt-plan">
      <h3>{pack ? 'Personal training' : 'Membership'}</h3>
      {plan.name && <p className="rcpt-plan">{plan.name}</p>}
      {plan.cancelled && <p className="rcpt-stopped">This {pack ? 'PT pack' : 'plan'} was cancelled.</p>}
      {training && <p>{training}</p>}
      <div className={`rcpt-dates${plan.cancelled ? ' rcpt-past' : ''}`}>
        <div>
          Starts<b>{plan.from}</b>
        </div>
        <i aria-hidden="true" />
        <div>
          Ends<b>{plan.to}</b>
        </div>
      </div>
      {plan.endsNow && !plan.cancelled && <p className="rcpt-line rcpt-now">Now ends {plan.endsNow}</p>}
      {plan.extensions.map((line) => (
        <p key={line} className="rcpt-line">{line}</p>
      ))}
    </section>
  );
}

function Facts({ facts }: { facts: readonly ReceiptFact[] }) {
  return (
    <dl className="rcpt-facts">
      {facts.map((f) => (
        <div key={f.label} className={f.wide ? 'rcpt-wide' : undefined}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Everything about tax in one box, and it names the amount the tax is inside: taxable value + CGST + SGST is exactly THIS
 * payment, never something extra to pay. The gym's GSTIN, the place of supply and the total are what rule 46 asks for.
 */
function TaxBox({ doc }: { doc: ReceiptDoc }) {
  if (!doc.gst || !doc.taxInvoice) return null;
  const half = doc.gst.ratePct / 2;
  const paise = (p: number) => formatINR(p, { showDecimals: true });
  return (
    <section className="rcpt-det rcpt-tax" data-testid="receipt-tax">
      <h3>
        {doc.voided ? 'GST on this cancelled invoice' : `GST included in the ${formatINR(doc.amountP)} received`}
        {doc.sacCode ? ` · SAC ${doc.sacCode}` : ''}
      </h3>
      <Facts
        facts={[
          { label: 'Taxable value', value: paise(doc.gst.taxableP) },
          { label: `CGST @ ${half}%`, value: paise(doc.gst.cgstP) },
          { label: `SGST @ ${half}%`, value: paise(doc.gst.sgstP) },
          ...(doc.voided ? [] : [{ label: 'Total received', value: paise(doc.amountP) }]),
          // 15 letters and digits: half a phone's width broke the number in two.
          { label: 'GSTIN', value: doc.gstin ?? '', wide: true },
          ...(doc.taxInvoice.placeOfSupply ? [{ label: 'Place of supply', value: doc.taxInvoice.placeOfSupply }] : []),
          { label: 'Reverse charge', value: doc.taxInvoice.reverseCharge },
        ]}
      />
      {doc.taxNote && !doc.voided && <p>{doc.taxNote}</p>}
    </section>
  );
}

function End({ doc }: { doc: ReceiptDoc }) {
  const invoice = Boolean(doc.taxInvoice);
  const kind = invoice ? 'Computer-generated tax invoice.' : 'Computer-generated receipt.';
  return (
    <footer className="rcpt-end">
      <div>
        <p>{gymLine(doc)}</p>
        {doc.gymPhone && <p>Phone: {doc.gymPhone}</p>}
        {/* A cancelled receipt is not valid, signed or not: it never says so, and nobody signs it. */}
        <p>{invoice || doc.voided ? kind : `${kind} Valid without a signature.`}</p>
        <p>Made with MettleUp</p>
      </div>
      {invoice && !doc.voided && (
        // A tax invoice carries the supplier's signature (rule 46): room to sign or stamp above the line.
        <div className="rcpt-sign">
          <p>For {doc.gymName}</p>
          <p>Authorised signatory</p>
        </div>
      )}
    </footer>
  );
}

const Tick = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="10" fill={PAPER.goodLine} />
    <path d="M5.5 10.3l3 3 6-6.4" fill="none" stroke={PAPER.paper} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
