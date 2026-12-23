/**
 * F484 (design D8): browsers print the page's address in the margin, and this address holds the secret after its #. So
 * the secret leaves the address while the page prints. The page itself knows it all the time.
 *
 * It waits in the tab's own history entry, where the address was too: a browser that never says that printing ended can
 * still load the page again and open the same receipt.
 */
export interface AddressWindow {
  location: Pick<Location, 'hash' | 'pathname' | 'search'>;
  history: Pick<History, 'state' | 'replaceState'>;
}

export interface TicketAddress {
  /** What stands after # in the address, with its #, also while it is hidden; '' when there is nothing. */
  hash: () => string;
  hide: () => void;
  show: () => void;
}

/** Ctrl + P or Cmd + P. Chrome can take the address before it says "beforeprint", so these keys hide it first. PURE. */
export function isPrintKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  return (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'p';
}

export function ticketAddress(win: AddressWindow): TicketAddress {
  const clean = () => win.location.pathname + win.location.search;
  const waiting = (win.history.state as { hidden?: unknown } | null)?.hidden;
  let secret = win.location.hash || (typeof waiting === 'string' ? waiting : '');
  const hash = () => {
    // Another link opened in the same tab changes only this part, and the page is not loaded again.
    if (win.location.hash) secret = win.location.hash;
    return secret;
  };
  const hide = () => {
    if (win.location.hash) win.history.replaceState({ hidden: hash() }, '', clean());
  };
  const show = () => {
    if (!win.location.hash && secret) win.history.replaceState(null, '', clean() + secret);
  };
  show();
  return { hash, hide, show };
}
