/**
 * Prints the receipt's paper once the gym's logo is drawn: "Print" tapped as the page opens must not give a paper with a
 * hole where the logo goes. With no logo, or one already here, it prints at once; it never waits longer than 1.5 seconds.
 * For the panel's Receipt screen and the member's receipt page (F484). `before`: runs right before the print.
 */
export async function printPaper(before?: () => void): Promise<void> {
  const logo = document.querySelector<HTMLImageElement>('.rcpt img');
  if (logo && !logo.complete) {
    await Promise.race([
      // A logo that does not load is left off the paper (GymLogo), and the receipt still prints.
      logo.decode().catch((e: unknown) => console.warn('[receipt] the logo did not load; printing without it', e)),
      new Promise((done) => setTimeout(done, 1500)),
    ]);
  }
  before?.();
  window.print();
}
