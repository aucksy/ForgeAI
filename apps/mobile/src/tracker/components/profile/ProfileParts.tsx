/**
 * The parts of the Profile page that a gym mate's page uses too (F153, owner 28 Dec 2026: "the page will look exactly the
 * way it looks to you"): the photo with the name and the three numbers, the bio, and the heading over each month.
 * Data as props.
 */
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { fmtInt } from '@/lib/format';
import { color, space, type } from '@/theme/tokens';

import { feedMonthHeading } from '../../services/feedCard';
import { Avatar } from './Avatar';

/**
 * One of the three numbers beside the photo (Hevy's Workouts · Followers · Following row). The
 * three always share ONE row in equal columns: at a large phone font size the label and number
 * shrink to fit instead of wrapping, so "Records" can never drop alone onto a second row
 * (owner's phone, 12 Oct 2026).
 */
export function Stat({ label, value, unit, spoken }: { label: string; value: string; unit?: string; spoken?: string }) {
  return (
    <View accessible accessibilityLabel={spoken ?? `${label}: ${value}`} style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>
        {label}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ fontFamily: type.monoBold, fontSize: type.size.h3, color: color.ink }}>
        {value}
        {unit ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>{` ${unit}`}</Text> : null}
      </Text>
    </View>
  );
}

/**
 * R-954 (F355, owner 8 Dec 2026: "why is this line there? ... what is the meaning of this line here?"): each month of
 * the workout list gets a real heading, the way Calendar heads its months: "December 2026" in the heading font, then
 * "3 workouts" on its own muted line, no rule under it. One heading for a screen reader. Both lines stay on one line
 * at the largest text (they shrink a little first).
 */
export function MonthHeading({ ym, count }: { ym: string; count: number }) {
  const h = feedMonthHeading(ym, count);
  return (
    // h2, one step above each workout's own title (h3): fresh-eyes review of R-954 found the month and "Push 1"
    // the same size, so the month read as one more title. More room above than below ties it to the workouts under it.
    <View accessible accessibilityRole="header" accessibilityLabel={h.label} style={{ paddingTop: space.xxl, paddingBottom: space.xs }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: type.heading, fontSize: type.size.h2, color: color.ink }}>
        {h.title}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted, marginTop: 2 }}>
        {h.count}
      </Text>
    </View>
  );
}

/**
 * The photo, the name with the three numbers, then the bio. `workouts` null: the numbers are not known (a gym mate whose
 * phone sent none), so no row of zeros. `children`: what stands under them (the member's own link).
 */
export function ProfileHead({ name, photo, face, workouts, weeksInARow, records, bio, children }: { name: string; photo: string | null; /** Another round picture than the own one (a gym mate's page). */ face?: ReactNode; workouts: number | null; weeksInARow: number; records: number; bio: string | null; children?: ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
        {face ?? <Avatar uri={photo} name={name} size={76} />}
        <View style={{ flex: 1, minWidth: 0, gap: space.sm }}>
          <Text numberOfLines={1} style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{name}</Text>
          {workouts != null ? (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Stat label="Workouts" value={fmtInt(workouts)} />
              <Stat label="Streak" value={fmtInt(weeksInARow)} unit={weeksInARow === 1 ? 'week' : 'weeks'} spoken={`Weeks in a row: ${fmtInt(weeksInARow)}`} />
              <Stat label="Records" value={fmtInt(records)} />
            </View>
          ) : null}
        </View>
      </View>
      {bio ? <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 21, color: color.ink }}>{bio}</Text> : null}
      {children}
    </View>
  );
}
