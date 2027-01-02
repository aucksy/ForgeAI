/** F153 Gym feed: who likes a post. A tap on a name opens the profile. */
import { SheetRow, Sheet } from '@/components/ui';

import { FeedFace } from './FeedFace';
import type { FeedAround } from './FeedPost';
import type { FeedPost } from './feedTypes';
import { FEED_WORDS } from './feedWords';

export function FeedLikersSheet({ post, around, onPerson, onClose }: { post: FeedPost | null; around: FeedAround; onPerson: (person: number) => void; onClose: () => void }) {
  const names = (post?.likers ?? []).flatMap((id) => {
    const name = id === around.me.person ? around.me.name : around.people[String(id)]?.name;
    return name ? [{ id, name }] : [];
  });
  return (
    <Sheet visible={post != null} title={FEED_WORDS.post.likers} onClose={onClose}>
      {names.map((p) => (
        <SheetRow key={p.id} label={p.name} leading={<FeedFace name={p.name} uri={around.faceOf(p.id)} size={36} />} onPress={() => onPerson(p.id)} testID={`feed-liker-${p.id}`} />
      ))}
    </Sheet>
  );
}
