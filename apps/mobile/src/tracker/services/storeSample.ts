/**
 * R-902: the App Store pictures' sample history, for the iPhone SIMULATOR TEST BUILD ONLY.
 *
 * The cloud iPhone run (.github/workflows/ios.yml, "Build for the iPhone simulator") bundles
 * EXPO_PUBLIC_STORE_SAMPLE=1 and copies a Hevy export (apps/mobile/qa/tools/make_store_hevy.py) into the app's own
 * Documents folder. With both, "Choose Hevy file" reads that file instead of opening the iPhone's file picker, which
 * Maestro could not drive reliably (tries 1-4). Everything after the pick is the real import: the same preview, the
 * same "Import N workouts", the same routines steps, real rows and no demo flag, so no "Demo data" bar.
 *
 * Store, TestFlight and Android builds never set the flag (scripts/ci/test_store_sample_guard.py fails the build if
 * any other workflow or config names it), so for a member this is always off and the picker opens as before.
 */

/** The file the cloud run copies into the app's Documents folder. */
export const STORE_SAMPLE_NAME = 'store-hevy.csv';

/** Is the sample switch on? Only the exact bundled value '1' counts. PURE. */
export function storeSampleOn(flag: string | undefined): boolean {
  return flag === '1';
}

/** Where the sample sits: the app's Documents folder (null when there is none). PURE. */
export function storeSampleUri(documentDirectory: string | null | undefined): string | null {
  if (!documentDirectory) return null;
  return documentDirectory.endsWith('/') ? `${documentDirectory}${STORE_SAMPLE_NAME}` : `${documentDirectory}/${STORE_SAMPLE_NAME}`;
}
