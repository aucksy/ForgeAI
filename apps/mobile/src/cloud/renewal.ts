/**
 * R-1302: how the newest try to renew the sign-in ended. The server library tries again by itself for about 25 seconds
 * and says nothing while it does. A read of the cloud copy stops after 20, so it needs this to know a fault of our
 * server from no internet (copyApi.ts). Written by the one way out of the phone (client.ts).
 */
let fault = false;

/** `status` of the answer to the newest try; null = no answer came. */
export function noteRenewal(status: number | null): void {
  fault = status !== null && status >= 500;
}

/** True when our server answered the newest try with an error. */
export function renewalHasFault(): boolean {
  return fault;
}
