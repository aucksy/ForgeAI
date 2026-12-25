/**
 * R-1136 device UAT link, QA builds only (the 'gymNote' stand-in written into app.json by qa-device.yml and ios.yml):
 * mettleup://qa-gym-note?step=1|2|4 stands in for a gym that sends and changes a workout plan, step=3 for one gym
 * message and one trainer's reply (tracker/services/qaGymNote.ts says what each step does). Store and GitHub release
 * builds ignore it. Goes straight back to where the member was (a Redirect stacks a second copy of the tabs, R-336);
 * step=2 on an iPhone then opens the Workout tab, as a tap on the pop-up does.
 */
import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { applyQaGymNote } from '@/tracker/services/qaGymNote';

export default function QaGymNote() {
  const router = useRouter();
  const { step } = useLocalSearchParams<{ step?: string }>();
  const one = Array.isArray(step) ? step[0] : step;
  useEffect(() => {
    const go = applyQaGymNote(one, Constants.expoConfig?.extra);
    if (router.canGoBack()) router.back();
    else router.replace('/workout');
    if (go === 'workout') setTimeout(() => router.navigate('/workout'), 300);
  }, [router, one]);
  return null;
}
