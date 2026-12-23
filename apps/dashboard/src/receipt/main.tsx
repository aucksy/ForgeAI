/**
 * F484 (openspec/changes/receipt-link-on-whatsapp, design D8): the member's private receipt page. It starts nothing of the
 * panel: no sign-in, no crash reports, no installed app (test/crm/receiptBundle.test.ts).
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../index.css';
import './receipt.css';
import { ticketAddress } from './hideTicket';
import { isPhone } from './receiptData';
import { ReceiptPage } from './ReceiptPage';

const address = ticketAddress(window);
// Also when the browser's own menu prints.
window.addEventListener('beforeprint', address.hide);
window.addEventListener('afterprint', address.show);

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ReceiptPage address={address} phone={isPhone(navigator.userAgent, navigator.maxTouchPoints)} />
    </StrictMode>,
  );
}
