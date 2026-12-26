/**
 * R-1212 (panel part of R-1334): the two Hindi help videos on "Help and feedback". The Worker that serves the panel gives
 * their links at /api/videos; a video with no YouTube link has no row. Nothing is sent and nothing is kept. PURE, but for the ask.
 */
import { whatsAppHref } from '../shop/invite';
import { videoUrlOk } from './trainerVideos';

export const HELP_VIDEOS_URL = '/api/videos';

export interface HelpVideo {
  key: 'join' | 'workout';
  url: string;
  /** The big line, in Hindi letters in every panel language. */
  hindi: string;
  /** The small line, in the panel's language (lang/hinglish.ts). */
  line: string;
  /** The WhatsApp message to the member: always Hindi, as the video. The link stands on the next line. */
  message: string;
}

const VIDEOS: readonly Omit<HelpVideo, 'url'>[] = [
  {
    key: 'join',
    hindi: 'ऐप में जिम कैसे जॉइन करें',
    line: 'How to join the gym in the app',
    message: 'MettleUp ऐप में अपना जिम कैसे जॉइन करें? इस हिंदी वीडियो में देखें:',
  },
  {
    key: 'workout',
    hindi: 'ऐप में पहला वर्कआउट कैसे शुरू करें',
    line: 'How to start the first workout',
    message: 'MettleUp ऐप में पहला वर्कआउट कैसे शुरू करें? इस हिंदी वीडियो में देखें:',
  },
];

/** The small lines, for the Hinglish test (they are drawn through t(variable)). */
export const HELP_VIDEO_LINES: readonly string[] = VIDEOS.map((v) => v.line);

/** The videos that have a YouTube link, in the order a new member needs them. Anything else in the answer gives no row. */
export function helpVideosFrom(body: unknown): HelpVideo[] {
  const links = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  return VIDEOS.flatMap((v) => {
    const url = links[v.key];
    return videoUrlOk(url) ? [{ ...v, url }] : [];
  });
}

/** null: no answer (no internet, an error, a page instead of the links). [] : an answer with no video yet. */
export async function loadHelpVideos(fetchFn: typeof fetch = fetch): Promise<HelpVideo[] | null> {
  try {
    const r = await fetchFn(HELP_VIDEOS_URL);
    if (!r.ok) throw new Error(`the server answered ${r.status}`);
    return helpVideosFrom(await r.json());
  } catch (e) {
    console.warn('[help] the videos were not loaded', e);
    return null;
  }
}

/** Opens WhatsApp with the message ready and nobody picked: the desk picks the member and sends it. */
export function videoShareHref(v: HelpVideo): string {
  return whatsAppHref(`${v.message}\n${v.url}`);
}
