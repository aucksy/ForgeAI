/**
 * F484 (openspec/changes/receipt-link-on-whatsapp, design D8 and D9): the page behind a receipt's private link. The panel's
 * own paper, then one card that is never printed: paying what is due, printing, and who can see the link. Every other
 * state says what to do next, and none says whether a receipt or a member exists.
 *
 * English first, Roman Hinglish smaller under it, as on the /j, /f and /c pages. member-words: the plan's own words.
 */
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { headerLogo } from '../crm/brand/headerLogo';
import { LogoTile } from '../crm/brand/LogoTile';
import { formatDay } from '../crm/logic/dates';
import { formatINR } from '../crm/logic/money';
import { PayQr } from '../crm/pay/PayQr';
import { printPaper } from '../crm/ui/printPaper';
import { PAPER, ReceiptPaper } from '../crm/ui/ReceiptPaper';
import type { TicketAddress } from './hideTicket';
import { answerOf, docFromLink, payPart, ticketOf, type LinkAnswer, type LinkReceipt, type PayPart } from './receiptData';

const WAIT_MS = 10_000;

/** Asks the Worker, at most 10 seconds. The secret goes only into the body, so no log or address ever holds it. */
async function openLink(ticket: string): Promise<LinkAnswer> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const res = await fetch('/api/receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ t: ticket }),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: stop.signal,
    });
    return answerOf(res.status, await res.json());
  } catch (e) {
    // Its name only: a cut-off answer's error can quote the answer itself.
    console.warn('[receipt] no answer', e instanceof Error ? e.name : typeof e);
    return { kind: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

type View = LinkAnswer | { kind: 'opening' } | { kind: 'cut' };

export function ReceiptPage({ address, phone }: { address: TicketAddress; phone: boolean }) {
  return (
    <main className="rp" data-testid="receipt-page">
      <CouldNotDraw>
        <Opened address={address} phone={phone} />
      </CouldNotDraw>
    </main>
  );
}

function Opened({ address, phone }: { address: TicketAddress; phone: boolean }) {
  const [view, setView] = useState<View>({ kind: 'opening' });
  // Only the newest question may change the page.
  const asked = useRef(0);

  const ask = useCallback(async () => {
    asked.current += 1;
    const mine = asked.current;
    const link = ticketOf(address.hash());
    const next: View = link.kind === 'ok' ? await openLink(link.ticket) : { kind: 'cut' };
    if (mine !== asked.current) return;
    // Back on the page with no internet: the receipt that is open stays.
    setView((now) => (next.kind === 'offline' && now.kind === 'receipt' ? now : next));
  }, [address]);
  const start = useCallback(() => {
    setView({ kind: 'opening' });
    void ask();
  }, [ask]);

  useEffect(() => {
    // Back from the UPI app, or a payment the desk added since: what is due may have changed.
    const front = () => {
      if (document.visibilityState === 'visible') void ask();
    };
    start();
    document.addEventListener('visibilitychange', front);
    window.addEventListener('hashchange', start);
    return () => {
      asked.current += 1;
      document.removeEventListener('visibilitychange', front);
      window.removeEventListener('hashchange', start);
    };
  }, [ask, start]);

  if (view.kind !== 'receipt') return <StateCard kind={view.kind} onRetry={start} />;
  return <ReceiptView receipt={view.receipt} phone={phone} onPrint={typeof window.print === 'function' ? () => void printPaper(address.hide) : null} />;
}

/** `onPrint` null: this browser cannot print, so there is no button. */
export function ReceiptView({ receipt, phone, onPrint }: { receipt: LinkReceipt; phone: boolean; onPrint: (() => void) | null }) {
  const doc = docFromLink(receipt);
  const pay = payPart(receipt, doc);
  const until = formatDay(receipt.endsOn);
  return (
    <>
      <ReceiptPaper doc={doc} logo={<Logo gymName={doc.gymName} brand={receipt.gym} />} />
      <div className="no-print rp-card">
        {pay && <Pay pay={pay} phone={phone} />}
        {onPrint && (
          <button type="button" className="rp-btn" data-testid="receipt-print" onClick={onPrint}>
            Print or save as PDF<small lang="hi-Latn">Print kijiye ya PDF save kijiye</small>
          </button>
        )}
        <Both
          en={`Anyone who has this link can see this receipt, so keep it private. The link works until ${until}.`}
          hi={`Jiske paas yeh link hai, woh yeh receipt dekh sakta hai, isliye ise private rakhiye. Link ${until} tak chalega.`}
        />
        {!phone && (
          <Both
            testId="receipt-shared-computer"
            en="If other people use this computer, remove this page from the browser's history when you finish."
            hi="Agar yeh computer aur log bhi use karte hain, to kaam ke baad is page ko browser history se hata dijiye."
          />
        )}
      </div>
    </>
  );
}

/** The gym's logo as on the panel's paper; nothing when there is none or it does not load. */
function Logo({ gymName, brand }: { gymName: string; brand: LinkReceipt['gym'] }) {
  const [failed, setFailed] = useState<string | null>(null);
  const logo = headerLogo(gymName, brand);
  if (!logo || failed === logo.src) return null;
  return <LogoTile logo={logo} size={48} testId="receipt-logo" borderColor={PAPER.rule} onFail={() => setFailed(logo.src)} />;
}

function Pay({ pay, phone }: { pay: PayPart; phone: boolean }) {
  const money = formatINR(pay.amountP);
  return (
    <section className="rp-pay" data-testid="receipt-pay">
      <h2>
        {money} is still due on this plan<small lang="hi-Latn">Is plan ka {money} abhi baaki hai</small>
      </h2>
      {phone ? (
        <a className="rp-btn rp-main" href={pay.link} data-testid="receipt-pay-button">
          Pay {money} with UPI<small lang="hi-Latn">UPI se {money} pay kijiye</small>
        </a>
      ) : (
        <>
          <Both en={`Scan this QR code with any UPI app on your phone to pay ${money}.`} hi={`Apne phone ke kisi bhi UPI app se yeh QR code scan karke ${money} pay kijiye.`} />
          <div className="rp-qr" data-testid="receipt-qr">
            <PayQr text={pay.link} label={`UPI QR code to pay ${money}`} px={220} />
          </div>
        </>
      )}
      <div className="rp-upi">
        {phone ? (
          <Both
            en="If your UPI app does not open or refuses the payment, copy this UPI ID and pay inside your app:"
            hi="Agar UPI app na khule ya payment mana kar de, to yeh UPI ID copy karke apne app mein pay kijiye:"
          />
        ) : (
          <Both en="You can also copy this UPI ID and pay inside your app:" hi="Aap yeh UPI ID copy karke bhi pay kar sakte hain:" />
        )}
        <CopyId upiId={pay.upiId} />
        <Both en={`This money goes to ${pay.payee}.`} hi={`Yeh paisa ${pay.payee} ko jaata hai.`} />
      </div>
      <Both
        en="We do not see your payment here. After you pay, show the payment screen to the front desk. They add it, and then this receipt shows it."
        hi="Aapka payment yahan apne aap nahi dikhta. Pay karne ke baad front desk ko payment screen dikhaiye. Woh use add karenge, phir yeh receipt update ho jaayegi."
      />
      <Both
        en="If you have already paid, do not pay again, even if this receipt still shows an amount due. Ask the front desk to add your payment."
        hi="Agar aap pay kar chuke hain, to dobara pay mat kijiye, chahe yahan paisa abhi baaki dikhe. Front desk se apna payment add karne ko kahiye."
      />
    </section>
  );
}

function CopyId({ upiId }: { upiId: string }) {
  const id = useRef<HTMLParagraphElement>(null);
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(0), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
    } catch (e) {
      // The browser refused: the older way, and if that fails too the ID stays marked, ready to copy by hand.
      console.warn('[receipt] the UPI ID was not copied the usual way', e);
      if (id.current) window.getSelection()?.selectAllChildren(id.current);
      if (!document.execCommand('copy')) return;
    }
    setCopied((n) => n + 1);
  };
  return (
    <>
      <p ref={id} className="rp-id" data-testid="receipt-upi-id">
        {upiId}
      </p>
      <button type="button" className="rp-btn" data-testid="receipt-copy" aria-live="polite" onClick={() => void copy()}>
        {copied ? 'Copied' : 'Copy UPI ID'}
        <small lang="hi-Latn">{copied ? 'Copy ho gaya' : 'UPI ID copy kijiye'}</small>
      </button>
    </>
  );
}

/** Each state's title and next step: English, then Hinglish. ended and a wrong link read the same, on purpose. */
const STATES = {
  ended: [
    ['This receipt link does not work', 'Yeh receipt link kaam nahi karta'],
    ["Receipt links work for 90 days. Ask your gym's front desk to send you a new one.", 'Receipt link 90 din chalte hain. Apne gym ke front desk se naya link maangiye.'],
  ],
  cut: [
    ['Part of this receipt link is missing', 'Is receipt link ka kuch hissa chhoot gaya hai'],
    [
      'Go back to the WhatsApp message from your gym and tap the whole link. If the receipt still does not open, ask the front desk to send it again.',
      'Gym ke WhatsApp message par wapas jaakar poora link dabaiye. Receipt phir bhi na khule to front desk se dobara bhejne ko kahiye.',
    ],
  ],
  offline: [
    ['We could not load your receipt', 'Aapki receipt load nahi ho paayi'],
    [
      "Make sure your phone or computer is connected to the internet, then tap “Try again”. If it still does not load, ask your gym's front desk.",
      'Dekhiye ki internet chal raha hai, phir “Try again” dabaiye.',
    ],
  ],
} as const;

export function StateCard({ kind, onRetry }: { kind: 'opening' | keyof typeof STATES; onRetry: () => void }) {
  if (kind === 'opening') {
    return (
      <div className="rp-card rp-state" role="status">
        <Both en="Opening your receipt…" hi="Aapki receipt khul rahi hai…" />
      </div>
    );
  }
  const [title, next] = STATES[kind];
  return (
    <div className="rp-card rp-state" role="alert" data-testid={`receipt-state-${kind}`}>
      <h1>
        {title[0]}
        <small lang="hi-Latn">{title[1]}</small>
      </h1>
      <Both en={next[0]} hi={next[1]} />
      {kind === 'offline' && (
        <button type="button" className="rp-btn rp-main" data-testid="receipt-retry" onClick={onRetry}>
          Try again<small lang="hi-Latn">Dobara try kijiye</small>
        </button>
      )}
    </div>
  );
}

function Both({ en, hi, testId }: { en: string; hi: string; testId?: string }) {
  return (
    <p data-testid={testId}>
      {en}
      <small lang="hi-Latn">{hi}</small>
    </p>
  );
}

/** A fault while drawing shows "could not load", never a white page. "Try again" starts over and asks the server. */
class CouldNotDraw extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <StateCard kind="offline" onRetry={() => this.setState({ failed: false })} /> : this.props.children;
  }
}
