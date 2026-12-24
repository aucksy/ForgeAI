// Types for wellKnown.js (F396, R-1085), so the member app's test (apps/mobile/test/lib/r716AppleBasics.test.ts;
// TypeScript, no allowJs) reads the SAME iPhone link file the Worker serves. Keep in step with the .js file.

export const RELEASE_KEY_SHA256: string;
export const PLAY_SIGNING_SHA256: string;
export const PLAY_PREVIOUS_SIGNING_SHA256: string;
export const PREVIEW_KEY_SHA256: string;
export const ASSET_LINKS: {
  relation: string[];
  target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] };
}[];
export const APPLE_APP_SITE_ASSOCIATION: {
  applinks: { details: { appIDs: string[]; components: { '/': string; comment?: string }[] }[] };
};
export function wellKnownResponse(pathname: string, method: string): Response | null;
