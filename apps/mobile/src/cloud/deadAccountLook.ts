/**
 * join-one-journey F475: a gym that removes a member can delete her account too. Every place that lets a gym go asks here
 * whether the account of this phone is gone. One look at a time: two looks would pause and start the copy across each
 * other. Loads nothing by itself (the account code is imported when it is asked).
 */
let running: Promise<boolean> | null = null;

/**
 * True = the account was gone on the server and this phone forgot it (account.forgetDeadAccount: only on a clear answer;
 * a member who only lost her gym stays signed in). A second caller gets the answer of the look that runs. Never throws,
 * so a page that moves on does not have to wait for it.
 */
export function lookForDeadAccount(): Promise<boolean> {
  running ??= import('./account')
    .then((m) => m.forgetDeadAccount())
    .catch((e: unknown) => {
      console.warn('[ForgeErr] account: the stored account could not be looked up', e);
      return false;
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/**
 * The look that runs now, else null. A sign-in, a bring-back and "Delete my account" wait for it, so its last step never
 * takes away a new sign-in or starts the copy in the middle of them. Never rejects.
 */
export function deadAccountLook(): Promise<boolean> | null {
  return running;
}
