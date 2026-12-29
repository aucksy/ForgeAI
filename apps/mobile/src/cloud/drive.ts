/**
 * Google Drive backup/restore for ForgeAI — member-owned FULL-history backup.
 *
 * Ported from ColorCloset's proven `src/lib/drive.ts` (same Expo SDK 56 / RN 0.85
 * stack). Sign-in is native (`@react-native-google-signin/google-signin`), so it
 * needs a dev/preview build — NOT Expo Go. We request the narrow `drive.file` scope
 * (the app only sees files it created), keep the last KEEP_BACKUPS dated backup files (and one a day for
 * KEEP_DAILY_DAYS days, R-282) inside a
 * dedicated "MettleUp" folder (audit DS-10), and talk to the Drive v3 REST API directly with the
 * access token.
 * R-123 (25 Oct 2026): each Drive backup is the SAME file "Save a backup" makes (src/backup:
 * `mettleup-backup-YYYY-MM-DD-HHMMSS.zip`, everything incl. photos and settings), uploaded with
 * Drive's resumable upload straight from the file on disk and downloaded to disk the same way, so a
 * backup with hundreds of photos never sits in memory. Backups older versions wrote
 * (`forgeai-backup-*.json`, the database only) are still listed and restored. `drive.file` access is tied to the
 * OAuth client + user, so the backup is still found after a reinstall or new phone.
 *
 * OFFLINE FIREWALL: this module constructs / calls nothing until the user taps a
 * Drive action. `isDriveConfigured()` stays false until the owner sets a real
 * `googleWebClientId` in app.json > extra, so the offline demo never engages Google.
 *
 * Requires: `extra.googleWebClientId` (Web OAuth client id) + an Android OAuth client
 * registered with `com.mettleup.app` (MettleUp, R-105) + the build's signing SHA-1. See supabase/README
 * / docs (the SHA-1 gate). This is a member-owned backup, independent of gym sync —
 * Supabase only ever holds the one-row summary.
 */
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { onIphone } from '@/lib/onIphone';
import { fetchWithTimeout, orStopped } from '@/lib/fetchTimeout';
import { isPreviewBuild } from '@/lib/installSource';

import {
  DRIVE_NO_INTERNET,
  DRIVE_NOT_IN_THIS_VERSION,
  DRIVE_NOT_ON_IPHONE,
  DRIVE_SIGN_IN_AGAIN,
  DriveError,
  driveStatusWords,
} from './backupWords';

export { DriveError } from './backupWords';

/** The single file versions before v0.30 overwrote; still found and restored. */
const FILE_NAME = 'forgeai-backup.json';
const FILE_PREFIX = 'forgeai-backup-';
/** R-123: a Drive backup is the backup file itself. */
const ZIP_PREFIX = 'mettleup-backup-';
/** The backup folder's name (MettleUp, R-105). A folder made under the old name is still used. */
const FOLDER_NAME = 'MettleUp';
const OLD_FOLDER_NAME = 'ForgeAI';
/** F408: the MettleUp Preview test app keeps its backups in its own folder, never in the real app's. */
const PREVIEW_FOLDER_NAME = 'MettleUp Preview';
function inPreview(): boolean {
  try {
    return isPreviewBuild(Constants.expoConfig?.extra);
  } catch {
    return false;
  }
}
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

/** The Web OAuth client id, read from app config (placeholder until the owner sets it). */
const webClientId: string =
  (Constants.expoConfig?.extra as { googleWebClientId?: string } | undefined)?.googleWebClientId ?? '';

let configured = false;

/** True once a real Web client id has been provided (not the placeholder). */
export function isDriveConfigured(): boolean {
  return !!webClientId && !webClientId.startsWith('REPLACE_WITH');
}

/** Configure Google Sign-In once. No-op (and safe) when the client id isn't set. */
export function configureDrive(): void {
  if (configured || !isDriveConfigured()) return;
  try {
    GoogleSignin.configure({ webClientId, scopes: [SCOPE], offlineAccess: false });
    configured = true;
  } catch {
    // Swallow — surfaced later when the user actually taps a Drive action.
  }
}

/**
 * The member-account sign-in (account.ts) configures Google for sign-in only, without Drive's
 * permission. The next Drive action then configures Drive's again.
 */
export function forgetDriveConfigure(): void {
  configured = false;
}

function ensureReady(): void {
  // R-339: no iPhone Google client yet (docs/ios/PARITY.yaml google-sign-in).
  if (onIphone()) throw new DriveError(DRIVE_NOT_ON_IPHONE, 'iPhone: no iOS Google client id yet');
  if (!isDriveConfigured()) throw new DriveError(DRIVE_NOT_IN_THIS_VERSION, 'no googleWebClientId in this build');
  configureDrive();
}

/** Pull the email off whatever shape this google-signin version returns. */
function emailOf(res: unknown): string | null {
  const r = res as { data?: { user?: { email?: string } }; user?: { email?: string } } | null;
  return r?.data?.user?.email ?? r?.user?.email ?? null;
}

/**
 * Interactive sign-in. Returns the account email, or null ONLY when the user
 * genuinely cancels. Every other failure THROWS a DriveError with an actionable
 * message (so the UI never silently no-ops). The most common failure on a fresh
 * signing key is DEVELOPER_ERROR / an empty result — the build's package + SHA-1
 * isn't registered as an Android OAuth client in the Google Cloud project.
 */
export async function signInToDrive(): Promise<string | null> {
  ensureReady();
  let res: unknown;
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    res = await GoogleSignin.signIn();
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED) return null; // genuine user cancel
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE)
        throw new DriveError(
          'Google Drive backup needs Google Play services, and this phone doesn’t have it. Keep a copy with Save my history (Settings → Save as a spreadsheet) instead.',
          'PLAY_SERVICES_NOT_AVAILABLE',
        );
    }
    // DEVELOPER_ERROR (10) isn't in this version's typed statusCodes — match it loosely.
    const code = (e as { code?: unknown })?.code;
    if (code === 'DEVELOPER_ERROR' || code === 10 || code === '10') {
      // C9-8: the developer detail goes to the log, never to the member.
      throw new DriveError(
        DRIVE_NOT_IN_THIS_VERSION,
        'DEVELOPER_ERROR: add the build signing SHA-1 for com.mettleup.app as an Android OAuth client in Google Cloud',
      );
    }
    // C9-10: Google's raw text ("NETWORK_ERROR", "A non-recoverable sign in failure…") is logged only.
    const msg = (e as { message?: string })?.message;
    throw new DriveError('Couldn’t sign in to Google. Check your internet and try again.', `sign-in failed: ${String(code ?? '')} ${msg ?? ''}`);
  }
  if ((res as { type?: string })?.type === 'cancelled') return null;
  const email = emailOf(res);
  if (!email) {
    // Account chosen but Google returned no usable account — almost always a missing
    // Android OAuth client (package + SHA-1) in the Cloud project.
    throw new DriveError(
      DRIVE_NOT_IN_THIS_VERSION,
      'signed in but no account returned: the Android OAuth client (com.mettleup.app + SHA-1) is likely missing in Google Cloud',
    );
  }
  return email;
}

/** Silent sign-in (no UI). Returns the email if a session exists, else null. */
export async function getCurrentDriveUser(): Promise<string | null> {
  if (!isDriveConfigured()) return null;
  configureDrive();
  try {
    const res = await GoogleSignin.signInSilently();
    const t = (res as { type?: string })?.type;
    if (t && t !== 'success') return null;
    return emailOf(res);
  } catch {
    return null;
  }
}

export async function signOutDrive(): Promise<void> {
  try {
    await GoogleSignin.signOut();
  } catch {
    /* ignore */
  }
}

/** R-1142: the limit of Google's own silent sign-in and key together, and of each small Drive call. Files go another way. */
const DRIVE_CALL_MS = 15_000;

/** Get a fresh access token, refreshing the silent session first. */
async function accessToken(): Promise<string> {
  ensureReady();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), DRIVE_CALL_MS);
  const ask = async (): Promise<string> => {
    // On google-signin v16 signInSilently() RESOLVES with a non-'success' type
    // (e.g. 'noSavedCredentialFound') instead of throwing when there's no session,
    // so we must inspect the result — matching getCurrentDriveUser above — and map
    // any getTokens() rejection to the same actionable message.
    const res = await GoogleSignin.signInSilently();
    const t = (res as { type?: string })?.type;
    if (t && t !== 'success') throw new DriveError(DRIVE_SIGN_IN_AGAIN, `silent sign-in: ${t}`);
    const { accessToken: token } = await GoogleSignin.getTokens();
    if (!token) throw new DriveError(DRIVE_SIGN_IN_AGAIN, 'getTokens returned no access token');
    return token;
  };
  try {
    return await orStopped(ask(), ctrl.signal);
  } catch (e) {
    if (e instanceof DriveError) throw e;
    // R-1142: a line that is silent is not a lost sign-in.
    if ((e as { name?: string })?.name === 'AbortError') throw new DriveError(DRIVE_NO_INTERNET, 'google sign-in gave no answer');
    throw new DriveError(DRIVE_SIGN_IN_AGAIN, `token refresh failed: ${(e as { message?: string })?.message ?? String(e)}`);
  } finally {
    clearTimeout(timer);
  }
}

async function api(token: string, url: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    const headers = { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) };
    res = await fetchWithTimeout(url, { ...init, headers }, DRIVE_CALL_MS);
  } catch (e) {
    throw new DriveError(DRIVE_NO_INTERNET, `fetch failed: ${(e as { message?: string })?.message ?? String(e)}`);
  }
  if (!res.ok) {
    // C9-11: Google's JSON is logged; the member reads what to do about it.
    const detail = await res.text().catch(() => '');
    throw new DriveError(driveStatusWords(res.status, detail), `request failed (${res.status}) ${detail.slice(0, 400)}`);
  }
  return res;
}

/**
 * Find our dedicated "MettleUp" Drive folder (or the old "ForgeAI" one; creating it if missing) and return its
 * id, so the backup lives in its own folder rather than loose in My Drive.
 * `drive.file` scope only sees folders this app created — exactly what we want.
 */
async function ensureFolderId(token: string): Promise<string> {
  const existing = await findFolderId(token);
  if (existing) return existing;

  const create = await api(token, `${DRIVE}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: inPreview() ? PREVIEW_FOLDER_NAME : FOLDER_NAME, mimeType: FOLDER_MIME }),
  });
  const created = (await create.json()) as { id?: string };
  if (!created.id) {
    throw new DriveError('Couldn’t make the MettleUp folder in your Google Drive. Wait a minute, then try again.', 'folder create returned no id');
  }
  return created.id;
}

/** The MettleUp (or old ForgeAI) folder's id, or null when this app never made one. */
async function findFolderId(token: string): Promise<string | null> {
  const q = encodeURIComponent(
    inPreview()
      ? `name = '${PREVIEW_FOLDER_NAME}' and mimeType = '${FOLDER_MIME}' and trashed = false`
      : `(name = '${FOLDER_NAME}' or name = '${OLD_FOLDER_NAME}') and mimeType = '${FOLDER_MIME}' and trashed = false`,
  );
  // orderBy=createdTime so if two devices ever race-create a duplicate folder,
  // every device deterministically converges on the earliest-created one. A folder this app made
  // as "ForgeAI" (before the new name) is older, so its backups stay where they are.
  const url = `${DRIVE}/files?q=${q}&spaces=drive&orderBy=createdTime&pageSize=1&fields=files(id)`;
  const res = await api(token, url);
  const json = (await res.json()) as { files?: { id: string }[] };
  return json.files?.[0]?.id ?? null;
}

/** How many dated backups Drive keeps (audit DS-10). The oldest beyond this are deleted. */
export const KEEP_BACKUPS = 5;

/** One backup file on Drive, newest first in every list this module returns. */
export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime: string;
  /** Workouts in it (written when the backup is made); null for a backup made before v0.30. */
  workouts: number | null;
}

/** "mettleup-backup-2026-10-10-180409.zip" — sortable, one per backup (DS-10). PURE. */
export function backupFileName(at: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${ZIP_PREFIX}${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}-${p(at.getHours())}${p(at.getMinutes())}${p(at.getSeconds())}.zip`;
}

/** Is this one of our backup files (the backup file, or the database-only ones older versions wrote)? PURE. */
export function isBackupFileName(name: string): boolean {
  return name === FILE_NAME || (name.startsWith(FILE_PREFIX) && name.endsWith('.json')) || (name.startsWith(ZIP_PREFIX) && name.endsWith('.zip'));
}

/** A backup older versions wrote (the database only, as JSON), not the backup file. PURE. */
export function isOldDriveBackup(name: string): boolean {
  return name.endsWith('.json');
}

/** R-282: besides the newest KEEP_BACKUPS, the newest copy of each day for this many days stays. */
export const KEEP_DAILY_DAYS = 14;

/**
 * The backups to delete (input in any order). PURE.
 * R-282 (the Spends lesson, 1 Nov 2026: "keep the newest 5" let one burst of bad copies delete every good
 * one): the newest `keep` stay, AND the newest copy of each day within `days` days of the newest backup.
 * With a backup after every workout, a bad week can no longer push out last week's good copy.
 */
export function backupsToPrune(files: readonly DriveBackupFile[], keep = KEEP_BACKUPS, days = KEEP_DAILY_DAYS): DriveBackupFile[] {
  const newestFirst = [...files].sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
  if (newestFirst.length === 0) return [];
  const newestAt = Date.parse(newestFirst[0].modifiedTime);
  const seenDays = new Set<string>();
  return newestFirst.filter((f, i) => {
    const day = f.modifiedTime.slice(0, 10);
    const firstOfDay = !seenDays.has(day);
    seenDays.add(day);
    if (i < keep) return false;
    const at = Date.parse(f.modifiedTime);
    const recent = !Number.isNaN(at) && !Number.isNaN(newestAt) && newestAt - at < days * 24 * 60 * 60 * 1000;
    return !(firstOfDay && recent);
  });
}

/**
 * DS-10: never let an empty phone push out a real backup. Returns the reason to refuse, or
 * null when backing up is safe. A backup whose workout count is unknown (made by an older
 * version) counts as not empty. PURE.
 */
export function refuseEmptyOverwrite(localWorkouts: number, newest: DriveBackupFile | null): string | null {
  if (localWorkouts > 0 || !newest) return null;
  if (newest.workouts === 0) return null;
  const what = newest.workouts != null ? `${newest.workouts} workouts` : 'your history';
  return `This phone has no workouts, but your Drive backup has ${what}. Restore it instead — backing up now would save an empty copy over it.`;
}

/** Every backup file in the ForgeAI folder, newest first. */
async function listBackups(token: string, folderId: string): Promise<DriveBackupFile[]> {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false and (name contains 'forgeai-backup' or name contains 'mettleup-backup')`);
  const url = `${DRIVE}/files?q=${q}&spaces=drive&orderBy=modifiedTime desc&pageSize=50&fields=files(id,name,modifiedTime,appProperties)`;
  const res = await api(token, url);
  const json = (await res.json()) as {
    files?: { id: string; name: string; modifiedTime?: string; appProperties?: Record<string, string> }[];
  };
  return (json.files ?? [])
    .filter((f) => isBackupFileName(f.name))
    .map((f) => {
      const n = Number(f.appProperties?.workouts);
      return { id: f.id, name: f.name, modifiedTime: f.modifiedTime ?? '', workouts: f.appProperties?.workouts != null && Number.isFinite(n) ? n : null };
    })
    .sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
}

/** The newest backup on Drive (no download), or null when there is none. */
export async function newestDriveBackup(): Promise<DriveBackupFile | null> {
  const token = await accessToken();
  const folderId = await ensureFolderId(token);
  return (await listBackups(token, folderId))[0] ?? null;
}

/** R-131 (welcome screen): the newest backup without making the folder when there is none (a first sign-in leaves Drive as it was). */
export async function peekNewestDriveBackup(): Promise<DriveBackupFile | null> {
  const token = await accessToken();
  const folderId = await findFolderId(token);
  if (!folderId) return null;
  return (await listBackups(token, folderId))[0] ?? null;
}

/** Drive's resumable upload: the session's address (Drive answers it in the Location header). */
async function startUpload(token: string, metadata: Record<string, unknown>, size: number): Promise<string> {
  const res = await api(token, `${UPLOAD}/files?uploadType=resumable&fields=id`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': 'application/zip',
      'X-Upload-Content-Length': String(size),
    },
    body: JSON.stringify(metadata),
  });
  const at = res.headers.get('location');
  if (!at) throw new DriveError('Couldn’t start the upload to Google Drive. Wait a minute, then try again.', 'resumable upload: no Location header');
  return at;
}

/**
 * R-123: upload the backup FILE at `fileUri` (made by src/backup/backupSave.ts) as a NEW dated file,
 * then delete the oldest so the last KEEP_BACKUPS stay (DS-10). The file goes from disk in one
 * streamed request (never copied into memory). `workouts` is stored with it so the next backup can
 * tell an empty phone from a real history without downloading. The caller checks
 * `refuseEmptyOverwrite` first. Returns an ISO timestamp.
 */
export async function uploadBackupFile(fileUri: string, size: number, workouts?: number): Promise<string> {
  const token = await accessToken();
  const folderId = await ensureFolderId(token);
  const now = new Date();
  const session = await startUpload(
    token,
    {
      name: backupFileName(now),
      mimeType: 'application/zip',
      parents: [folderId],
      ...(workouts != null ? { appProperties: { workouts: String(workouts) } } : {}),
    },
    size,
  );
  let res: FileSystem.FileSystemUploadResult;
  try {
    res = await FileSystem.uploadAsync(session, fileUri, {
      httpMethod: 'PUT',
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: { 'Content-Type': 'application/zip' },
    });
  } catch (e) {
    throw new DriveError(DRIVE_NO_INTERNET, `upload failed: ${(e as { message?: string })?.message ?? String(e)}`);
  }
  if (res.status < 200 || res.status >= 300) {
    throw new DriveError(driveStatusWords(res.status, res.body ?? ''), `upload failed (${res.status}) ${(res.body ?? '').slice(0, 400)}`);
  }

  // Only after the new copy is safely up: drop the old ones (backupsToPrune). A failed
  // delete leaves an extra copy, never fewer.
  const all = await listBackups(token, folderId).catch((e: unknown) => {
    console.warn('[drive] could not list the backups to tidy (an extra copy stays)', e);
    return [] as DriveBackupFile[];
  });
  for (const old of backupsToPrune(all)) {
    await api(token, `${DRIVE}/files/${old.id}`, { method: 'DELETE' }).catch((e: unknown) => console.warn('[drive] an old backup was not deleted', e));
  }
  return now.toISOString();
}

/**
 * Download the newest backup to `dir` on disk (streamed). Null when Drive holds none. `old` marks a
 * backup older versions wrote (the database only, JSON): the caller restores it the old way.
 */
export async function downloadNewestBackup(dir: string): Promise<{ uri: string; name: string; old: boolean } | null> {
  const token = await accessToken();
  const folderId = await ensureFolderId(token);
  const newest = (await listBackups(token, folderId))[0];
  if (!newest) return null;
  const uri = `${dir}drive-${newest.name}`;
  let res: FileSystem.FileSystemDownloadResult;
  try {
    res = await FileSystem.downloadAsync(`${DRIVE}/files/${newest.id}?alt=media`, uri, { headers: { Authorization: `Bearer ${token}` } });
  } catch (e) {
    throw new DriveError(DRIVE_NO_INTERNET, `download failed: ${(e as { message?: string })?.message ?? String(e)}`);
  }
  if (res.status < 200 || res.status >= 300) {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch((e: unknown) => console.warn('[drive] the failed download was not deleted', e));
    throw new DriveError(driveStatusWords(res.status, ''), `download failed (${res.status})`);
  }
  return { uri, name: newest.name, old: isOldDriveBackup(newest.name) };
}
