import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { keyboardCover, revealTargetY } from '@/lib/screenBottom';

// R-1156 (25 Dec 2026): on every phone the keyboard covered the "Next" button of the gym code box, and on an iPhone and at
// the owner's phone settings the box too (pictures rel-r1131g-8 and ios-r1131g-8). The page now shows both.
const src = (p: string): string => readFileSync(join(__dirname, '../../../src', p), 'utf8');

describe('keyboardCover: how much of the page lies under the iPhone keyboard', () => {
  it('the page ends above the tab bar, the keyboard starts higher', () => {
    expect(keyboardCover({ pageBottom: 769, keyboardTop: 516 })).toBe(253);
  });
  it('a page that ends above the keyboard is not covered, and the answer is never under 0', () => {
    expect(keyboardCover({ pageBottom: 500, keyboardTop: 516 })).toBe(0);
    expect(keyboardCover({ pageBottom: 852, keyboardTop: 852 })).toBe(0);
  });
});

describe('keyboardCover with no place for the keyboard', () => {
  it('a top of 0 (iOS can say so with "Prefer Cross-Fade Transitions" on) gives no room, not a page of empty space', () => {
    expect(keyboardCover({ pageBottom: 769, keyboardTop: 0 })).toBe(0);
  });
});

describe('the box and its button both end above the keyboard', () => {
  // iPhone 393 x 852: the page is 769 high (tab bar under it), 253 of it covered; box and button stand at 575 to 690 in the page.
  it('iPhone: the page moves so that the button ends above the keyboard', () => {
    const view = 769 - keyboardCover({ pageBottom: 769, keyboardTop: 516 });
    const to = revealTargetY({ boxTop: 575, boxBottom: 690, viewHeight: view, topCover: 59, margin: 12, current: 0 });
    expect(to).toBe(186);
    expect(690 - (to ?? 0)).toBeLessThanOrEqual(view);
    expect(575 - (to ?? 0)).toBeGreaterThan(59);
  });
  it('before the repair: reckoned with the whole page, nothing moved and both stayed covered', () => {
    expect(revealTargetY({ boxTop: 575, boxBottom: 690, viewHeight: 769, topCover: 59, margin: 12, current: 0 })).toBeNull();
  });
  it('Android, large display and text: the page is shorter, and the move shows both', () => {
    const to = revealTargetY({ boxTop: 700, boxBottom: 830, viewHeight: 515, topCover: 30, margin: 12, current: 210 });
    expect(to).toBe(327);
  });
  it('a window too short for both keeps the box under the clock', () => {
    expect(revealTargetY({ boxTop: 500, boxBottom: 640, viewHeight: 120, topCover: 30, margin: 12, current: 0 })).toBe(458);
  });
});

describe('Screen gives the room only when a part asks for it', () => {
  const screen = src('components/ui/Screen.tsx');
  const ask = screen.slice(screen.indexOf('const revealTyping = useCallback'), screen.indexOf('}, [reveal]);'));
  it('the ask works out the cover on the iPhone, then shows the part', () => {
    expect(ask).toContain("Platform.OS === 'ios'");
    expect(ask).toContain('keyboardCover({ pageBottom: y + h, keyboardTop: top })');
    expect(ask).toContain('reveal(node);');
    expect(screen).toContain('viewHeight: scrollH.current - keyboardOver.current');
    // One keyboard, one room: ui/useTypingRoom.ts makes it. The page adds no second one at its end.
    expect(screen).toContain('paddingBottom: screenEndRoom({ insetBottom: insets.bottom, held }),');
    expect(screen).toContain('automaticallyAdjustKeyboardInsets={typing.automaticallyAdjustKeyboardInsets}');
  });
  it('while box and button are kept in sight, the rule for the box alone does not pull the page back', () => {
    expect(screen).toContain('if (pendingReveal.current?.until !== Number.POSITIVE_INFINITY) typing.onContentSizeChange?.();');
  });
  it('a card that comes in above the box later: the page looks again until the box lets go of the cursor', () => {
    expect(ask).toContain('pendingReveal.current.until = Number.POSITIVE_INFINITY');
    expect(ask).toContain('if (pendingReveal.current) pendingReveal.current.until = 0;');
    expect(ask.indexOf('until = 0')).toBeLessThan(ask.indexOf('reveal(node);'));
  });
  it('nothing counts as covered when the keyboard has closed', () => {
    const hide = screen.slice(screen.indexOf("Keyboard.addListener('keyboardDidHide'"));
    expect(hide.slice(0, 120)).toContain('keyboardOver.current = 0;');
    expect(ask).toContain('Keyboard.isVisible() ? keyboardCover(');
  });
  it('negative: the plain reveal of an opened card asks for no keyboard room', () => {
    const plain = screen.slice(screen.indexOf('const reveal = useCallback'), screen.indexOf('}, [runPendingReveal]);'));
    expect(plain.length).toBeGreaterThan(50);
    expect(plain).not.toContain('Keyboard');
    expect(plain).not.toContain('keyboardOver');
  });
  it('a slow phone: the page looks again when its own height changes', () => {
    const layout = screen.slice(screen.indexOf('scrollH.current = e.nativeEvent.layout.height;'), screen.indexOf('onScroll={(e) =>'));
    expect(layout).toContain('runPendingReveal();');
  });
});

describe('the gym code box asks for room', () => {
  const card = src('components/settings/JoinGymCard.tsx');
  const hook = src('components/ui/useAboveKeyboard.ts');
  it('box, error line and button stand in the one part that is shown', () => {
    const part = card.slice(card.indexOf('const codeBox = ('), card.indexOf('if (!scan) {'));
    for (const piece of ['ref={room.partRef}', 'collapsable={false}', 'onLayout={room.look}', 'onFocus={room.onFocus}', 'onBlur={room.onBlur}', '<InlineError', 'Join with this code']) {
      expect(part).toContain(piece);
    }
    expect(part).toContain('gap: scan ? space.lg : space.md');
  });
  it('"Next" with a right code closes the keyboard before the join page opens', () => {
    const next = card.slice(card.indexOf('const next = '), card.indexOf('const codeBox = ('));
    expect(next.indexOf('boxRef.current?.blur();')).toBeGreaterThan(-1);
    expect(next.indexOf('Keyboard.dismiss();')).toBeLessThan(next.indexOf('router.push(path);'));
    expect(card).toContain('ref={boxRef}');
  });
  it('the page of a joined gym lets the first tap through to "Next"', () => {
    const joined = src('shop/ShopScreen.tsx').split('ref={scrollRef}')[1]?.slice(0, 500) ?? '';
    expect(joined).toContain('keyboardShouldPersistTaps="handled"');
  });
  it('it asks only while the box has the cursor and a keyboard is open', () => {
    expect(hook).toContain('if (typing.current && Keyboard.isVisible()) reveal?.(partRef.current);');
    expect(hook).toContain("Keyboard.addListener('keyboardDidShow', look)");
    expect(hook).toContain('typing.current = false;');
    expect(hook).toContain('reveal?.(null);');
  });
});
