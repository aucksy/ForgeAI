# Design: gym-choices-stay

Paths are under apps/mobile. Read at 4bb3b509b.

## 1. The cause, in the code
1. `src/shop/joinSharing.ts` applyJoinSharing saves the switches before the join (GymFirstJoin, gymFirstApi.joinHeldNow, phoneSignInApi.goStraightIn).
2. Then `src/onboarding/store/onboardingStore.ts` complete ends the set-up, from WelcomeScreen.onStart, WelcomePhone.setUp, phoneSignInApi.finishStraightIn, welcomeBackMark.finishWelcomeBack and accountStore (two places).
3. complete calls resetInMemoryState, that calls `src/tracker/phone/phoneSync.ts` phoneAfterErase, and that calls `src/tracker/phone/phonePrefs.ts` reset(): each field to its starting value.
4. loadDemo goes the same way. The gym link stays in both. An erase ends the link.

## 2. The change
1. New pure file `src/tracker/phone/gymChoicesKept.ts`. keptAfterSetUp(settings, inGym): in a gym, shareWithTrainers, trainerSharePending, shareMachineUse and gymMessagesOn stay; boardNamePending and mateSharePending are set when their switch was on or its mark was set; in no gym, nothing. keptWithDemo(settings, inGym): in a gym, those four and gymRemindersOn, showNameOnBoard, boardNamePending, shareWorkoutsWithGym, mateSharePending stay as they are; in no gym, nothing.
2. `phonePrefs.ts`: `reset(kept = {})` puts `kept` over the starting values.
3. `phoneSync.ts`: `phoneAfterErase(why = 'erase')`, why = 'erase' | 'set-up' | 'demo'. It waits until the gym link and the settings are read back, then asks point 1. Not readable: nothing stays, as today.
4. `onboardingStore.ts`: resetInMemoryState(why). complete gives 'set-up', loadDemo 'demo', erase 'erase'.

## 3. What is not in it
- The mark "tell the gym" of the leaderboard name still goes when the demo is loaded (leaderboardPush.ts). The first send after the demo carries the switch.

## Who sees what
| Who | What they see | What they can do |
|---|---|---|
| New member, joined on the first pages | In Settings, "Your gym": each switch as they left it on the join page | Change it |
| New member with no gym | The starting values | The same as today |
| Next person on the same phone | Only their own choices | The same as today |
| Member of a gym with the demo | The switches as they were | Change them |
| Person after an erase | The starting values | The same as today |
| The gym's trainer | The workouts of a new member who left the switch on | Look at them, as today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| New member leaves the trainers switch on | The gym's trainers | The member's workouts | The call of today (shareWithTrainers); its mark now stays | At the next return to the app, or after the first workout |
| New member switches it off | The gym | Nothing of this member | The same call | The same |

## Impact map
| Touched | Connected journeys | Still works |
|---|---|---|
| The clean-up of an erase | Erase all data | still works: an erase (gymChoicesStay.test.ts; onboardingStore.test.ts is not changed) |
| The switches of a gym | The next person joins no gym | still works: the next person joins no gym (gymChoicesStay.test.ts; boardNameChoice.test.ts is not changed) |
| The end of the set-up | The phone's own settings (workout reminders, Health Connect) | still works: the phone's own settings (gymChoicesStay.test.ts) |
| The demo load | The demo stays on the phone (trainers, gym mates, leaderboard, busy machines) | still works: the demo stays on the phone (slowGymStop.test.ts, four tests) |
