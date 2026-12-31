/** F153 Gym feed: the pop-up sheets of a post and of a person, for each page that shows posts: likers, menu, report, block. */
import { useCallback, useMemo, useState } from 'react';

import { ConfirmSheet } from '@/components/ui';

import { FeedLikersSheet } from './FeedLikersSheet';
import type { FeedAround } from './FeedPost';
import { FeedPostMenu, type FeedMenuAction } from './FeedPostMenu';
import { FeedReportSheet } from './FeedReportSheet';
import type { FeedPost, FeedReportAnswer, FeedReportReason } from './feedTypes';
import { blockAsk, FEED_WORDS } from './feedWords';

export interface FeedSheetActions {
  person: (person: number) => void;
  /** Both ask their own question, once the menu slid away. */
  openMine: (post: FeedPost) => void;
  hide: (post: FeedPost) => void;
  write: () => void;
  settings: () => void;
  report: (about: { person: number; post: FeedPost | null }, reason: FeedReportReason) => void | Promise<FeedReportAnswer | null>;
  block: (person: number) => void;
}

type About = { person: number; name: string; post: FeedPost | null };
type Open = { kind: 'likers'; post: FeedPost } | ({ kind: 'menu' | 'report' | 'block' } & About);

/** Let one sheet slide away before the next slides up (FeedMenu.tsx waits as long). */
const SLIDE_MS = 260;

export function useFeedSheets(around: FeedAround, act: FeedSheetActions) {
  const [open, setOpen] = useState<Open | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const next = (o: Open): void => {
    setOpen(null);
    setTimeout(() => setOpen(o), SLIDE_MS);
  };
  const then = (f: () => void) => (): void => {
    setOpen(null);
    f();
  };
  const nameOf = (person: number): string => (person === around.me.person ? around.me.name : (around.people[String(person)]?.name ?? 'A member'));
  const show = useMemo(
    () => ({
      likers: (post: FeedPost) => setOpen({ kind: 'likers', post }),
      menu: (post: FeedPost) => setOpen({ kind: 'menu', person: post.person, name: '', post }),
      menuPerson: (person: number, name: string) => setOpen({ kind: 'menu', person, name, post: null }),
    }),
    [],
  );
  const about = open && open.kind !== 'likers' ? { person: open.person, name: open.name || nameOf(open.person), post: open.post } : null;
  const own = about?.person === around.me.person;
  const pick = (a: FeedMenuAction): void => {
    if (!about) return;
    const { post } = about;
    if (a === 'report' || a === 'block') next({ kind: a, ...about });
    else if (a === 'write') then(act.write)();
    else if (a === 'settings') then(act.settings)();
    else if (post) {
      setOpen(null);
      setTimeout(() => (a === 'hide' ? act.hide(post) : act.openMine(post)), SLIDE_MS);
    }
  };
  const ask = blockAsk(about?.name ?? '');
  const kind = open?.kind;
  const node = (
    <>
      <FeedLikersSheet
        post={open?.kind === 'likers' ? open.post : null}
        around={around}
        onClose={close}
        onPerson={(p) => then(() => act.person(p))()}
      />
      <FeedPostMenu about={kind === 'menu' ? (own ? 'own' : about?.post ? 'post' : 'person') : null} name={about?.name ?? ''} onPick={pick} onClose={close} />
      <FeedReportSheet
        about={kind === 'report' ? (about?.post ? 'post' : 'person') : null}
        name={about?.name ?? ''}
        onSend={(reason) => (about ? act.report({ person: about.person, post: about.post }, reason) : undefined)}
        onBlock={() => about && next({ kind: 'block', ...about })}
        onClose={close}
      />
      <ConfirmSheet visible={kind === 'block'} title={ask.title} body={ask.body} confirmLabel={FEED_WORDS.block.yes} cancelLabel={FEED_WORDS.block.no} destructive onConfirm={then(() => about && act.block(about.person))} onCancel={close} />
    </>
  );
  return { ...show, node };
}
