/**
 * The spoken name and "busy" state of a button that can load (R-1159). React Native on Android writes nothing when the
 * state goes from { busy: true } back to undefined, or when there is no label, so the button stayed "busy" for a
 * screen reader. So after the first loading the button always passes its label and an explicit true or false. Before
 * it, nothing changes.
 */
import { useRef } from 'react';

export function busyName(p: { loading: boolean; wasLoading: boolean; label: string; given?: string }) {
  if (!p.loading && !p.wasLoading) return { accessibilityLabel: p.given, accessibilityState: undefined };
  return { accessibilityLabel: p.given ?? p.label, accessibilityState: { busy: p.loading } };
}

/** `label` is the visible word; `given` the spoken name when the caller has one. Spread the answer on the button. */
export function useBusyName(label: string, loading = false, given?: string) {
  const was = useRef(false);
  if (loading) was.current = true;
  return busyName({ loading, wasLoading: was.current, label, given });
}
