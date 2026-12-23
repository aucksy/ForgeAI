/**
 * R-1224 (F552): the words about MettleUp's access to a gym's records are true, and the same, wherever an owner reads
 * them. HQ can open the records itself in an emergency, for up to one hour (supabase 0028 hq_open_emergency); the owner
 * then gets an alert at once (0179). Before, the card, Settings and the home page left the emergency out.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** A file's text on one line, with straight quotes, so a wrapped line reads as the owner reads it. */
const text = (path: string) => readFileSync(resolve(__dirname, '../../../..', path), 'utf8').replace(/\u2019/g, "'").replace(/\s+/g, ' ');

const card = text('apps/dashboard/src/crm/ui/ForgeAccessCard.tsx');
const settings = text('apps/dashboard/src/crm/ui/screens/Settings.tsx');
const home = text('apps/dashboard/public/home/index.html');
const agreement = text('apps/dashboard/public/data-agreement.html');

describe('R-1224: what an owner reads about MettleUp opening the records', () => {
  it('the card: when you let them, or in an emergency, up to one hour, with an alert at once', () => {
    expect(card).toContain('MettleUp support can read your records when you let them, for one hour at most.');
    expect(card).toContain('In an emergency, such as a data leak or a legal order, MettleUp can open them itself for up to one hour, only to read them, never to change them.');
    expect(card).toContain('You then get an alert in the bell at once. The list below shows each time and the reason.');
  });

  it('Settings: the same, and where to see it', () => {
    expect(settings).toContain('MettleUp support can look at your records when you let them, or in an emergency, for up to one hour. To let them, or to see when they looked, open');
    expect(settings).toContain('Help and feedback, MettleUp access </Link>');
  });

  it('the home page, in English and Hindi', () => {
    expect(home).toContain('They open your member list only when you let them in, or in an emergency, for up to 1 hour.');
    expect(home).toContain('data-hi="वे आपकी मेंबर लिस्ट तभी खोलते हैं जब आप एक्सेस दें, या इमरजेंसी में, ज़्यादा से ज़्यादा 1 घंटे के लिए।"');
  });

  it('the agreement already names the emergency, so its words and its version stay (a change asks each owner to accept again)', () => {
    expect(agreement).toContain('In an emergency, such as a fault that stops your desk, we open it for up to 1 hour and write down why.');
  });

  it('no place still says that the owner is the only one who can open the records', () => {
    for (const t of [card, settings]) expect(t).not.toMatch(/only (?:when|if) you let them/);
    expect(home).not.toContain('unless you let them in');
    expect(home).not.toContain('जब तक आप उन्हें 1 घंटे');
  });
});
