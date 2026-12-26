/**
 * R-123 (owner, 25 Oct 2026: "Everything that I have changed should backup right"): the ONE list of
 * what a backup leaves out, each with its reason. Everything the app keeps on the phone is either
 * carried by the backup (backupFormat.ts SETTINGS_KEYS, backupCollect.ts, the packed records) or
 * named here. test/backup/backupCoverage.test.ts reads the app's source for every `meta` key,
 * AsyncStorage key, saved store, key-value and SecureStore key and table, and fails on one that is
 * in neither list — so a new setting can't be added and forgotten by the backup.
 */

/**
 * `meta` table keys a backup carries (besides SETTINGS_KEYS.meta). R-436: last_empty_workout_v1 rides in the packed 'p'
 * item 'empty'. F438 part B: routine_from_workout_v1 rides in the packed 'p' item 'rfrom'.
 */
export const META_IN_BACKUP: readonly string[] = ['hidden_exercises', 'importOriginalStarts', 'import_clock_real_v1', 'routine_import_marks', 'strength_standard', 'balance_check', 'last_empty_workout_v1', 'routine_from_workout_v1'];

/** `meta` keys left out, and why. */
export const META_LEFT_OUT: Readonly<Record<string, string>> = {
  demo_data: 'demo flag',
  restore_new_files: 'R-1153: files or mark of a restore on this phone',
  restore_old_files: 'R-1153: files or mark of a restore on this phone',
  restore_done: 'R-1153: files or mark of a restore on this phone',
  restore_added: 'R-1153: files or mark of a restore on this phone',
  // F438 part B: the summary or the Workout tab takes it once, minutes after Finish; a backup made in between has the
  // workout, and the member can still save it from the workout's menu.
  routine_save_pending_v1: '"Save as routine and finish" waiting for the summary (taken once, right after Finish)',
  machineTipHidden: 'gym busy-machine tips hidden with "Not now" (30 days; a new phone may show one again)',
  demo_until: 'demo flag',
  // R-942: the Home card's Not now belongs to this phone, like the lost sign-in it is about.
  backup_stopped_hidden_until: '"backup stopped" Home card hidden with "Not now" (3 days; this phone only)',
  safekeep_hidden_until: '"keep your workouts safe" card hidden with "Not now" (30 days; a new phone may show it again)',
  demo_legacy_checked: 'demo flag',
  seeded: 'demo flag (the sample data was loaded)',
  cloud_copy_owner: 'gym sign-in: who this phone copies for',
  cloud_copy_merge_pending: 'gym sign-in: cloud copy bookkeeping',
  cloud_copy_needs_sign_in: 'gym sign-in: cloud copy bookkeeping',
  cloud_copy_schema_version: 'database version',
  cloud_copy_last_at: 'gym sign-in: cloud copy bookkeeping',
  cloud_copy_full: 'gym sign-in: cloud copy bookkeeping',
  cloud_copy_too_long: 'gym sign-in: cloud copy bookkeeping',
  cloud_copy_detail: 'gym sign-in: cloud copy bookkeeping',
  cloud_copy_setup_weight: 'gym sign-in: cloud copy bookkeeping (the set-up weight of another account, until the bring-back)',
  member_account: 'gym sign-in of this phone',
  // R-1340: how this phone and the saved profile agree on kg or lb and the gym name. The unit itself is in the backup.
  unit_picked: 'R-1340: this phone keeps its own unit (this phone only)',
  unit_waiting: 'R-1340: the unit of the saved profile, taken at the next start (this phone only)',
  unit_sent: 'R-1340: the saved profile knows the unit of this phone (this phone only)',
  gym_name_from_copy: 'R-1340: the gym name that came from the saved profile, not typed here (this phone only)',
  gym_link_of_other: 'R-1340: the gym link that an earlier account made on this phone (this phone only)',
  gym_link_at_sign_out: 'R-1340: the gym link that was here at the sign-out (this phone only)',
  profile_met: 'R-1340: the saved profile was on this phone before (this phone only)',
  // R-1057 (D19): the masked last account on this phone, for "Sign in as <masked>" after a refused sign-in.
  last_account_look: 'R-1057: the masked account that last signed in on this phone (this phone only; never a full address)',
  // R-1057 (D33/D34): welcome-back mode in progress; the saved profile itself comes from the account copy.
  welcome_back: 'R-1057: welcome-back join waiting on this phone (dropped when she joins, taps Verify later or goes Back)',
  // R-1060 (D1, G4): the gym she tapped "Verify later" for; it holds the account id and only that account sees it.
  pending_gym: 'R-1060: the gym waiting for her WhatsApp proof on the Gym tab (this phone and this account only)',
  // R-630: the under-18 delete still to finish on the server; belongs to this phone, like the sign-in.
  under18_delete_job: 'under-18 server delete still to finish (this phone only)',
  // R-1058 S2 (D28): the one-time sign-in ask after the update was answered; a new phone is a new install and never asks.
  upgrade_signin_seen: 'R-1058: the one-time sign-in ask after the update was answered (this phone only)',
  terms_agreed: 'D7: the 18+ / terms tick given on this phone (a restore on another phone asks again)',
  // R-630 slice B: the tick still to send to the server (gym member record, account); this phone's own errand.
  terms_tick_pending: 'R-630: the terms tick still to send to the server (this phone only)',
  // R-680: the "restore your data?" question after a sign-in, and a Start fresh still to send; this phone's own errands.
  restore_ask: 'R-680: the restore question open on this phone (asked again after the next sign-in)',
  fresh_pending: 'R-680: a Start fresh still to send to the server (this phone only)',
  cloud_identity: 'gym membership key of this phone',
  cloud_client_version: 'gym server bookkeeping',
  drive_linked: 'Google Drive link of this phone',
  drive_last_backup_at: 'Google Drive bookkeeping of this phone',
  schema_version: 'database version',
  member_schema_version: 'database version',
  tracker_schema_version: 'database version',
  exercise_catalog_version: 'library version (each phone has its own)',
  first_run_at: 'when the app first ran on this phone',
  update_seen: 'app update prompt (seen flag)',
  update_later: 'app update prompt ("Later" pressed)',
  update_whats_new: "app update screen: the newest release's What's new lines (R-336; asked again on each phone)",
  help_videos: 'links of the Hindi help videos (R-1334; the same for everyone, asked again on each phone)',
  feedback_sender: 'this phone\'s anonymous feedback id',
  help_questions: 'this phone\'s help questions with their answers and replies (R-319; each reply is read with this phone\'s anonymous id, which a backup does not carry)',
  feedback_button: 'floating feedback button on/off (R-149; on by default, a phone preference)',
  feedback_button_spot: 'where the floating feedback button was dragged to (screen-size dependent; no longer read since R-704)',
  feedback_button_spot_v2: 'where the floating feedback button was dragged to (R-704; screen-size dependent; no longer read since R-872)',
  feedback_button_spot_v3: 'where the floating feedback button was dragged to (R-872: the resting spot moved into the bottom strip; screen-size dependent)',
  whats_new_seen: 'one-off "seen" flag',
  whats_new_previewed: "one-off: the update screen showed this version's What's new (R-401)",
  notice_rest_day: 'one-off notice',
  redesign_tabs_notice: 'one-off "it moved" hint',
  watch_install_card: 'one-off "Install on watch" card (F67; about the watch paired to this phone)',
  watch_install_start: 'one-off watch card at the first workout start (R-248; about the watch paired to this phone)',
  watch_update_later: '"Later" on the watch update pop-up (R-438; 24 hours, about the watch paired to this phone)',
  qa_watch_standin: 'QA builds only: the made-up watch for the cloud phone test (R-438)',
  qa_draft_reads: 'QA builds only: how many of the next reads of the running workout fail on purpose (R-1132, app/qa-draft.tsx)',
  qa_slow_reads: 'QA builds only: how long each read of the phone waits, for the films of the pages (R-1287, app/qa-steady.tsx)',
  qa_start_hang: 'QA builds only: how long the first read of the next start waits, one time (R-1287, app/qa-steady.tsx)',
  qa_room: 'QA builds only: a big write on a full phone (app/qa-backup.tsx)',
  qa_watch_tap: 'QA builds only: the made-up answer to "Update on watch" (R-438)',
  first_routine_guide: 'one-off "Make your first routine" card (F186; a restored phone with routines never shows it anyway)',
  welcome_resume: 'half-done setup answers, cleared at Start training (R-267; a restored phone is already set up)',
  auto_backup_owed: 'a Drive backup this phone still owed after a workout (R-282; retired by R-320, no longer written; may linger on old phones)',
  straight_in_note: 'one-off Workout tab note after a found member went straight in (R-587; about the setup on this phone)',
  gym_added_you: '"A gym added you" card: the last check, its gyms and the "Not now" of each gym (F239; asked again on each phone)',
  backup_moved_seen: 'the one-off "Backups now go to your MettleUp account" card was closed (R-320; about the Drive link of this phone)',
  activeWorkoutDraft: 'a workout in progress (a restore waits until it is finished)',
  activeWorkoutDraftKept: 'an older workout in progress that this phone could not read at the start (R-1132; it opens from the card on the Workout tab or at the next start with no workout open)',
  phoneReminderSchedule: 'notification schedule of this phone (rebuilt from the reminder settings)',
  link_guessed_exercise_types: 'import bookkeeping (row ids of this phone)',
  hevy_timed_backfill_done: 'one-time repair mark',
  link_folder_repair_v1: 'one-time repair mark (runs again after a restore)',
  pr_single_e1rm_fix: 'one-time repair mark (runs again after a restore)',
  pr_long_set_e1rm_fix: 'one-time repair mark (runs again after a restore)',
  pr_lighter_set_e1rm_fix: 'one-time repair mark (runs again after a restore)',
  photo_backup_memo: 'cache of the photo copies made for Android\'s backup',
};

/** AsyncStorage / saved-store / key-value / SecureStore keys left out, and why. */
export const STORAGE_LEFT_OUT: Readonly<Record<string, string>> = {
  'forgeai.openai_api_key': 'AI key (never leaves the phone)',
  'forgeai.anthropic_api_key': 'AI key (never leaves the phone)',
  'forgeai.groq_api_key': 'AI key (never leaves the phone)',
  'forgeai.pendingPick': 'a photo pick in progress',
  'mettleup.newDotsSeen.v1': 'which new-feature dots this phone has cleared (F198; a new phone shows them again, still inside their 30 days)',
  'apple_user_id': "R-1057: Apple's user id for the start check of an Apple sign-in (phone secure store; a new phone gets it again at sign-in)",
  'install_mark': 'R-1054: marks a normal start on this install (kept in the phone key store, never backed up); a restored phone lacks it, so sign-in comes first',
  'mettleup-look': 'light or dark, a choice about this phone (a new phone starts on "Automatic")',
  'forgeai.askTrainer.seenReplies': 'which trainer replies this phone has already shown (R-319; the replies live with the gym)',
  'forgeai.askTrainer.alertedReplies': 'which gym replies this phone already popped up (R-533; the replies live with the gym)',
  'forgeai-free-limits': 'gym server flag (tracker #43, retired by F56; may linger on old phones)',
  'mettleup-member-plan': "MettleUp Plus on this phone (F56, R-461): the free month's first day, the gym and staff unlock (proved again on a new phone) and what Google Play said (asked again; \"I already paid\")",
  'forgeai-shop': 'gym shop cart',
  'forgeai-gym-shop': 'gym membership link',
  'forgeai-gym-inbox': 'gym messages (from the gym\'s server)',
  'forgeai-pending-link': 'gym invite in progress',
  'forgeai-gym-join-try': 'gym join in progress',
  'forgeai-gym-first': 'R-917: "joined, verify next" on the welcome (24 h; this phone only, the gym link itself is in the backup)',
  'forgeai-find-gym-check': 'J2: the running WhatsApp check of Find my gym (the number she typed and her first name; this phone only, removed when it ends, when she leaves the page, signs out or erases)',
  'forgeai-gym-held-join': 'R-1023: the gym join held until the WhatsApp check proves the number (code, gym name, name, benefit choice, where the join goes on to; 24 h at most; this phone only, dropped when it ends)',
  'forgeai-gym-left': 'R-1055: she left for the gym\'s join page or front desk (gym code, kind, time; never a number; 24 h at most; this phone only)',
  'forgeai-gym-first-check': 'R-917: the running WhatsApp check (about 70 minutes at most; this phone only, deleted when it ends)',
  'forgeai-proven-phone': 'R-966: the number the gym WhatsApp check proved, waiting up to 24 h for setup to finish (this phone only; dropped after 24 h)',
  'forgeai-phone-removed': 'R-966: she removed her number in Profile, so a later WhatsApp check never puts it back (this phone only)',
  'forgeai-play-referrer-read': 'R-917: when this install last read the Play install link (this install only; a new install reads it again)',
  'forgeai-play-referrer-done': 'join-one-journey A2: Play really answered on this install, or the member joined, left or erased (this install only)',
  'mettleup-qa-play-stand-in': 'join-one-journey A2: test builds only, the made-up answer of Google Play',
  'forgeai-find-gym-ask': 'join-one-journey A3: when the iPhone first opened "Find your gym" by itself (7 days at most; this phone only, removed when she leaves the page, joins or erases)',
  'forgeai-gym-shortcut-offered': 'one-off "add the gym logo" offer',
  'forgeai-gym-shortcut-art': 'which drawing the home-screen gym icon was last redrawn with (T74; this phone\'s icon)',
  'forgeai-membership': 'gym membership',
  'forgeai-gym-plans-known': 'gym plans bookkeeping (from the gym\'s server)',
  'forgeai-gym-measures': 'gym trainer\'s measurements (from the gym\'s server)',
  'forgeai-gym-diets': 'gym diet plans (from the gym\'s server)',
  'forgeai-trainer-videos-plans': 'gym trainer\'s video links, F148 (from the gym\'s server)',
  'forgeai-trainer-videos-wod': 'gym trainer\'s video links, F148 (from the gym\'s server)',
  'forgeai-gym-reminders': 'gym reminders (from the gym\'s server)',
  'forgeai-gym-reminders-sent': 'gym reminders bookkeeping',
  'forgeai-gym-reminders-stamp': 'gym reminders bookkeeping',
  'forgeai-gym-reminders-joined': 'gym reminders bookkeeping',
  'forgeai-gym-reminders-tried': 'gym reminders bookkeeping (R-763: when the background last read the gym again)',
  'forgeai-gym-share-since': 'R-551: the first day trainer sharing may cover on this phone (from the gym link)',
  'forgeai-gym-join-day': "F218: the member's start date from the gym's own list, for trainer sharing (asked again from the gym)",
  'forgeai-gym-notice-alerts': 'which gym notices already popped up on this phone (bookkeeping)',
  'forgeai-gym-messages-asked': 'R-1103 #4 (F450): the gym-messages question was asked after the first finished workout (this phone only; asked again on a new phone)',
  'forgeai-gym-push-token': "this phone's push address, saved with the gym (each phone gets its own)",
  'forgeai-gym-leave-pending': 'gym leave in progress',
  'forgeai-gym-theme': 'the gym\'s branding (the gym sets it)',
  'forgeai-widget-token': 'home-screen widget key of this phone',
  'forgeai-gym-hours': 'gym opening hours (from the gym\'s server)',
  'mettleup-push-forget': "R-632: the date of an erase made offline, until this phone's pop-up address is dropped (this phone only)",
  'mettleup-erase-left': 'R-680: what an erase could not finish, done at the next start (this phone only; never anything about the person)',
  'mettleup-outbox-v1': "R-764: this phone's work still to send (a Health Connect removal, a help rating, a records rebuild, a gym link); tried again on this phone",
  'mettleup-talk-alerted': 'R-764: how many gym conversations were unread at the last check, so a reply pops up once (bookkeeping)',
};

/** Files that read or write a key worked out at run time, and what those keys are. */
export const DYNAMIC_KEYS: Readonly<Record<string, string>> = {
  'meta:cloud/copySync.ts': 'R-680 restore marks (restore_ask, fresh_pending; see META_LEFT_OUT)',
  'meta:db/index.ts': 'the database version',
  'meta:lib/appUpdate.ts': 'app update prompt flags',
  'meta:lib/layoutHints.ts': 'one-off layout hints',
  'meta:onboarding/db/importSafety.ts': 'demo flags (DEMO_META_KEYS)',
  'storage:app/_layout.tsx': 'R-782: the gym code read once from Play (install referrer); a one-time flag, never backed up',
  'secure:cloud/sessionStore.ts': 'R-942: the server sign-in key, kept in pieces in the phone secure store; never backed up',
  'storage:cloud/sessionStore.ts': 'R-942: an old sign-in key in AsyncStorage, only read to delete it',
  'storage:onboarding/provenPhone.ts': 'R-966: forgeai-proven-phone and forgeai-phone-removed (see STORAGE_LEFT_OUT), through ProvenDeps',
  'storage:onboarding/eraseDevice.ts': 'Erase all data removing every key',
  'storage:shop/gymActions.ts': 'gym offer bookkeeping (shop/offer.ts)',
  'storage:shop/gymReminders.ts': 'gym reminders bookkeeping',
  'storage:shop/offerActions.ts': 'gym offer bookkeeping (shop/offer.ts)',
  'meta:shop/workoutDone.ts': 'onboarding-signup-fixes D7: gym_icon_link_seen:<CODE>, when this phone first saw a gym link (the logo offer waits for a workout after it); stays on the phone',
};

/** Fields of a carried store that stay on the phone, and why. */
export const FIELDS_LEFT_OUT: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'forgeai-settings': { ai: 'AI coach (hidden in this build; its provider needs keys that never leave the phone)' },
  'forgeai-rest-alert-prefs': {
    exactAsked: 'the "Alarms & reminders" ask of this phone',
    exactAskedAt: 'the "Alarms & reminders" ask of this phone',
    exactAnswer: 'the "Alarms & reminders" ask of this phone',
    alertsHintFor: 'not saved (one workout\'s hint)',
  },
  'forgeai-phone-prefs': {
    healthUnsent: 'workouts this phone could not send to Health Connect',
    healthLast: 'when this phone last sent to Health Connect',
    showNameOnBoard: 'a privacy choice made per gym; asked again after a restore',
    boardNamePending: 'bookkeeping: the gym has not been told the name switch yet (this phone only)',
    shareWorkoutsWithGym: 'a privacy choice made per gym (R-164); asked again after a restore',
    mateSharePending: 'bookkeeping: the gym has not been told the share switch yet (this phone only)',
    trainerSharePending: 'bookkeeping: the gym has not been told the trainer switch yet (this phone only)',
    healthWeightOn: 'F55: a Health Connect permission is per phone; asked again on the new phone',
    healthWeightRead: 'F55 bookkeeping: when this phone last read weigh-ins from Health Connect',
    healthWeightDays: 'F55 bookkeeping: which weigh-ins this phone added from Health Connect (the weigh-ins themselves are in the backup)',
    healthWeightSeen: 'F55 bookkeeping: Health Connect records this phone already looked at',
    healthStepsOn: 'F62: a Health Connect permission is per phone; asked again on the new phone',
    healthRevoked: "bookkeeping: MettleUp's Health Connect access was removed on this phone",
    sleepLinkOn: 'R-344: a Health Connect permission is per phone; asked again on the new phone',
    proteinTipDay: 'R-344 bookkeeping: when this phone last showed a protein tip',
    proteinTipNext: 'R-344 bookkeeping: which protein tip this phone shows next',
  },
  'forgeai-muscle-tips': {
    snoozedUntil: 'a tip snoozed for a few days',
    notNow: 'a tip put off for now',
    shown: 'the tip on screen now',
  },
  'forgeai-plate-setup': { loadError: 'not saved (a read problem shown on screen)' },
};

/** Tables: what carries each, or why it is left out. */
export const TABLES_IN_BACKUP: Readonly<Record<string, string>> = {
  user_profile: "'u' (never the phone number) and the profile photo",
  exercises: "'x' own exercises, libraryEdits, hiddenExercises, exercise pictures",
  exercise_prefs: "'p'",
  workout_plans: "'r'",
  plan_days: "'r'",
  plan_exercises: "'r'",
  workout_sessions: "'w'",
  set_entries: "'w'",
  body_weight: "'b'",
  body_measurements: "'m'",
  progress_photos: 'photos (with the pictures)',
  workout_photos: 'photos (with the pictures)',
  meals: 'rows',
  chat_messages: 'rows',
};

export const TABLES_LEFT_OUT: Readonly<Record<string, string>> = {
  personal_records: 'worked out again from the sets after a restore',
  meta: 'its keys are listed one by one (META_IN_BACKUP, META_LEFT_OUT)',
  sync_outbox: 'gym server queue of this phone',
  cloud_copy_state: 'cloud copy bookkeeping of this phone',
  cloud_copy_queue: 'cloud copy queue of this phone',
  training_changes: 'a change counter SQLite keeps (cache)',
};
