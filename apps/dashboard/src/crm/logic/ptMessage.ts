/**
 * R-1267: the ready message to a member when the desk books or cancels a personal-training session (screens/Trainers.tsx).
 * Before this, only the desk saw "Booked". English, Hindi or both, like every message to members (whatsapp.ts). PURE.
 */
import type { DateISO } from './dates';
import { timeWords, weekdayDayMonth, type MessageLang } from './messageWords';
import { greetingName, signLine, type GymWords } from './whatsapp';

export type PtTold = 'booked' | 'cancelled';

export interface PtSession {
  memberName: string;
  trainerName: string;
  day: DateISO;
  /** Minutes after midnight in India. */
  start: number;
  length: number;
  /** Not a member any more (archived): never asked to pick another time. */
  gone?: boolean;
}

const clockOf = (min: number): string => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

function whenWords(s: PtSession, lang: 'en' | 'hi'): string {
  const day = weekdayDayMonth(s.day, lang) ?? s.day;
  const from = timeWords(clockOf(s.start), lang) ?? '';
  const to = timeWords(clockOf(s.start + s.length), lang) ?? '';
  return lang === 'hi' ? `${day}, ${from} से ${to} तक` : `${day}, ${from} to ${to}`;
}

function lines(kind: PtTold, s: PtSession, gym: GymWords, lang: 'en' | 'hi'): string[] {
  const name = greetingName(s.memberName);
  const when = whenWords(s, lang);
  if (lang === 'hi') {
    const hi = name ? `नमस्ते ${name} जी,` : 'नमस्ते जी,';
    return [
      kind === 'booked'
        ? `${hi} ${s.trainerName} के साथ आपका पर्सनल ट्रेनिंग सेशन बुक हो गया है: ${when}। अगर आप न आ सकें, तो कृपया हमें पहले से बता दें।`
        : `${hi} ${s.trainerName} के साथ आपका यह पर्सनल ट्रेनिंग सेशन कैंसल हो गया है: ${when}।${s.gone ? '' : ' दूसरा समय चुनने के लिए हमें मैसेज करें।'}`,
      signLine(gym, 'hi'),
    ];
  }
  const hi = name ? `Hi ${name},` : 'Hi,';
  return [
    kind === 'booked'
      ? `${hi} your personal training session with ${s.trainerName} is booked for ${when}. If you cannot come, please tell us in advance.`
      : `${hi} your personal training session with ${s.trainerName} on ${when}, is cancelled.${s.gone ? '' : ' Message us to pick another time.'}`,
    signLine(gym, 'en'),
  ];
}

/** The whole message. "Both" is the English, an empty line, then the Hindi, signed once at the end. */
export function ptMessage(kind: PtTold, s: PtSession, gym: GymWords, lang: MessageLang = 'en'): string {
  if (lang !== 'both') return lines(kind, s, gym, lang).join('\n');
  return `${lines(kind, s, gym, 'en').slice(0, -1).join('\n')}\n\n${lines(kind, s, gym, 'hi').join('\n')}`;
}
