/** F153 Gym feed: the menu of a post or of a person. Own post: hide it, open the workout, or the settings. */
import { Sheet, SheetRow } from '@/components/ui';

import { blockName, FEED_WORDS } from './feedWords';

export type FeedMenuAction = 'report' | 'block' | 'write' | 'hide' | 'openMine' | 'settings';

export function FeedPostMenu({ about, name, onPick, onClose }: { about: 'post' | 'own' | 'person' | null; name: string; onPick: (a: FeedMenuAction) => void; onClose: () => void }) {
  const w = FEED_WORDS.menu;
  const rows: { label: string; action: FeedMenuAction }[] =
    about === 'own'
      ? [
          { label: w.hide, action: 'hide' },
          { label: w.openMine, action: 'openMine' },
          { label: w.settings, action: 'settings' },
        ]
      : [
          { label: about === 'person' ? w.reportPerson : w.reportPost, action: 'report' },
          { label: blockName(name), action: 'block' },
          { label: w.write, action: 'write' },
        ];
  return (
    <Sheet visible={about != null} title={name} onClose={onClose}>
      {rows.map((r) => (
        <SheetRow key={r.action} label={r.label} onPress={() => onPick(r.action)} testID={`feed-menu-${r.action}`} />
      ))}
    </Sheet>
  );
}
