/**
 * A very small renderer for tests: it draws a real page of the app in Node and lets a test read it, tap it and type in
 * it. The test lane has no React Native render, so the element tree is walked here and each function component runs
 * with this file's own hooks. The native parts (react-native, the icons, the kit's buttons) are the stand-ins below:
 * plain host elements, taken by a test with vi.mock. Its own tests: the end of test/onboarding/drawnSignIn.test.ts.
 *
 * Not here: class components, Suspense, layout, colours. A page is drawn again as a whole after each change of state.
 */
import { createRequire } from 'node:module';

import * as ReactModule from 'react';
import { createElement, type ReactElement, type ReactNode } from 'react';

type Props = Record<string, unknown>;
type Clean = (() => void) | void;
interface Effect {
  layout: boolean;
  run: () => Clean;
  deps: readonly unknown[] | undefined;
  clean: Clean;
  due: boolean;
}
interface Hook {
  value?: unknown;
  deps?: readonly unknown[];
  set?: (next: unknown) => void;
  effect?: Effect;
}
interface Fiber {
  type: unknown;
  key: string;
  props: Props;
  /** The words of a text node; null for every other node. */
  words: string | null;
  hooks: Hook[];
  kids: Fiber[];
  contexts: Map<unknown, unknown>;
  dead: boolean;
  /** What a `ref` of a host element holds. */
  handle?: Props;
  ref?: unknown;
}

// ------------------------------------------------------------------ the hooks

const INTERNALS = '__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE';
type Slot = { H: unknown };
/** The app and zustand can each load their own copy of React; the hooks of both come here. */
function slots(): Slot[] {
  const found = new Set<Slot>();
  const add = (m: unknown): void => {
    const s = (m as Record<string, Slot | undefined>)[INTERNALS];
    if (s) found.add(s);
  };
  add(ReactModule);
  const need = createRequire(import.meta.url);
  add(need('react'));
  try {
    add(createRequire(need.resolve('zustand'))('react'));
  } catch {
    // quiet: no zustand beside this file: one copy of React is all there is.
  }
  return [...found];
}
const SLOTS = slots();
// Taken before a test makes the clock false: waiting for a dynamic import needs the real one.
const realTurn = setImmediate;
const realTimeout = setTimeout;

const same = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined): boolean =>
  a !== undefined && b !== undefined && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

let now: { fiber: Fiber; at: number; changed: () => void; again: boolean } | null = null;
let ids = 0;

function hook(make: () => Hook): Hook {
  if (!now) throw new Error('draw: a hook ran outside a component');
  const { fiber } = now;
  const i = now.at++;
  if (!fiber.hooks[i]) fiber.hooks[i] = make();
  return fiber.hooks[i];
}

function reducer(reduce: (s: unknown, a: unknown) => unknown, first: () => unknown): [unknown, (a: unknown) => void] {
  const owner = now as NonNullable<typeof now>;
  const { fiber, changed } = owner;
  const h = hook(() => {
    const made: Hook = { value: first() };
    made.set = (action) => {
      if (fiber.dead) return;
      const next = reduce(made.value, action);
      if (Object.is(next, made.value)) return;
      made.value = next;
      if (now?.fiber === fiber) now.again = true;
      else changed();
    };
    return made;
  });
  return [h.value, h.set as (a: unknown) => void];
}

function effect(layout: boolean, run: () => Clean, deps?: readonly unknown[]): void {
  const h = hook(() => ({ effect: { layout, run, deps: undefined, clean: undefined, due: true } }));
  const e = h.effect as Effect;
  if (!e.due && same(e.deps, deps)) return;
  Object.assign(e, { run, deps, due: true });
}

function memo<T>(make: () => T, deps?: readonly unknown[]): T {
  const h = hook(() => ({}));
  if (!same(h.deps, deps)) {
    h.value = make();
    h.deps = deps;
  }
  return h.value as T;
}

function readContext(context: unknown): unknown {
  const at = now as NonNullable<typeof now>;
  return at.fiber.contexts.has(context) ? at.fiber.contexts.get(context) : (context as { _currentValue: unknown })._currentValue;
}

const step = (s: unknown, a: unknown): unknown => (typeof a === 'function' ? (a as (x: unknown) => unknown)(s) : a);

const HOOKS = {
  useState: (first: unknown) => reducer(step, () => (typeof first === 'function' ? (first as () => unknown)() : first)),
  useReducer: (r: (s: unknown, a: unknown) => unknown, first: unknown, init?: (x: unknown) => unknown) => reducer(r, () => (init ? init(first) : first)),
  useRef: (first: unknown) => hook(() => ({ value: { current: first } })).value,
  useMemo: memo,
  useCallback: (f: unknown, deps?: readonly unknown[]) => memo(() => f, deps),
  useEffect: (run: () => Clean, deps?: readonly unknown[]) => effect(false, run, deps),
  useLayoutEffect: (run: () => Clean, deps?: readonly unknown[]) => effect(true, run, deps),
  useInsertionEffect: (run: () => Clean, deps?: readonly unknown[]) => effect(true, run, deps),
  useImperativeHandle: (ref: unknown, make: () => unknown, deps?: readonly unknown[]) =>
    effect(
      true,
      () => {
        setRef(ref, make());
        return () => setRef(ref, null);
      },
      deps,
    ),
  useSyncExternalStore: (subscribe: (f: () => void) => () => void, read: () => unknown): unknown => {
    const value = read();
    const [, drawAgain] = reducer((n) => (n as number) + 1, () => 0);
    const latest = hook(() => ({ value: { current: { value, read } } })).value as { current: { value: unknown; read: () => unknown } };
    latest.current = { value, read };
    const look = (): void => {
      if (!Object.is(latest.current.read(), latest.current.value)) drawAgain(null);
    };
    effect(
      true,
      () => {
        const stop = subscribe(look);
        look();
        return stop;
      },
      [subscribe],
    );
    return value;
  },
  useContext: readContext,
  readContext,
  use: (x: unknown): unknown => {
    if (x && typeof (x as { then?: unknown }).then === 'function') throw new Error('draw: use(promise) is not supported');
    return readContext(x);
  },
  useId: () => hook(() => ({ value: `:draw-${++ids}:` })).value,
  useTransition: () => {
    hook(() => ({}));
    return [false, (f: () => void): void => f()];
  },
  useDeferredValue: (x: unknown): unknown => x,
  useDebugValue: (): void => undefined,
};

function setRef(ref: unknown, value: unknown): void {
  if (typeof ref === 'function') (ref as (v: unknown) => void)(value);
  else if (ref && typeof ref === 'object') (ref as { current: unknown }).current = value;
}

// ------------------------------------------------------------------ the walk

const KIND = {
  fragment: Symbol.for('react.fragment'),
  strict: Symbol.for('react.strict_mode'),
  suspense: Symbol.for('react.suspense'),
  profiler: Symbol.for('react.profiler'),
  memo: Symbol.for('react.memo'),
  forward: Symbol.for('react.forward_ref'),
  context: Symbol.for('react.context'),
  consumer: Symbol.for('react.consumer'),
};
const THROUGH: readonly unknown[] = [KIND.fragment, KIND.strict, KIND.suspense, KIND.profiler];

class Page {
  root: Fiber | null = null;
  failed: unknown = null;
  private waiting = false;
  private working = false;
  private gone: Fiber[] = [];
  constructor(private element: ReactElement) {}

  /** A state changed: every change of the same moment is drawn one time. */
  changed = (): void => {
    if (this.waiting) return;
    this.waiting = true;
    void Promise.resolve().then(() => {
      try {
        this.drawIfDue();
      } catch (e) {
        this.failed ??= e;
      }
    });
  };

  drawIfDue(): void {
    if (this.working) return;
    for (let i = 0; this.waiting; i += 1) {
      if (i > 100) throw new Error('draw: the page never comes to rest (a state changes at every draw)');
      this.waiting = false;
      if (this.root) this.drawAll();
    }
  }

  drawAll(element: ReactElement = this.element): void {
    this.element = element;
    this.working = true;
    try {
      const [root] = this.kids([element], this.root ? [this.root] : [], new Map());
      this.root = root ?? null;
      this.commit();
    } finally {
      this.working = false;
    }
  }

  unmount(): void {
    if (this.root) this.remove(this.root);
    this.root = null;
    this.commit();
  }

  private kids(nodes: readonly unknown[], before: Fiber[], contexts: Map<unknown, unknown>): Fiber[] {
    const left = new Map(before.map((f) => [f.key, f]));
    const out: Fiber[] = [];
    nodes.forEach((node, i) => {
      if (node == null || typeof node === 'boolean') return;
      const isText = typeof node === 'string' || typeof node === 'number';
      const el = isText ? null : Array.isArray(node) ? { type: KIND.fragment, key: null, props: { children: node as unknown } } : (node as { type: unknown; key: string | null; props: Props });
      if (el && !('type' in el && 'props' in el)) throw new Error(`draw: this can not be drawn: ${JSON.stringify(node)}`);
      const type = el ? el.type : 'words';
      const key = el?.key != null ? `$${el.key}` : `#${i}`;
      const old = left.get(key);
      const kept = old && old.type === type && (old.words !== null) === isText ? old : null;
      if (kept) left.delete(key);
      const f: Fiber = kept ?? { type, key, props: {}, words: null, hooks: [], kids: [], contexts, dead: false };
      f.contexts = contexts;
      f.words = isText ? String(node) : null;
      f.props = (el?.props ?? {}) as Props;
      if (el) this.open(f);
      out.push(f);
    });
    for (const f of left.values()) this.remove(f);
    return out;
  }

  private open(f: Fiber): void {
    const list = (c: unknown): readonly unknown[] => (Array.isArray(c) ? (c as unknown[]) : [c]);
    let { type } = f;
    if (typeof type === 'string') {
      const c = f.props.children;
      f.ref = f.props.ref;
      // A Pressable's children can be a function of "pressed".
      f.kids = this.kids(list(typeof c === 'function' ? (c as (s: { pressed: boolean }) => unknown)({ pressed: false }) : c), f.kids, f.contexts);
      return;
    }
    if (THROUGH.includes(type)) {
      f.kids = this.kids(list(f.props.children), f.kids, f.contexts);
      return;
    }
    const kindOf = (t: unknown): unknown => (t && typeof t === 'object' ? (t as { $$typeof?: unknown }).$$typeof : null);
    if (kindOf(type) === KIND.context) {
      f.kids = this.kids(list(f.props.children), f.kids, new Map(f.contexts).set(type, f.props.value));
      return;
    }
    while (kindOf(type) === KIND.memo) type = (type as { type: unknown }).type;
    if (kindOf(type) === KIND.consumer) {
      const context = (type as { _context: unknown })._context;
      const child = f.props.children as (v: unknown) => unknown;
      f.kids = this.kids([this.call(f, () => child(readContext(context)))], f.kids, f.contexts);
      return;
    }
    if (kindOf(type) === KIND.forward) {
      const { render } = type as { render: (p: Props, ref: unknown) => unknown };
      f.kids = this.kids([this.call(f, () => render(f.props, f.props.ref ?? null))], f.kids, f.contexts);
      return;
    }
    if (typeof type !== 'function') throw new Error(`draw: this type can not be drawn: ${String(type)}`);
    if ((type as { prototype?: { isReactComponent?: unknown } }).prototype?.isReactComponent) throw new Error('draw: class components are not supported');
    const part = type as (p: Props) => unknown;
    f.kids = this.kids([this.call(f, () => part(f.props))], f.kids, f.contexts);
  }

  private call(fiber: Fiber, run: () => unknown): unknown {
    const outer = now;
    const kept = SLOTS.map((s) => s.H);
    for (const s of SLOTS) s.H = HOOKS;
    try {
      for (let i = 0; ; i += 1) {
        if (i > 25) throw new Error('draw: a component changes its state at every draw');
        now = { fiber, at: 0, changed: this.changed, again: false };
        const drawn = run();
        if (!now.again) return drawn;
      }
    } finally {
      now = outer;
      SLOTS.forEach((s, i) => {
        s.H = kept[i];
      });
    }
  }

  private remove(f: Fiber): void {
    for (const k of f.kids) this.remove(k);
    f.dead = true;
    this.gone.push(f);
  }

  private commit(): void {
    const live: Fiber[] = [];
    const walk = (f: Fiber): void => {
      f.kids.forEach(walk);
      live.push(f);
    };
    if (this.root) walk(this.root);
    const effects = (f: Fiber): Effect[] => f.hooks.flatMap((h) => (h.effect ? [h.effect] : []));
    const gone = this.gone;
    this.gone = [];
    for (const layout of [true, false]) {
      for (const f of gone) {
        for (const e of effects(f)) if (e.layout === layout && e.clean) e.clean();
        if (layout && f.ref) setRef(f.ref, null);
      }
      const due = live.flatMap(effects).filter((e) => e.layout === layout && e.due);
      for (const e of due) {
        if (e.clean) e.clean();
        e.clean = undefined;
      }
      if (layout)
        for (const f of live) {
          if (typeof f.type !== 'string' || !f.ref || f.handle) continue;
          const none = (): void => undefined;
          f.handle = { focus: none, blur: none, clear: none, scrollTo: none, scrollToEnd: none, measure: none, measureInWindow: none, setNativeProps: none };
          setRef(f.ref, f.handle);
        }
      for (const e of due) {
        e.due = false;
        e.clean = e.run();
      }
    }
  }
}

// ------------------------------------------------------------------ what a test uses

export interface Drawn {
  /** Every string on the page, top to bottom, one for each text part. */
  words: () => string[];
  /** The same as one text, a line for each part. */
  text: () => string;
  has: (testID: string) => boolean;
  /** The properties of the host element with this testID; an error when it is not on the page. */
  byId: (testID: string) => Props;
  /** Taps the button with this testID, or with exactly this label. A button that is off, or not there, is an error. */
  tap: (idOrLabel: string) => Promise<void>;
  /** Types in the box with this testID or label; a box that is off, or not there, is an error. */
  type: (idOrLabel: string, text: string) => Promise<void>;
  /** What stands in the box with this testID or label. */
  value: (idOrLabel: string) => unknown;
  /** The words of each part that Android reads out by itself when it changes (a live region). */
  live: () => string[];
  /** Draws the page with new properties. */
  redraw: (element: ReactElement) => Promise<void>;
  /** Lets every answer that is ready arrive. The false clock does not move. */
  settle: () => Promise<void>;
  /** Waits (real time, at most 10 s) until this is true, for example for a part that loads late. */
  until: (what: () => boolean) => Promise<void>;
  unmount: () => void;
}

export function draw(element: ReactElement): Drawn {
  const page = new Page(element);
  page.drawAll();
  page.drawIfDue();
  const check = (): void => {
    if (page.failed) throw page.failed;
  };
  const hosts = (): Fiber[] => {
    const out: Fiber[] = [];
    const walk = (f: Fiber): void => {
      if (typeof f.type === 'string' && f.words === null) out.push(f);
      f.kids.forEach(walk);
    };
    if (page.root) walk(page.root);
    return out;
  };
  const said = (f: Fiber): string => f.words ?? f.kids.map(said).join('');
  const words = (): string[] => {
    const out: string[] = [];
    const walk = (f: Fiber): void => {
      if (f.type === 'Text') out.push(said(f));
      else if (f.words !== null) throw new Error(`draw: "${f.words}" stands outside a Text`);
      else f.kids.forEach(walk);
    };
    if (page.root) walk(page.root);
    return out.filter((w) => w !== '');
  };
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 12; i += 1) {
      await new Promise<void>((go) => void realTurn(go));
      page.drawIfDue();
      check();
    }
  };
  const find = (idOrLabel: string, prop: 'onPress' | 'onChangeText'): Fiber => {
    const all = hosts().filter((f) => typeof f.props[prop] === 'function');
    const hits = all.filter((f) => f.props.testID === idOrLabel);
    const use = hits.length > 0 ? hits : all.filter((f) => f.props.accessibilityLabel === idOrLabel || (prop === 'onPress' && said(f) === idOrLabel));
    if (use.length !== 1) throw new Error(`draw: ${use.length} parts for "${idOrLabel}" on this page:\n${words().join('\n')}`);
    return use[0];
  };
  return {
    words,
    text: () => words().join('\n'),
    has: (testID) => hosts().some((f) => f.props.testID === testID),
    byId: (testID) => {
      const f = hosts().find((x) => x.props.testID === testID);
      if (!f) throw new Error(`draw: no "${testID}" on this page:\n${words().join('\n')}`);
      return f.props;
    },
    live: () => hosts().filter((f) => f.props.accessibilityLiveRegion === 'polite' || f.props.accessibilityLiveRegion === 'assertive').map(said),
    tap: async (idOrLabel) => {
      // TF-464: a part whose own module still loads stands there with its name and no tap yet (Apple's button). A person
      // taps when it answers. One that never answers is still an error, from `find`.
      const deaf = (): boolean => hosts().some((f) => f.props.testID === idOrLabel) && !hosts().some((f) => f.props.testID === idOrLabel && typeof f.props.onPress === 'function');
      for (let i = 0; i < 500 && deaf(); i += 1) {
        await new Promise<void>((go) => void realTimeout(go, 10));
        await settle();
      }
      const { props } = find(idOrLabel, 'onPress');
      if (props.disabled === true) throw new Error(`draw: "${idOrLabel}" is off`);
      (props.onPress as () => void)();
      await settle();
    },
    type: async (idOrLabel, text) => {
      const { props } = find(idOrLabel, 'onChangeText');
      if (props.editable === false) throw new Error(`draw: the box "${idOrLabel}" is off`);
      (props.onChangeText as (t: string) => void)(text);
      await settle();
    },
    value: (idOrLabel) => find(idOrLabel, 'onChangeText').props.value,
    redraw: async (next) => {
      page.drawAll(next);
      await settle();
    },
    settle,
    until: async (what) => {
      for (let i = 0; i < 1000; i += 1) {
        await settle();
        if (what()) return;
        await new Promise<void>((go) => void realTimeout(go, 10));
      }
      throw new Error(`draw: this never came:\n${words().join('\n')}`);
    },
    unmount: () => {
      page.unmount();
      check();
    },
  };
}

// ------------------------------------------------------------------ the phone

type NetState = { isConnected: boolean; isInternetReachable: boolean };
const appState = new Set<(s: string) => void>();
const netState = new Set<(s: NetState) => void>();
const backTaps: (() => boolean)[] = [];
const storage = new Map<string, string>();

/** The made-up phone: a test sets it and reads it. */
export const phone = {
  os: 'android' as 'android' | 'ios',
  online: true,
  storage,
  /** Every link that was opened (WhatsApp, Settings). */
  opened: [] as string[],
  alerts: [] as { title: string; body: string; buttons: string[] }[],
  reset: (): void => {
    Object.assign(phone, { os: 'android', online: true, opened: [], alerts: [] });
    storage.clear();
  },
  setOnline: (on: boolean): void => {
    phone.online = on;
    for (const f of [...netState]) f({ isConnected: on, isInternetReachable: on });
  },
  /** The app goes behind another app ('background') or comes back ('active'). */
  front: (state: 'active' | 'background'): void => {
    for (const f of [...appState]) f(state);
  },
  /** Android's Back. True when the page took it. */
  back: (): boolean => [...backTaps].reverse().some((f) => f()),
};

const listen = <T>(set: Set<T>, f: T): (() => void) => {
  set.add(f);
  return () => void set.delete(f);
};

/** vi.mock('@react-native-community/netinfo', async () => (await import('../helpers/draw')).netInfoPart()) */
export function netInfoPart(): { default: Props } {
  const state = (): NetState => ({ isConnected: phone.online, isInternetReachable: phone.online });
  return {
    default: {
      fetch: async () => state(),
      addEventListener: (f: (s: NetState) => void) => {
        const stop = listen(netState, f);
        f(state());
        return stop;
      },
    },
  };
}

/**
 * vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart())
 * In this lane react-native, the phone's storage, expo-image and other native packages are ONE stand-in file
 * (vitest.config.ts), so this part carries the calls of all of them.
 */
export function nativePart(more: Props = {}): Props {
  const none = (): void => undefined;
  const parts: Props = {};
  for (const p of ['View', 'Text', 'TextInput', 'ScrollView', 'Pressable', 'ActivityIndicator', 'Switch', 'KeyboardAvoidingView', 'Image', 'InputAccessoryView', 'Modal']) parts[p] = p;
  const store: Props = {
    getItem: async (k: string) => storage.get(k) ?? null,
    setItem: async (k: string, v: string) => void storage.set(k, v),
    removeItem: async (k: string) => void storage.delete(k),
    multiRemove: async (keys: readonly string[]) => keys.forEach((k) => storage.delete(k)),
    multiGet: async (keys: readonly string[]) => keys.map((k) => [k, storage.get(k) ?? null]),
    getAllKeys: async () => [...storage.keys()],
  };
  const known: Props = {
    ...parts,
    ...store,
    AccessibilityInfo: { announceForAccessibility: none, isReduceMotionEnabled: async () => false, isScreenReaderEnabled: async () => false, addEventListener: () => ({ remove: none }) },
    Alert: {
      alert: (title: string, body: string, buttons: { text: string }[] = []) => void phone.alerts.push({ title, body, buttons: buttons.map((b) => b.text) }),
    },
    AppState: { currentState: 'active', addEventListener: (_: string, f: (s: string) => void) => ({ remove: listen(appState, f) }) },
    BackHandler: {
      addEventListener: (_: string, f: () => boolean) => {
        backTaps.push(f);
        return { remove: () => void backTaps.splice(backTaps.indexOf(f), 1) };
      },
    },
    Dimensions: { get: () => ({ width: 360, height: 800, fontScale: 1, scale: 3 }), addEventListener: () => ({ remove: none }) },
    Keyboard: { dismiss: none, addListener: () => ({ remove: none }) },
    Linking: {
      openURL: async (u: string) => void phone.opened.push(u),
      openSettings: async () => void phone.opened.push('settings'),
      canOpenURL: async () => true,
      getInitialURL: async () => null,
      addEventListener: () => ({ remove: none }),
    },
    Platform: {
      get OS() {
        return phone.os;
      },
      Version: 34,
      select: (o: Props) => o[phone.os] ?? o.default,
    },
    StyleSheet: { create: (s: unknown) => s, flatten: (s: unknown) => s, hairlineWidth: 1, absoluteFill: {} },
    useWindowDimensions: () => ({ width: 360, height: 800, fontScale: 1, scale: 3 }),
    useColorScheme: () => 'dark',
    ...more,
  };
  const stub: unknown = new Proxy(
    {},
    {
      has: () => true,
      get: (_, k) => {
        if (k === '__esModule') return true;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (k === 'default') return { ...store, ...more };
        return k in known ? known[k] : async () => null;
      },
    },
  );
  return stub as Props;
}

type ButtonProps = { label: string; onPress?: () => void; disabled?: boolean; loading?: boolean; testID?: string; accessibilityLabel?: string };
const Button = (p: ButtonProps): ReactElement =>
  createElement('Pressable', { testID: p.testID, onPress: p.onPress, disabled: Boolean(p.disabled || p.loading), accessibilityLabel: p.accessibilityLabel ?? p.label } as object, createElement('Text', null, p.label));
type BoxProps = { children?: ReactNode; title?: string; footer?: ReactNode; visible?: boolean; onBack?: () => void };
const Box = (p: BoxProps): ReactElement => createElement('View', null, p.children);

/** The kit's buttons, cards and pages with their words and their "off" state. For '@/components/ui'. */
export function kitPart(): Props {
  return {
    PrimaryButton: Button,
    GhostButton: Button,
    IconButton: (p: { accessibilityLabel: string; onPress?: () => void; testID?: string }) => createElement('Pressable', { testID: p.testID, onPress: p.onPress, accessibilityLabel: p.accessibilityLabel } as object),
    Card: Box,
    Icon: () => null,
    Screen: (p: BoxProps) =>
      createElement(
        'View',
        null,
        p.onBack ? createElement('Pressable', { testID: 'screen-back', onPress: p.onBack } as object) : null,
        p.title ? createElement('Text', null, p.title) : null,
        p.children,
      ),
    Sheet: (p: BoxProps) => (p.visible ? createElement('View', null, p.title ? createElement('Text', null, p.title) : null, p.children, p.footer) : null),
    ConfirmSheet: (p: { visible: boolean; title: string; body: string; confirmLabel: string; onConfirm: () => void }) =>
      p.visible ? createElement('View', null, createElement('Text', null, p.title), createElement('Text', null, p.body), createElement(Button, { label: p.confirmLabel, onPress: p.onConfirm })) : null,
  };
}

/** For 'react-native-reanimated': the parts with no movement. */
export function motionPart(): Props {
  const move: Props = {};
  move.duration = () => move;
  move.delay = () => move;
  return { default: { View: 'View', Text: 'Text', ScrollView: 'ScrollView', createAnimatedComponent: (c: unknown) => c }, FadeIn: move, FadeOut: move };
}

/** A small store with this first state, for a store file of the app: { useAccount: await storePart({ ... }) }. */
export async function storePart<T extends object>(state: T): Promise<unknown> {
  const { create } = await import('zustand');
  return create<T>()(() => state);
}
