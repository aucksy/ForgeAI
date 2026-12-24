// F480 (R-1220, 23 Dec 2026): the ONE list of every kind of visitor to a gym link, and the answer each link must give. A new
// member's phone called itself a computer and got our computer page, because each plan wrote its own list of phones from
// memory. The next plan starts here: a new kind of phone or a new link is a new row or column, and
// deploy/panel/appLink.test.mjs is red while an answer is missing or while a phone gets the computer page.
//
// Each row: name; ua (User-Agent); platform, touch (navigator.maxTouchPoints), coarse (the main pointer is a finger), short
// (the short side of the screen, CSS px), chrome (window.chrome is there): what the page itself can ask; phone: true for a
// phone or tablet; and the answer for each link in LINKS:
//   'play'                 the Worker sends it to Google Play (302, no page): Chrome 100 or newer, or no Chrome number
//   'testflight'           the Worker sends it to the iPhone app's address (302: TestFlight now, the App Store once set)
//   'page:ios>testflight'  the Worker cannot see that it is an iPhone; the page can, and goes to the same address
//   'page:android'         the page, as an Android phone sees it
//   'page:android-own'     the same, in an app's own view (a scanner that shows the page itself, appLink.js ownView)
//   'page:ios'             the page, as an iPhone sees it
//   'page:computer'        the page for a computer (a QR code, or the front desk)
//   'page:same'            one page for everybody
//   'page:preview'         the page with its preview lines (WhatsApp, a search engine)
// With JOIN_LINK_PLAY "on" and IPHONE_TEST_URL set, as live. Phone names: design.md of
// openspec/changes/phone-in-computer-mode (Chrome's source: in computer mode only the User-Agent, the client hints and the
// viewport change; the platform, the touch points and the pointer stay).

/** j = /j/<CODE> (the gym QR), app = /app, c = /c/<CODE> (check-in poster), m = /m/<CODE> (join online). */
export const LINKS = ['j', 'app', 'c', 'm'];

const SAME = { m: 'page:same' };
const ANDROID = { j: 'play', app: 'play', c: 'page:android', ...SAME };
const ANDROID_PAGE = { j: 'page:android', app: 'page:android', c: 'page:android', ...SAME };
const OWN_VIEW = { j: 'page:android-own', app: 'page:android-own', c: 'page:android-own', ...SAME };
/** Instagram, Facebook and the Google app keep their old way: the page on /j/, Google Play on /app. */
const BIG_APP = { j: 'page:android', app: 'play', c: 'page:android', ...SAME };
const IPHONE = { j: 'testflight', app: 'testflight', c: 'page:ios', ...SAME };
const IPHONE_PAGE = { j: 'page:ios>testflight', app: 'page:ios>testflight', c: 'page:ios', ...SAME };
const COMPUTER = { j: 'page:computer', app: 'page:computer', c: 'page:computer', ...SAME };
const PREVIEW = { j: 'page:preview', app: 'page:preview', c: 'page:preview', m: 'page:preview' };

const androidPhone = { platform: 'Linux armv81', touch: 5, coarse: true, short: 412, chrome: true, phone: true };
const iphone = { platform: 'iPhone', touch: 5, coarse: true, short: 390, chrome: false, phone: true };
const computer = { platform: 'Win32', touch: 0, coarse: false, short: 864, chrome: true, phone: false };
const X11 = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

export const VISITORS = [
  // Android, the browser's normal mode.
  { name: 'Android Chrome', ...androidPhone, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36', ...ANDROID },
  { name: 'Samsung Internet', ...androidPhone, ua: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36', ...ANDROID },
  { name: 'Oppo browser', ...androidPhone, ua: 'Mozilla/5.0 (Linux; Android 15; CPH2629 Build/UKQ1.231108.001) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36', ...ANDROID },
  { name: 'Cubot phone', ...androidPhone, ua: 'Mozilla/5.0 (Linux; Android 12; CUBOT X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36', ...ANDROID },
  { name: 'Firefox on Android', ...androidPhone, platform: 'Linux aarch64', chrome: false, ua: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0', ...ANDROID },

  // Android, an older Chrome in normal mode: our 302 opens Google Play as a web page inside it, a tap opens the Play app
  // (cloud phones, run 51337929530). SKIP_FROM_CHROME in appLink.js; other browsers by the "Chrome/<n>" in their name.
  { name: 'Android Chrome 69', ...androidPhone, ua: 'Mozilla/5.0 (Linux; Android 9; Pixel 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/69.0.3497.100 Mobile Safari/537.36', ...ANDROID_PAGE },
  { name: 'Android Chrome 99', ...androidPhone, ua: 'Mozilla/5.0 (Linux; Android 11; RMX2185) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/99.0.4844.88 Mobile Safari/537.36', ...ANDROID_PAGE },
  { name: 'Android Chrome 100', ...androidPhone, ua: 'Mozilla/5.0 (Linux; Android 11; RMX2185) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.4896.127 Mobile Safari/537.36', ...ANDROID },
  { name: 'Samsung Internet with an old Chrome number', ...androidPhone, ua: 'Mozilla/5.0 (Linux; Android 10; SAMSUNG SM-A505F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/14.2 Chrome/87.0.4280.141 Mobile Safari/537.36', ...ANDROID_PAGE },

  // Android, the browser asks for computer pages ("Desktop site"): it calls itself a computer.
  { name: 'Android Chrome in computer mode', ...androidPhone, ua: `${X11} Chrome/129.0.0.0 Safari/537.36`, ...ANDROID_PAGE },
  { name: 'Samsung Internet in computer mode', ...androidPhone, ua: `${X11} SamsungBrowser/26.0 Chrome/122.0.0.0 Safari/537.36`, ...ANDROID_PAGE },
  { name: 'Firefox on Android in computer mode', ...androidPhone, platform: 'Linux aarch64', chrome: false, ua: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', ...ANDROID_PAGE },
  { name: 'Android browser that says "Windows" in computer mode', ...androidPhone, platform: 'Linux armv8l', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', ...ANDROID_PAGE },
  { name: 'Android browser that says "Macintosh" in computer mode', ...androidPhone, platform: 'Linux armv8l', ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', ...ANDROID_PAGE },
  { name: 'Android tablet in computer mode', ...androidPhone, short: 800, ua: `${X11} Chrome/130.0.0.0 Safari/537.36`, ...ANDROID_PAGE },

  // Android, an app shows the page itself.
  { name: "a scanner's own view in computer mode", ...androidPhone, chrome: false, ua: `${X11} Chrome/129.0.6668.100 Safari/537.36`, ...OWN_VIEW },
  { name: "a phone maker's scanner view", ...androidPhone, chrome: false, ua: 'Mozilla/5.0 (Linux; Android 13; RMX3630 Build/TP1A.220905.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.146 Mobile Safari/537.36', ...OWN_VIEW },
  { name: 'the Google app on Android', ...androidPhone, chrome: false, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 GSA/15.40.36.29.arm64', ...BIG_APP },
  { name: 'Instagram on Android', ...androidPhone, chrome: false, ua: 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.102 Mobile Safari/537.36 Instagram 356.0.0.41.101 Android (34/14; 450dpi; 1080x2340; samsung; SM-A546E; a54x; s5e8835; en_IN; 655000000)', ...BIG_APP },
  { name: 'Facebook on Android', ...androidPhone, chrome: false, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0;]', ...BIG_APP },

  // iPhone and iPad.
  { name: 'iPhone Safari', ...iphone, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', ...IPHONE },
  { name: 'iPhone Chrome', ...iphone, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1', ...IPHONE },
  { name: 'Instagram on iPhone', ...iphone, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.21.107 (iPhone15,3; iOS 18_1; en_IN; en; scale=3.00; 1290x2796; 653440000)', ...IPHONE },
  { name: 'iPhone in computer mode', ...iphone, platform: 'MacIntel', ua: MAC, ...IPHONE_PAGE },
  { name: 'iPad', ...iphone, platform: 'iPad', short: 820, ua: 'Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1', ...IPHONE },
  { name: 'iPad in computer mode', ...iphone, platform: 'MacIntel', short: 820, ua: MAC, ...IPHONE_PAGE },

  // Computers: also the ones with a touch screen.
  { name: 'Windows computer', ...computer, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', ...COMPUTER },
  { name: 'Mac computer', ...computer, platform: 'MacIntel', chrome: false, ua: MAC, ...COMPUTER },
  { name: 'Linux computer', ...computer, platform: 'Linux x86_64', short: 1080, ua: `${X11} Chrome/130.0.0.0 Safari/537.36`, ...COMPUTER },
  { name: 'Windows laptop with a touch screen', ...computer, touch: 10, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', ...COMPUTER },
  { name: 'Linux laptop with a touch screen', ...computer, platform: 'Linux x86_64', touch: 10, ua: `${X11} Chrome/130.0.0.0 Safari/537.36`, ...COMPUTER },
  { name: 'Chromebook', ...computer, platform: 'Linux x86_64', touch: 10, short: 768, ua: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', ...COMPUTER },

  // Not a person: link previews and search engines.
  { name: 'WhatsApp preview', platform: '', touch: 0, coarse: false, short: 0, chrome: false, phone: false, ua: 'WhatsApp/2.24.22.79 A', ...PREVIEW },
  { name: 'Googlebot', platform: '', touch: 0, coarse: false, short: 0, chrome: false, phone: false, ua: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', ...PREVIEW },
];
