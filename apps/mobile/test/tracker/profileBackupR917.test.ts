/**
 * R-917 (F325): the Profile photo came back as the first letter after a reinstall, because profile-photo/ is in no
 * automatic backup. Now a small copy lives in profile-backup/ (in Android's backup rules), comes back at start,
 * and goes away with the photo or "Erase all data".
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { PHOTO_FOLDERS } from '@/onboarding/eraseList';
import { PROFILE_BACKUP_FOLDER, PROFILE_BACKUP_MAX_BYTES } from '@/tracker/services/photoBackup';
import {
  backupProfilePhotoWith,
  profilePhotoAtStartWith,
  type ProfileBackupFs,
  type ProfileStartDeps,
} from '@/tracker/services/profilePhoto';

const APP = path.resolve(__dirname, '../..');
const DOCS = 'file:///app/files/';
const COPY = `${DOCS}profile-backup/profile.jpg`;

function phone(files: Record<string, number> = {}) {
  const map = new Map(Object.entries(files));
  const log: string[] = [];
  const fs: ProfileBackupFs = {
    docDir: DOCS,
    size: async (uri) => map.get(uri) ?? null,
    gone: async (uris) => new Set(uris.filter((u) => !map.has(u))),
    copy: async (from, to) => {
      log.push(`copy ${from} -> ${to}`);
      map.set(to, map.get(from) ?? 0);
    },
    shrink: async (from, to, longSide) => {
      log.push(`shrink ${from} -> ${to} @${longSide}`);
      map.set(to, 60_000);
    },
    remove: async (uri) => {
      log.push(`remove ${uri}`);
      for (const k of [...map.keys()]) if (k === uri || k.startsWith(uri.endsWith('/') ? uri : `${uri}/`)) map.delete(k);
    },
    mkdir: async () => undefined,
  };
  return { fs, map, log };
}

function start(fs: ProfileBackupFs, photo: string | null, saved: string[]): ProfileStartDeps {
  return { fs, current: async () => photo, save: async (u) => saved.push(u) > 0, newId: () => 'back' };
}

describe('R-917 the backup rules carry profile-backup/', () => {
  const rules = (dir: string, name: string) => readFileSync(path.join(APP, dir, name), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  for (const name of ['forgeai_backup_rules.xml', 'forgeai_data_extraction_rules.xml']) {
    it(`${name}: every section includes profile-backup/, and the app copy matches the plugin's`, () => {
      const xml = rules('plugins/backup-rules', name);
      const sections = name.includes('extraction') ? ['cloud-backup', 'device-transfer'] : ['full-backup-content'];
      for (const s of sections) {
        const body = new RegExp(`<${s}[^>]*>([^]*?)</${s}>`).exec(xml)?.[1] ?? '';
        expect(body, s).toContain('<include domain="file" path="profile-backup/"/>');
      }
      expect(rules('android/app/src/main/res/xml', name)).toBe(xml);
    });
  }
  it('the folder name matches the code', () => {
    expect(PROFILE_BACKUP_FOLDER).toBe('profile-backup/');
  });
});

describe('R-917 the Profile photo backup copy', () => {
  it('setting a photo writes one shrunk copy (512 px)', async () => {
    const { fs, map, log } = phone({ [`${DOCS}profile-photo/a.jpg`]: 3_000_000 });
    expect(await backupProfilePhotoWith(`${DOCS}profile-photo/a.jpg`, fs)).toBe(true);
    expect(log).toContain(`shrink ${DOCS}profile-photo/a.jpg -> ${COPY} @512`);
    expect(map.get(COPY)).toBe(60_000);
  });

  it('a copy over 200 KB is dropped, never backed up', async () => {
    const { fs, map } = phone();
    fs.shrink = async (_f, to) => void map.set(to, PROFILE_BACKUP_MAX_BYTES + 1);
    expect(await backupProfilePhotoWith(`${DOCS}profile-photo/a.jpg`, fs)).toBe(false);
    expect(map.has(COPY)).toBe(false);
  });

  it('a failed shrink leaves no copy of the OLD photo behind', async () => {
    const { fs, map } = phone({ [COPY]: 50_000 });
    fs.shrink = async () => Promise.reject(new Error('cannot decode'));
    expect(await backupProfilePhotoWith(`${DOCS}profile-photo/new.jpg`, fs)).toBe(false);
    expect(map.has(COPY)).toBe(false);
  });

  it('removing the photo deletes the copy', async () => {
    const { fs, map, log } = phone({ [COPY]: 50_000 });
    expect(await backupProfilePhotoWith(null, fs)).toBe(false);
    expect(log).toContain(`remove ${DOCS}profile-backup/`);
    expect(map.has(COPY)).toBe(false);
  });
});

describe('R-917 at start: the photo comes back after a reinstall', () => {
  it('saved photo missing, copy present: copied back into profile-photo/ and the path saved', async () => {
    const { fs, map } = phone({ [COPY]: 50_000 });
    const saved: string[] = [];
    expect(await profilePhotoAtStartWith(start(fs, `${DOCS}profile-photo/old.jpg`, saved))).toBe('relinked');
    expect(saved).toEqual([`${DOCS}profile-photo/back.jpg`]);
    expect(map.get(`${DOCS}profile-photo/back.jpg`)).toBe(50_000);
    expect(map.has(COPY)).toBe(true);
  });

  it('photo present with no copy yet (set before this build): the copy is made', async () => {
    const { fs, map } = phone({ [`${DOCS}profile-photo/a.jpg`]: 900_000 });
    expect(await profilePhotoAtStartWith(start(fs, `${DOCS}profile-photo/a.jpg`, []))).toBe('copied');
    expect(map.has(COPY)).toBe(true);
  });

  it('photo and copy both present: nothing is touched', async () => {
    const { fs, log } = phone({ [`${DOCS}profile-photo/a.jpg`]: 900_000, [COPY]: 50_000 });
    expect(await profilePhotoAtStartWith(start(fs, `${DOCS}profile-photo/a.jpg`, []))).toBe('ok');
    expect(log).toEqual([]);
  });

  it('no photo saved: a leftover copy is deleted', async () => {
    const { fs, map } = phone({ [COPY]: 50_000 });
    expect(await profilePhotoAtStartWith(start(fs, null, []))).toBe('none');
    expect(map.has(COPY)).toBe(false);
  });

  it('the saved path cannot be read: nothing is deleted', async () => {
    const { fs, map } = phone({ [COPY]: 50_000 });
    const d = start(fs, null, []);
    d.current = async () => Promise.reject(new Error('db closed'));
    expect(await profilePhotoAtStartWith(d)).toBe('none');
    expect(map.has(COPY)).toBe(true);
  });

  it('photo missing and no copy: stays missing', async () => {
    const { fs } = phone();
    expect(await profilePhotoAtStartWith(start(fs, `${DOCS}profile-photo/old.jpg`, []))).toBe('missing');
  });
});

describe('R-917 "Erase all data" deletes the copy', () => {
  it('profile-backup/ is one of the member photo folders the erase deletes', () => {
    expect(PHOTO_FOLDERS).toContain('profile-backup/');
  });
});
