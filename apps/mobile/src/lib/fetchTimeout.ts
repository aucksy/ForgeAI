/**
 * Limits for calls that leave the phone (review 21 Oct, R-1142). React Native's Android networking has no timeout of its
 * own, so a stalled connection left Send feedback spinning until the member left the page. The caller's catch sees an
 * error of the name AbortError and shows its usual "check your internet" words.
 */

/** The error of a call that was stopped. Hermes has no DOMException, so the name is set by hand. */
export function stoppedError(): Error {
  return Object.assign(new Error('aborted: no answer in time'), { name: 'AbortError' });
}

/**
 * The answer of `job`, or a failure of the name AbortError as soon as `signal` stops. Needed because a stop signal alone
 * is not enough: the server client first waits for the renewal of the sign-in, and a stop while the body comes does not
 * always end the wait. What `job` does after the stop is ignored, also when it fails.
 */
export function orStopped<T>(job: PromiseLike<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(stoppedError());
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop);
    job.then(
      (answer) => {
        signal.removeEventListener('abort', stop);
        resolve(answer);
      },
      (e: unknown) => {
        signal.removeEventListener('abort', stop);
        reject(e);
      },
    );
  });
}

/** The answer with its whole text in, so nothing is left to wait for. */
export async function wholeAnswer(res: Response): Promise<Response> {
  const text = await res.text();
  return new Response(text || null, { status: res.status, headers: res.headers });
}

/** fetch() that gives up after `ms`. The limit covers the whole call, also the body: the answer comes back complete. */
export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 15_000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  const whole = async (): Promise<Response> => wholeAnswer(await fetch(url, { ...init, signal: ctrl.signal }));
  try {
    return await orStopped(whole(), ctrl.signal);
  } finally {
    clearTimeout(timer);
  }
}
