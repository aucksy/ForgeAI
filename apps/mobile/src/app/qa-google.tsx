/**
 * R-1011 device UAT link, QA builds only (the 'googleSignIn' stand-in written into app.json by qa-device.yml):
 * mettleup://qa-google?answer=ok|cancel|error&first=Priya&last=Sharma sets the made-up answer the first screen's
 * "Continue with Google" gets for this run (cloud/qaGoogle). On the welcome screen the root layout reads the link
 * itself (the navigator is not drawn yet); this route takes the same link once the app is set up. Store and release
 * builds have no 'googleSignIn' stand-in, so keepQaGoogle does nothing there. Goes straight back to where the member
 * was (a Redirect stacks a second copy of the tabs, R-336).
 */
import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { keepQaGoogle, qaGoogleFrom } from '@/cloud/qaGoogle';

export default function QaGoogle() {
  const router = useRouter();
  const params = useLocalSearchParams<Record<string, string>>();
  const key = JSON.stringify(params);
  useEffect(() => {
    const p: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(params)) p[k] = Array.isArray(v) ? v[0] : v;
    keepQaGoogle(qaGoogleFrom(p), Constants.expoConfig?.extra);
    if (router.canGoBack()) router.back();
    else router.replace('/workout');
    // `key` stands for params.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, key]);
  return null;
}
