// F396 (R-1085, 18 Dec 2026): the 2 files phones and stores fetch to trust our links. The Worker answers them itself
// (worker.js, first step), so no copy or deploy step can drop them (the CI copy of the built site left the hidden
// .well-known folder out; LIVE-FILE-NEVER-READ).
//
// Android (/.well-known/assetlinks.json): a phone opens app.mettleup.fit/j/... and /c/... links in the installed app
// only when this file names the app's signing certificate. Phones that installed from Google Play carry Google Play's
// app signing key; phones that installed the GitHub APK carry our release key. So the list holds both, plus the Play
// signing key that was in use before the key upgrade (Play Console, App integrity, App signing, "Previous app signing
// keys"; read 18 Dec 2026): a phone keeps the signature it installed with until it updates.
// iPhone (/.well-known/apple-app-site-association): Apple's copy of this file decides whether the camera and WhatsApp
// open the app. Team id 6LR22K4WZ9 = docs/ios/APP-STORE-SETUP.md and ios-release.yml.
// The MettleUp Preview app (com.mettleup.app.preview, the owner's test builds: preview.yml) has the same link filters
// (same manifest), so it gets its own statement with only the private preview key (owner ask 19 Dec 2026: the Crispy
// Curves QR opens the Preview app). That key lives only in GitHub secrets, so no one else can claim our links with it.
// The old ForgeAI app (com.forgeai.app) is left out: the owner retired it on 5 Dec 2026, and its links never worked.

/** Our own release key (GitHub APK, and the upload key Play receives): docs/RELEASE-SIGNING.md. */
export const RELEASE_KEY_SHA256 = 'B2:B0:C2:11:5C:A2:13:62:D4:EB:50:C0:70:97:5C:74:8E:2E:9B:37:93:DC:87:32:53:17:43:B5:2D:85:75:B2';
/** Google Play's app signing key in use (classical key), Play Console App signing, read 18 Dec 2026 21:25 IST. */
export const PLAY_SIGNING_SHA256 = '55:97:BA:38:CA:29:A1:88:37:06:9E:A1:49:70:64:07:93:54:BC:3A:9F:63:9D:58:41:C1:A3:F9:AC:0A:0C:2F';
/** Google Play's previous app signing key (first used 24 Oct 2026; Play's own Digital Asset Links snippet still names it). */
export const PLAY_PREVIOUS_SIGNING_SHA256 = '27:AF:2C:F0:B8:02:7C:E0:8E:81:A4:A2:DF:B2:56:C7:54:43:5D:0B:FE:20:5B:A9:54:C2:3E:15:05:00:C2:B2';

/** The private preview key the Preview app is signed with: openspec/changes/preview-phone-builds/design.md D4 and
 * scripts/ci/preview_build.py PREVIEW_SHA256 (never the release key). */
export const PREVIEW_KEY_SHA256 = '05:E8:88:2B:5B:FD:DF:32:35:2E:F6:4E:AB:0B:E4:C2:3D:62:70:9D:C8:75:A3:7A:3A:F3:F8:C3:66:71:CB:6A';

export const ASSET_LINKS = [
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'com.mettleup.app',
      sha256_cert_fingerprints: [...new Set([RELEASE_KEY_SHA256, PLAY_SIGNING_SHA256, PLAY_PREVIOUS_SIGNING_SHA256])],
    },
  },
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'com.mettleup.app.preview',
      sha256_cert_fingerprints: [PREVIEW_KEY_SHA256],
    },
  },
];

export const APPLE_APP_SITE_ASSOCIATION = {
  applinks: {
    details: [
      {
        appIDs: ['6LR22K4WZ9.com.mettleup.app'],
        components: [
          { '/': '/j/*', comment: 'Join a gym (same as the Android app link pathPrefix /j/)' },
          { '/': '/c/*', comment: 'Check in at a gym (same as the Android app link pathPrefix /c/)' },
        ],
      },
    ],
  },
};

const FILES = {
  '/.well-known/assetlinks.json': ASSET_LINKS,
  '/.well-known/apple-app-site-association': APPLE_APP_SITE_ASSOCIATION,
};

/**
 * The answer for one of the 2 link files, or null for anything else (any other path, or a method other than GET and
 * HEAD, falls through to the Worker's other rules). Same answer on every host: 200, JSON, never a redirect.
 */
export function wellKnownResponse(pathname, method) {
  if (method !== 'GET' && method !== 'HEAD') return null;
  if (!Object.prototype.hasOwnProperty.call(FILES, pathname)) return null;
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  };
  return new Response(method === 'HEAD' ? null : JSON.stringify(FILES[pathname]), { status: 200, headers });
}
