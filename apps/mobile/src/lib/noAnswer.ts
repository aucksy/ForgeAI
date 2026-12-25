/**
 * R-1145: why a call got no answer. A line may say "Check your internet" only when the phone has none; with internet,
 * the server was slow or down. Ask this only after a call failed: it reads the phone, and it makes no call when all works.
 * Gym calls know it already (shop/gym.ts failedRead, failedSend).
 */
import { isOffline } from '@/onboarding/signFirst';

export type NoAnswer = 'offline' | 'noAnswer';

/** The longest wait for the phone's own answer (ms). */
const LIMIT_MS = 1000;

async function phoneIsOffline(): Promise<boolean> {
  const NetInfo = (await import('@react-native-community/netinfo')).default;
  return isOffline(await NetInfo.fetch());
}

/** Why a call got no answer. 'offline' only when the phone says for sure that it has no internet. Never throws. */
export async function whyNoAnswer(): Promise<NoAnswer> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_done, fail) => {
    timer = setTimeout(() => fail(new Error('the phone did not answer in time')), LIMIT_MS);
  });
  try {
    return (await Promise.race([phoneIsOffline(), late])) ? 'offline' : 'noAnswer';
  } catch (e) {
    console.warn('[net] state not read', e);
    return 'noAnswer';
  } finally {
    clearTimeout(timer);
  }
}
