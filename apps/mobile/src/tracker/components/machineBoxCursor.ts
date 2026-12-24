/**
 * R-1133: which Speed, Incline or Level box has the cursor, so that a set's tick can make it let go. PURE.
 *
 * On iPhone `Keyboard.dismiss` alone leaves the number pad open (SetRow, try-out 50597527237), so the box itself must
 * blur. The boxes are drawn beside the set row, not in it, so the row cannot hold their refs as it does for its own.
 * Nothing typed is lost: each key is saved when it is typed.
 */
interface BoxRef {
  readonly current: { blur: () => void } | null;
}

let held: BoxRef | null = null;

/** This box has the cursor now. */
export function holdCursor(box: BoxRef): void {
  held = box;
}

/** This box lost the cursor. The next box may have it already: then that one stays held. */
export function dropCursor(box: BoxRef): void {
  if (held === box) held = null;
}

/** A tick: the box with the cursor, if any, lets go of it, and the number pad closes. */
export function letGoOfMachineBox(): void {
  const box = held;
  held = null;
  box?.current?.blur();
}
