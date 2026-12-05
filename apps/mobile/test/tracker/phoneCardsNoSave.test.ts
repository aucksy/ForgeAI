/**
 * Owner decision (5 Dec 2026, chat): "during the rest, it should just show the minus 15, plus 15 and skip
 * button ... I would rather want to remove this button [Complete set] altogether. It should rather just say
 * rest time is over and tapping it would let the user get inside the app after unlocking the phone."
 * Members rarely lift exactly the suggested numbers, so a one-tap save from a notification saved wrong ones.
 *
 * Source checks (Kotlin builds only in cloud CI; RestWordsTest.kt holds the words on the JVM):
 *  - the rest card's buttons are exactly −15 s, +15 s, Skip, and a tap on the card opens the app;
 *  - "Rest is over" and the live workout card carry no button at all, and a tap opens the app;
 *  - the Done road stays for the Wear OS watch's own "Complete set" and for a tap queued by an older version.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = path.join(__dirname, '../../modules/forge-rest/android/src/main/java/com/forgeai/rest/');
const read = (f: string): string => fs.readFileSync(path.join(DIR, f), 'utf8');

/** The body of one Kotlin function: from its signature to the next function at the same indent. */
function fnBody(src: string, signature: string): string {
  const at = src.indexOf(signature);
  expect(at, signature).toBeGreaterThan(0);
  const rest = src.slice(at + signature.length);
  const next = rest.search(/\n {2}(?:(?:private|internal|public) )?fun /);
  return next < 0 ? rest : rest.slice(0, next);
}

/** Code only: line comments taken out (a comment may name the old button on purpose). */
const code = (s: string): string => s.replace(/\/\/.*$/gm, '');

describe('phone notifications never save a set (owner, 5 Dec 2026)', () => {
  const rest = read('RestCard.kt');
  const live = read('WorkoutCard.kt');
  const words = read('RestWords.kt');

  it('the rest card shows only −15 s, +15 s and Skip, in that order, and a tap opens the app', () => {
    const post = code(fnBody(rest, 'private fun post(ctx: Context, r: Rest)'));
    const actions = [...post.matchAll(/b\.addAction\(Notification\.Action\.Builder\(Icon\.createWithResource\(ctx, icon\), (RestWords\.\w+|"[^"]*"), actionIntent\(ctx, (ACTION_\w+)/g)].map((m) => [m[1], m[2]]);
    expect(actions).toEqual([
      ['RestWords.MINUS_15', 'ACTION_SUB'],
      ['RestWords.PLUS_15', 'ACTION_ADD'],
      ['RestWords.SKIP', 'ACTION_SKIP'],
    ]);
    expect(post.match(/addAction\(/g)).toHaveLength(3);
    expect(post).toContain('openIntent(ctx)?.let { b.setContentIntent(it) }');
    expect(words).toContain('const val MINUS_15 = "−15 s"');
    expect(words).toContain('const val PLUS_15 = "+15 s"');
    expect(words).toContain('const val SKIP = "Skip"');
  });

  it('"−15 s" uses the watch\'s existing −15 (ends the rest 15 s sooner, never in the past) and the app adopts it', () => {
    expect(fnBody(rest, 'fun sub(ctx: Context): Rest?')).toContain('maxOf(now + 1_000L, cur.endsAt - ADD_SEC * 1000L)');
    expect(read('RestActionReceiver.kt')).toMatch(/RestCard\.ACTION_SUB -> \{\s*val r = RestCard\.sub\(ctx\) \?: return\s*RestCard\.listener\?\.invoke\("add"/);
  });

  it('the countdown line names the set without a "Next: " label (no button names it any more)', () => {
    expect(words).toContain('" left · $next"');
    expect(fnBody(words, 'fun countdownLine(')).not.toContain('Next:');
  });

  it('opened out, the card gives the time and the set their own lines (the largest text cut the name)', () => {
    const big = fnBody(rest, 'private fun bigCountdownView(ctx: Context, r: Rest): RemoteViews?');
    expect(big).toContain('getIdentifier("forge_rest_card_big", "layout", pkg)');
    expect(big).toContain('RestWords.setLine(r.allDone, r.next)');
    expect(code(fnBody(rest, 'private fun post(ctx: Context, r: Rest)'))).toContain('bigCountdownView(ctx, r)?.let { b.setCustomBigContentView(it) }');
    const xml = fs.readFileSync(path.join(DIR, '../../../../res/layout/forge_rest_card_big.xml'), 'utf8');
    expect(xml).toMatch(/android:id="@\+id\/forge_rest_big_name"[\s\S]*?android:maxLines="2"/);
    expect(xml).not.toMatch(/android:id="@\+id\/forge_rest_big_name"[^/]*singleLine/);
    const keep = fs.readFileSync(path.join(DIR, '../../../../res/raw/forge_rest_keep.xml'), 'utf8');
    for (const k of ['@layout/forge_rest_card_big', '@id/forge_rest_big_left', '@id/forge_rest_big_name', '@id/forge_rest_big_sub']) expect(keep).toContain(k);
  });

  it('"Rest is over" says so, with no button, and a tap opens the app', () => {
    const over = code(fnBody(rest, 'private fun postOver('));
    expect(over).toContain('.setContentTitle("Rest is over")');
    expect(over).not.toContain('addAction(');
    expect(over).toContain('openIntent(ctx)?.let { b.setContentIntent(it) }');
  });

  it('the live workout card has no button, and a tap opens the app', () => {
    const post = code(fnBody(live, 'private fun post(ctx: Context'));
    expect(post).not.toContain('addAction(');
    expect(post).toContain('RestCard.openIntent(ctx)?.let { b.setContentIntent(it) }');
    expect(live).not.toContain('completeAction');
    expect(rest).not.toContain('fun doneIntent(');
    expect(rest).not.toContain('fun doneAction(');
  });

  it('no phone notification button anywhere in the module says Complete set or Done', () => {
    for (const f of fs.readdirSync(DIR).filter((n) => n.endsWith('.kt'))) {
      const src = code(read(f));
      expect(src, f).not.toMatch(/Action\.Builder\([^)]*\), "(Complete set|Done)"/);
      expect(src, f).not.toContain('COMPLETE_SET');
    }
  });

  it('the Done road stays for the watch and for a tap queued by an older version', () => {
    const receiver = read('RestActionReceiver.kt');
    expect(receiver).toContain('RestCard.ACTION_DONE -> {');
    expect(receiver).toMatch(/if \(OfflineTick\.run\(ctx, intent\)\) return/);
    expect(rest).toContain('internal fun doneBroadcast(');
    expect(rest).toContain('fun captureDoneIntent(ctx: Context, intent: Intent?): Boolean');
    expect(read('WearSync.kt')).toContain('RestCard.doneBroadcast(');
  });
});
