// R-1334 (F618, owner 25 Dec 2026): the Hindi help videos on YouTube. THE TWO LINKS STAND HERE AND NOWHERE ELSE.
//   join     how to join your gym in the app
//   workout  the first workout, and how to make a routine
// "" = not ready: no row, no help article, no empty space anywhere. A new link = this file and one small panel deploy,
// never a new app. Read by: GET /api/videos (the member app and the gym panel), the gym link page /j/<CODE> (worker.js
// joinPage) and the help article "watch-in-hindi" (helpArticles.js).

export const HELP_VIDEOS = {
  join: 'https://www.youtube.com/watch?v=NAznFSan5oI',
  workout: 'https://www.youtube.com/watch?v=mI-iWEio5Pk',
};

// One video on YouTube, https, at most 300 letters. Each of these also passes the member app's own rule
// (apps/mobile/src/shop/trainerVideo.ts), which lets a whole channel through too; a help video is always one video.
const MAX = 300;
const REST = '[A-Za-z0-9_./?=&%#:+~-]*';
const WATCH = new RegExp(`^https://((www|m)\\.)?youtube\\.com/(watch\\?v=|shorts/)[A-Za-z0-9_-]{6,20}([&?#]${REST})?$`);
const SHORT = new RegExp(`^https://youtu\\.be/[A-Za-z0-9_-]{6,20}([?#]${REST})?$`);

/** May a phone open this link? PURE. */
export function videoLinkOk(u) {
  return typeof u === 'string' && u.length <= MAX && (WATCH.test(u) || SHORT.test(u));
}

/** The links that are ready; "" for one that is not ready or not a YouTube link. PURE. */
export function videosNow(links = HELP_VIDEOS) {
  const good = (u) => (videoLinkOk(u) ? u : '');
  return { join: good(links?.join), workout: good(links?.workout) };
}

/** GET /api/videos: {join, workout}. No sign-in, and nothing about the caller is kept. */
export function videosAnswer(request, links = HELP_VIDEOS) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  return new Response(JSON.stringify(videosNow(links)), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=600',
      'Access-Control-Allow-Origin': '*', // as /api/links: public, the same for everyone
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
