/**
 * Members who joined this gym from the MettleUp app (with the join code), read live
 * from the cloud. A separate list from the CRM roster on purpose: the roster is
 * the gym's own record of everyone who pays, this is who has the app. A tap opens the
 * member's page, matched by mobile (R-85), or the add form when they are not in the list.
 */

import { useCallback, useEffect, useState } from 'react';

import { foundExactly } from '../logic/alertInbox';
import { formatINR } from '../logic/money';
import { initials } from '../logic/members';
import { useCrm } from '../store';
import { Avatar, Card, EmptyState, ErrorBanner, Row, color, font, space } from '../ui/kit';
import { navigate, useReopenCount } from '../ui/router';
import { useLandOnFound } from '../ui/landOn';
import { radius } from '../../theme';
import * as api from './api';
import { JoinCodeCard } from './JoinCode';
import { rosterIdFor, timeAgo, type AppMember } from './logic';

/** R-653 (0121): words for an app member whose number is not checked yet (member-words pass, 29 Nov 2026). */
export const APP_MEMBER_WORDS = {
  unchecked: 'Their mobile number is not confirmed yet, so it is not linked to a member on your list. It links when they confirm their number in the MettleUp app.',
} as const;
import { prefillNextAdd } from '../ui/screens/Members';
import { usePoll, useShop } from './ShopProvider';
import { RemoveTestMemberButton, useRemovedCount } from '../ui/RemoveTestMember';

/**
 * R-779: the gym's app members, read live and refreshed every minute while the screen is open. `members` is null
 * while loading or when the shop cloud is off. Used by this tab and by "All members" (the "App" column and the
 * "Only in the app" rows).
 */
export function useAppMembers(): { members: AppMember[] | null; error: string | null } {
  const { cloud, handleError } = useShop();
  const [members, setMembers] = useState<AppMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = cloud?.ownerKey ?? null;

  const load = useCallback(async () => {
    if (!key) return;
    try {
      setMembers(await api.listAppMembers(key));
      setError(null);
    } catch (e) {
      setError(handleError(e));
    }
  }, [key, handleError]);

  usePoll(load, 60_000, key !== null); // R-522: was 15 s; in view only
  // R-915: someone removed on the test gym leaves this list at once, not at the next minute's read.
  const removed = useRemovedCount();
  useEffect(() => {
    if (removed > 0) void load();
  }, [removed, load]);
  return { members: key ? members : null, error };
}

export function AppMembersSection({ find }: { find?: string } = {}) {
  const { cloud, now } = useShop();
  const { snapshot } = useCrm();
  const { members, error } = useAppMembers();

  // R-687 G5 (feel review 30 Nov 2026): a "joined in the app" bell card opens this list at that person. There is no
  // search box here, so the card is scrolled fully into view and ringed until the owner scrolls, taps or types.
  // Code review 4: only the one person whose name is exactly the card's (never the first partial match).
  const reopens = useReopenCount();
  const wanted = find?.trim().toLowerCase() ?? '';
  const found = wanted ? foundExactly(members ?? [], (m) => m.name, wanted) : null;
  useLandOnFound(found ? `${wanted}|${reopens}|${found.memberId}` : null);

  if (!cloud) return <JoinCodeCard />;

  return (
    <>
      <p style={{ margin: `0 0 ${space.lg}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
        Members who joined your gym in the MettleUp app with gym code{' '}
        <strong style={{ fontFamily: font.mono, color: color.accentBright, letterSpacing: 2 }}>{cloud.joinCode}</strong>.
      </p>

      {error && <ErrorBanner>{error}</ErrorBanner>}

      {members === null && !error ? (
        <Card>
          <EmptyState title="Loading…" />
        </Card>
      ) : members && members.length === 0 ? (
        <Card>
          <EmptyState
            title="Nobody has joined in the app yet"
            body={`Ask members to open the MettleUp app and join with gym code ${cloud.joinCode}. They show up here at once.`}
          />
        </Card>
      ) : (
        <div style={{ display: 'grid', gap: space.sm }}>
          {(members ?? []).map((m) => {
            // R-85: a tap opens the member's own page, or the add form when they are not in the list yet.
            const rosterId = rosterIdFor(m.phone, snapshot.members, m.rosterId);
            // R-653 (0121): no checked number yet, so the server matched them to nobody. Adding them now could
            // make a second record for someone already on the list, so the tap opens the member list instead.
            const unchecked = !rosterId && !m.phone;
            return (
            <div key={m.memberId} style={{ display: 'grid', gap: space.xs }}>
            <button
              data-found-row={found?.memberId === m.memberId ? '' : undefined}
              // The card inside draws the look, so the ring's tint goes on it (ui/landOn.ts).
              data-ring-child=""
              type="button"
              onClick={() => {
                if (unchecked) return navigate('/members');
                if (!rosterId) prefillNextAdd({ fullName: m.name, phone: m.phone ? (m.phone.startsWith('+') ? m.phone : `+91${m.phone.replace(/\D/g, '').slice(-10)}`) : undefined });
                navigate(rosterId ? `/members/${rosterId}` : '/members/new');
              }}
              aria-label={rosterId ? `Open ${m.name}` : unchecked ? `${m.name}: ${APP_MEMBER_WORDS.unchecked}` : `${m.name} is not in your member list. Add them`}
              style={{ all: 'unset', display: 'block', cursor: 'pointer', borderRadius: radius.lg }}
              className="tap-card"
            >
            <Card pad={space.lg}>
              <Row gap={space.md} wrap={false} align="center">
                <Avatar text={initials(m.name)} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: font.body, fontSize: 15, fontWeight: 600, color: color.ink }}>{m.name}</div>
                  <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 2 }}>
                    {`Joined ${timeAgo(m.joinedAt, now)} · last seen ${timeAgo(m.lastSeen, now)}`}
                  </div>
                </div>
                {/* Two lines facing the two on the left. A bold "₹0" over "paid at the
                    desk" read as the member's headline figure while their order was
                    still open; the count of orders is the fact, the money is its note. */}
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontFamily: font.body, fontSize: 15, fontWeight: 600, color: color.ink }}>
                    {m.orders === 0
                      ? 'No orders yet'
                      : m.orders === 1
                        ? '1 order'
                        : `${m.orders} orders`}
                  </div>
                  <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 2 }}>
                    {/* UAT A-30: this counts shop orders only; "paid at the desk" read as membership fees. */}
                    {m.spentP > 0
                      ? `${formatINR(m.spentP)} paid for shop orders`
                      : 'No shop orders paid yet'}
                  </div>
                </div>
                <span aria-hidden style={{ fontFamily: font.body, fontSize: 20, color: color.inkMuted, flexShrink: 0 }}>›</span>
              </Row>
              {!rosterId && (
                <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: space.sm }}>
                  {unchecked ? APP_MEMBER_WORDS.unchecked : 'Not in your member list yet. Tap to add them.'}
                </div>
              )}
            </Card>
            </button>
            {/* R-915: someone not on the list has no member page, so the owner's test gym offers it here, under the card. */}
            {!rosterId && <RemoveTestMemberButton name={m.name} target={{ appMemberId: m.memberId }} compactCaption />}
            </div>
            );
          })}
        </div>
      )}
    </>
  );
}
