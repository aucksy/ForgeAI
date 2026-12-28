/**
 * R-1400 (F646): in the practice gym of a new owner (the sample gym that "Start demo" or "Load demo gym" opens in the
 * panel), WhatsApp opens with the text only and a call link opens nothing, as on /demo (demoLinks.ts). Only for the
 * people of that gym: "Verify with WhatsApp" in its sign-in form still opens the chat with MettleUp. It ends the moment
 * the person leaves the practice gym, with no page load. Known by the gym's id, never by its name: a real gym can have
 * any name.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { DEMO_LOCKED_WORDS } from '../../lib/demoLock';
import { useAuth } from '../auth/AuthProvider';
import { isDemoGym } from '../data/demo';
import { useCrm } from '../store';
import { Toast } from '../ui/kit';
import { DEMO_HELD_EVENT, installDemoLinks, peopleNumbers } from './demoLinks';

const NOBODY: ReadonlySet<string> = new Set();

export function PracticeGymLinks() {
  const { snapshot } = useCrm();
  const { session } = useAuth();
  const practice = isDemoGym(snapshot.gym) && session?.online !== true;

  // Set at each draw, so a person added a moment ago is known before their links are on the page.
  const people = useRef(NOBODY);
  people.current = practice ? peopleNumbers(snapshot) : NOBODY;
  // The answer of installDemoLinks is its uninstall: it writes the old addresses back.
  useLayoutEffect(() => (practice ? installDemoLinks((ten) => people.current.has(ten)) : undefined), [practice]);

  // A tap on a call link: the message shows for 5 seconds (a second tap starts them again).
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!practice) return undefined;
    let timer = 0;
    const onHeld = () => {
      setHeld(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setHeld(false), 5_000);
    };
    window.addEventListener(DEMO_HELD_EVENT, onHeld);
    return () => {
      window.removeEventListener(DEMO_HELD_EVENT, onHeld);
      window.clearTimeout(timer);
      setHeld(false);
    };
  }, [practice]);

  return held ? <Toast message={DEMO_LOCKED_WORDS} /> : null;
}
