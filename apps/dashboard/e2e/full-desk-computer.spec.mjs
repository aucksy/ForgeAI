// R-1316 (openspec desk-full-computer-safe): a desk computer with no room left, with a REAL full browser: a Chromium that
// keeps its data on the disk (a normal test page keeps it in memory), and whose room Chrome's own test door cuts down.
//  1. The internet is gone and the computer is full: money that the desk takes is kept. The offline copy of the gym gives
//     way, the payment waits on the computer, reaches the gym server once, and the copy comes back when there is room.
//     1b. Even that is not enough room: the form stays open and says that nothing was saved, and with room again the
//     offline copy comes back.
//  2. The new offline copy does not fit: the copy of before stays, and the panel still opens with no internet.
//  3. The same as 1 on a REAL disk with no byte left (cloud only). Chrome may keep the payment or not; the desk is told the
//     truth, and nothing is lost in silence.
// Made-up people only. The log says how Chrome told it and how long the room took (grep "[full]").
import { execFileSync } from 'node:child_process';
import { mkdirSync, statfsSync } from 'node:fs';

import { chromium, expect, test } from '@playwright/test';

import { PHONE, addMember, addPlan, openApp, see, sell, settle, sheet, startOnlineGym, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });

/** A browser with its own folder on the disk; it closes with the test. */
async function diskBrowser(testInfo, folder = testInfo.outputPath('browser')) {
  const { baseURL, channel, launchOptions } = testInfo.project.use;
  const context = await chromium.launchPersistentContext(folder, { ...PHONE, baseURL, channel, ...launchOptions });
  const page = context.pages()[0] ?? (await context.newPage());
  const log = [];
  page.on('console', (m) => {
    if (/\[offline (copy|desk)\]/.test(m.text())) log.push(m.text().slice(0, 200));
  });
  return { context, page, log };
}

/** What this browser keeps of the gym: the version of the offline copy (null: none), and what waits to be sent. */
const kept = (page) =>
  page.evaluate(async () => {
    const all = (name) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => req.result.createObjectStore('gyms');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('gyms', 'readonly').objectStore('gyms').getAll();
          get.onsuccess = () => {
            req.result.close();
            resolve(get.result);
          };
          get.onerror = () => reject(get.error);
        };
      });
    const [copy] = await all('forgeai-offline');
    const [waits] = await all('forgeai-outbox');
    return { copy: copy ? copy.version : null, waiting: (waits?.items ?? []).map((i) => i.kind) };
  });

const pad = (seed) => {
  let x = seed;
  let s = '';
  while (s.length < 100_000) {
    x = (Math.imul(x, 1_103_515_245) + 12_345) >>> 0;
    s += x.toString(36);
  }
  return s;
};

/** A big gym: 60 records that no page shows (old claims of a receipt series), 6 MB together. */
function grow(server, seed) {
  server.version += 1;
  for (let n = 0; n < 60; n += 1) {
    const id = `deskseries-${100 + n}`;
    server.records.set(`enquiry:${id}`, { k: 'enquiry', id, d: { id, gymId: server.gym.gymId, deskSeries: 100 + n, deviceId: `old-${n}`, claimedAt: 1, pad: pad(seed * 1000 + n) }, x: false, ver: server.version });
  }
}

/** Fills a disk of its own to the last byte. The browser writes to it at the same time, so a count of free bytes is old at
 *  once (TF-666): the big part goes first, then small quick parts, and each part asks for the count again. */
function fillDisk(disk) {
  for (let n = 1; n <= 60; n += 1) {
    const { bavail, bsize } = statfsSync(disk);
    if (bavail === 0) return;
    const blocks = bavail > 1024 ? bavail - 512 : Math.max(1, Math.floor(bavail / (n > 20 ? 2 : 1)));
    try {
      execFileSync('fallocate', ['-l', String(blocks * bsize), `${disk}/filler-${n}`], { stdio: 'pipe' });
    } catch {
      // quiet: the browser took a part of this room first; the next turn asks how much is left
    }
  }
  throw new Error(`the small disk is not full after 60 parts: ${statfsSync(disk).bavail} blocks are free`);
}

/** Chrome asks for the room of a site only every 30 seconds of real time and trusts its last answer in between. */
const chromeLooksAgain = () => new Promise((r) => setTimeout(r, 35_000));

/** The computer has `free` bytes left for this site (null: as much as before the test). */
async function room(context, page, free) {
  const cdp = await context.newCDPSession(page);
  const origin = new URL(page.url()).origin;
  if (free === null) return cdp.send('Storage.overrideQuotaForOrigin', { origin });
  const { usage } = await cdp.send('Storage.getUsageAndQuota', { origin });
  console.log(`[full] used ${Math.round(usage)} bytes, left ${free}`);
  await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: Math.round(usage) + free });
  await chromeLooksAgain();
}

/** An online gym with a plan and Asha, who still has to pay Rs 4,000; a big offline copy is on the disk. */
async function bigGym(page) {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '5000', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
  await sell(page, { received: '1000' });
  await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
  grow(server, 1);
  await wait(page, 16_000);
  await expect.poll(async () => (await kept(page)).copy, { timeout: 20_000 }).toBe(server.version);
  await settle(page);
  return server;
}

async function goOffline(page, server) {
  server.disconnect();
  await wait(page, 16_000);
  await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
}

test('a full computer with no internet: the payment is kept, and it reaches the gym once', async ({}, testInfo) => {
  const { context, page, log } = await diskBrowser(testInfo);
  try {
    const server = await bigGym(page);
    await goOffline(page, server);
    await room(context, page, 0);

    await page.getByRole('button', { name: 'Collect payment' }).tap();
    const collect = sheet(page, 'Collect payment');
    await collect.getByLabel('Amount received').fill('2000');
    const from = Date.now();
    await collect.getByRole('button', { name: 'Save payment' }).tap();
    await expect(collect).toBeHidden({ timeout: 15_000 });
    console.log(`[full] the payment was kept after ${Date.now() - from} ms`);
    await see(page.getByRole('status').filter({ hasText: 'Offline: 1 waiting to send.' }), { timeout: 15_000 });
    const now = await kept(page);
    console.log(`[full] ${JSON.stringify(now)} ${JSON.stringify(log)}`);
    expect(now.waiting).toEqual(['payment']);
    expect(now.copy, 'the computer was really full: the copy gave way').toBeNull();
    await page.screenshot({ path: `${DIR}/r1316-kept-on-a-full-computer.png`, animations: 'disabled' });

    // The internet is back and the desk opens the page again: the payment is on the server one time, and with room the
    // offline copy comes back.
    await room(context, page, null);
    server.reconnect();
    await page.reload();
    await see(page.getByText('Asha Verma').first(), { timeout: 20_000 });
    await wait(page, 16_000);
    await expect.poll(() => server.rows('payment').filter((p) => p.amountP === 200_000).length, { timeout: 20_000 }).toBe(1);
    await wait(page, 16_000);
    await expect.poll(() => kept(page), { timeout: 20_000 }).toEqual({ copy: server.version, waiting: [] });
    expect(server.rows('payment').filter((p) => p.amountP === 200_000)).toHaveLength(1);
  } finally {
    await context.close();
  }
});

test('even the room of the offline copy is not enough: the form says that nothing was saved, and the copy comes back later', async ({}, testInfo) => {
  test.setTimeout(260_000);
  const { context, page, log } = await diskBrowser(testInfo);
  try {
    const server = await bigGym(page);
    await goOffline(page, server);
    const { usage } = await (await context.newCDPSession(page)).send('Storage.getUsageAndQuota', { origin: new URL(page.url()).origin });
    await room(context, page, 1 - Math.round(usage)); // one byte for the whole site

    await page.getByRole('button', { name: 'Collect payment' }).tap();
    const collect = sheet(page, 'Collect payment');
    await collect.getByLabel('Amount received').fill('2000');
    await collect.getByRole('button', { name: 'Save payment' }).tap();
    await expect(collect.getByRole('alert')).toContainText('Nothing was saved: this device is out of space. Free up space, or try again when the internet is back.', { timeout: 30_000 });
    await expect(collect.getByLabel('Amount received')).toHaveValue('2000');
    expect((await kept(page)).waiting).toEqual([]);
    console.log(`[full] one byte: ${JSON.stringify(await kept(page))} ${JSON.stringify(log)}`);
    await page.screenshot({ path: `${DIR}/r1316-nothing-was-saved.png`, animations: 'disabled' });

    // Room again, still no internet: the copy comes back by itself, and the same tap keeps the payment.
    await room(context, page, null);
    await chromeLooksAgain();
    await wait(page, 16_000);
    await expect.poll(async () => (await kept(page)).copy, { timeout: 30_000 }).toBe(server.version);
    await collect.getByRole('button', { name: 'Save payment' }).tap();
    await expect(collect).toBeHidden({ timeout: 15_000 });
    expect((await kept(page)).waiting).toEqual(['payment']);
  } finally {
    await context.close();
  }
});

test('the new offline copy does not fit: the copy of before stays, and the panel opens with no internet', async ({}, testInfo) => {
  const { context, page, log } = await diskBrowser(testInfo);
  try {
    const server = await bigGym(page);
    const before = (await kept(page)).copy;
    await expect
      .poll(() => page.evaluate(async () => Boolean(await (await caches.open('forgeai-panel-v1')).match('/'))), { timeout: 20_000 })
      .toBe(true);
    await room(context, page, 0);
    grow(server, 2);
    await wait(page, 16_000);
    await expect.poll(() => log.filter((l) => l.includes('[offline copy] not saved')).length, { timeout: 20_000 }).toBeGreaterThan(0);
    console.log(`[full] ${JSON.stringify(log)}`);
    expect((await kept(page)).copy).toBe(before);

    server.disconnect();
    await page.reload();
    await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 20_000 });
    await see(page.getByText('Asha Verma').first(), { timeout: 15_000 });
    await page.screenshot({ path: `${DIR}/r1316-opens-from-the-copy-of-before.png`, animations: 'disabled' });
  } finally {
    await context.close();
  }
});

test('a real small disk with no space left: the desk never loses the payment and the offline copy together', async ({}, testInfo) => {
  test.skip(process.platform !== 'linux' || !process.env.CI, 'needs a disk of its own, so only in the cloud');
  const disk = testInfo.outputPath('small-disk');
  mkdirSync(disk, { recursive: true });
  execFileSync('sudo', ['mount', '-t', 'tmpfs', '-o', 'size=400m,mode=0777', 'tmpfs', disk]);
  try {
    const { context, page, log } = await diskBrowser(testInfo, `${disk}/browser`);
    try {
      const server = await bigGym(page);
      await goOffline(page, server);
      fillDisk(disk);
      await chromeLooksAgain();

      await page.getByRole('button', { name: 'Collect payment' }).tap();
      const collect = sheet(page, 'Collect payment');
      await collect.getByLabel('Amount received').fill('2000');
      const from = Date.now();
      await collect.getByRole('button', { name: 'Save payment' }).tap();
      const refused = collect.getByRole('alert');
      await expect.poll(async () => (await refused.isVisible()) || !(await collect.isVisible()), { timeout: 20_000 }).toBe(true);
      const said = await refused.isVisible();
      const words = said ? (await refused.innerText()).slice(0, 200) : '';
      const { bavail: left, bsize } = statfsSync(disk);
      const now = await kept(page).catch((e) => ({ unreadable: String(e).slice(0, 120) }));
      console.log(`[full] small disk: ${said ? `refused "${words}"` : 'kept'} after ${Date.now() - from} ms, ${left * bsize} bytes left, ${JSON.stringify(now)} ${JSON.stringify(log)}`);
      if (said) expect(words).toContain('Nothing was saved');
      else expect(now.waiting).toEqual(['payment']);
    } finally {
      await context.close();
    }
  } finally {
    execFileSync('sudo', ['umount', '-l', disk]);
  }
});
