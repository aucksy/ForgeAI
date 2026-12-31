/**
 * "Share routine" / "Share folder" (Phase 4): as text anyone can read, or as a file another
 * ForgeAI member opens with "Import a routine file".
 */
import { Text } from 'react-native';

import type { PlanDayFull } from '@/db/repos/planRepo';
import { color, space, type } from '@/theme/tokens';
import { tell } from '@/lib/tell';

import { shareRoutinesAsFile, shareRoutinesAsText } from '../services/routineShare';
import { Glyph } from './TrackerGlyph';
import { SheetRow, TrackerSheet } from './TrackerSheet';

export function ShareRoutineSheet({
  visible,
  folder,
  routines,
  onClose,
}: {
  visible: boolean;
  /** The folder's name when a whole folder is shared, else null. */
  folder: string | null;
  routines: readonly PlanDayFull[];
  onClose: () => void;
}) {
  const fail = () => void tell('Could not share', 'Something went wrong. Please try again.');
  const title = folder ? `Share ${folder}` : `Share ${routines[0]?.name ?? 'routine'}`;
  return (
    <TrackerSheet
      visible={visible}
      title={title}
      subtitle="Text that anyone can read, or a file for another MettleUp member."
      onClose={onClose}
    >
      <SheetRow
        label="Send as text"
        leading={<Glyph name="list" size={20} color={color.accent} />}
        onPress={() => {
          onClose();
          void shareRoutinesAsText(folder, routines).catch(fail);
        }}
      />
      <SheetRow
        label="Send as a file"
        leading={<Glyph name="image" size={20} color={color.accent} />}
        onPress={() => {
          onClose();
          void shareRoutinesAsFile(folder, routines)
            .then((ok) => {
              if (!ok) void tell('Sharing is not available', 'This phone has no app to send the file with.');
            })
            .catch(fail);
        }}
      />
      {/* R-1277: not in the subtitle, which stops after 3 lines: this way the names of the two pages always show. member-words */}
      <Text testID="share-routine-how" style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19, paddingHorizontal: space.md }}>
        To open the file, the other member taps “Find a plan” in MettleUp, then “Import a routine file”.
      </Text>
    </TrackerSheet>
  );
}
