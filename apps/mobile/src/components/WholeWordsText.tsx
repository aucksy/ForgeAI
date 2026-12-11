/**
 * R-985 (owner, 11 Dec 2026): a title or tab label that never splits a word in the middle at large text.
 *
 * At the largest phone text a long word can be wider than its box; Android and iPhone then break it between two
 * letters ("Exerci / ses", "Summar / y"). This Text measures the lines the phone really drew (onTextLayout) and,
 * only when a word was split, draws itself 10 % smaller, again, until the word fits, but never smaller than the
 * size a member on normal text sees (onNoFit then tells the caller, so the page title can move to its own line).
 * At normal text it never changes anything. The size it settles on is
 * remembered (per words, font, width and text size), so the next open draws once.
 *
 * A row of tabs shares ONE size (useWholeWordsRow), so one label is never smaller than its neighbours.
 * The build check test/lint/r985TitlesKeepWholeWords.test.ts makes every title and tab use this.
 */
import { useCallback, useRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type TextLayoutEventData,
  type TextProps,
} from 'react-native';

import { textScaleCap } from '@/components/ui/a11y';
import { drawnGrowth, nextWholeWordsFactor, plainTextOf, splitsAWord, type DrawnLine } from '@/lib/wholeWords';

const settled = new Map<string, number>();
function remember(key: string, factor: number): void {
  if (settled.size > 300) settled.clear();
  settled.set(key, factor);
}

type FlatStyle = { fontSize?: number; lineHeight?: number; fontFamily?: string };

export type WholeWordsTextProps = TextProps & {
  /** A tab row's shared size factor (useWholeWordsRow); omit for a title that sizes itself. */
  wordsFactor?: number;
  /** With wordsFactor: told when this label split a word at that factor. */
  onWordSplit?: (atFactor: number) => void;
  /** Told when a word still splits at the smallest size allowed (the normal-text size): the caller can give it room. */
  onNoFit?: () => void;
  /** Tells apart two places that draw the same words (the page title beside the buttons, or on its own line). */
  wordsKey?: string;
  /** With onNoFit: give up at the FIRST split instead of shrinking (a page title beside buttons moves to its own line
   * at once, at full size; on Android a chain of shrink steps stopped early and left "Exercise / s"). */
  noFitAtOnce?: boolean;
};

export function WholeWordsText({ wordsFactor, onWordSplit, onNoFit, wordsKey, noFitAtOnce, ...props }: WholeWordsTextProps) {
  const { width, fontScale } = useWindowDimensions();
  const flat = (StyleSheet.flatten(props.style) ?? {}) as FlatStyle;
  const base = typeof flat.fontSize === 'number' ? flat.fontSize : 14;
  // The screen's own cap wins; else the cap of the ORIGINAL size (a smaller size must not move to a bigger tier).
  const cap = props.maxFontSizeMultiplier ?? textScaleCap(base);
  const growth = drawnGrowth(fontScale, cap);
  const words = plainTextOf(props.children);
  const key = `${wordsKey ?? ''}|${words ?? ''}|${flat.fontFamily ?? ''}|${base}|${Math.round(width)}|${fontScale}`;
  const controlled = wordsFactor != null;

  const [own, setOwn] = useState(() => ({ key, f: settled.get(key) ?? 1 }));
  if (!controlled && own.key !== key) setOwn({ key, f: settled.get(key) ?? 1 });
  const factor = controlled ? wordsFactor : own.key === key ? own.f : (settled.get(key) ?? 1);

  // The lines the phone reported and the box it gave the text: a split counts only when the lines need more room than
  // the box (Android can report "Summar / y" for a label sized to its own words while it draws "Summary" whole).
  const seen = useRef<{ lines: readonly DrawnLine[] | null; box: number | null; at: string }>({ lines: null, box: null, at: '' });
  // Lines measured at another size or width are stale: forget them, so a decision never mixes old lines with a new
  // size (that shrank one step too far, or moved a title after a turn of the phone). The box is kept: a stretched
  // title's box does not change, so no new onLayout would come.
  const at = `${key}|${factor}`;
  if (seen.current.at !== at) seen.current = { lines: null, box: seen.current.box, at };
  const decide = () => {
    const { lines, box } = seen.current;
    if (words == null || lines == null || box == null) return;
    // The box check only on Android: the false report is Android's, and the iPhone's line widths leave out side room,
    // so a real "Se / t" in a 28 dp column measured narrower than its box there (run 48865926909).
    if (!splitsAWord(lines, words, Platform.OS === 'android' ? box : undefined)) {
      if (!controlled) remember(key, factor);
      return;
    }
    if (controlled) {
      onWordSplit?.(factor);
      return;
    }
    if (noFitAtOnce && onNoFit) {
      onNoFit();
      return;
    }
    const next = nextWholeWordsFactor(factor, growth);
    if (next == null) {
      remember(key, factor);
      onNoFit?.();
    } else setOwn((o) => (o.key === key && o.f === factor ? { key, f: next } : o));
  };
  const decideNow = useRef(decide);
  decideNow.current = decide;

  const userOnTextLayout = props.onTextLayout;
  const onTextLayout = useCallback(
    (e: NativeSyntheticEvent<TextLayoutEventData>) => {
      userOnTextLayout?.(e);
      seen.current.lines = e.nativeEvent.lines;
      decideNow.current();
    },
    [userOnTextLayout],
  );
  const userOnLayout = props.onLayout;
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      userOnLayout?.(e);
      seen.current.box = e.nativeEvent.layout.width;
      decideNow.current();
    },
    [userOnLayout],
  );

  // Not plain words, or normal text: nothing to guard.
  if (words == null || growth <= 1) return <Text {...props} />;
  const shrunk: FlatStyle | null =
    factor < 1
      ? { fontSize: base * factor, ...(typeof flat.lineHeight === 'number' ? { lineHeight: flat.lineHeight * factor } : null) }
      : null;
  return <Text {...props} style={shrunk ? [props.style, shrunk] : props.style} maxFontSizeMultiplier={cap} onTextLayout={onTextLayout} onLayout={onLayout} />;
}

const rowSettled = new Map<string, number>();

/**
 * One size for a whole row of tab labels: the smallest any label needs so none splits a word. `rowKey` names the
 * row's labels; `fontSize` is the labels' size. Pass the result's factor and onWordSplit to each WholeWordsText.
 */
export function useWholeWordsRow(rowKey: string, fontSize: number, cap?: number): { factor: number; onWordSplit: (atFactor: number) => void } {
  const { width, fontScale } = useWindowDimensions();
  const growth = drawnGrowth(fontScale, cap ?? textScaleCap(fontSize));
  const key = `${rowKey}|${fontSize}|${Math.round(width)}|${fontScale}`;
  const [row, setRow] = useState(() => ({ key, f: rowSettled.get(key) ?? 1 }));
  if (row.key !== key) setRow({ key, f: rowSettled.get(key) ?? 1 });
  const factor = growth <= 1 ? 1 : row.key === key ? row.f : (rowSettled.get(key) ?? 1);
  const onWordSplit = useCallback(
    (atFactor: number) => {
      setRow((r) => {
        if (r.key !== key || r.f !== atFactor) return r;
        const next = nextWholeWordsFactor(atFactor, growth);
        if (next == null) return r;
        if (rowSettled.size > 300) rowSettled.clear();
        rowSettled.set(key, next);
        return { key, f: next };
      });
    },
    [key, growth],
  );
  return { factor, onWordSplit };
}
