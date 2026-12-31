/**
 * R-1405: does this build talk to the small server of its own cloud test machine (scripts/ci/own_server.py)? Only such a
 * test build may ask the real function for MettleUp Plus for life: the machine and its database are thrown away after the
 * run. 10.0.2.2 is "the machine that runs me" for an Android emulator, so no phone of a member can have this address.
 */
import { SUPABASE_URL } from './config';

export const OWN_SERVER_URL = 'http://10.0.2.2:54321';

export function onOwnServer(url: string = SUPABASE_URL): boolean {
  return url === OWN_SERVER_URL;
}
