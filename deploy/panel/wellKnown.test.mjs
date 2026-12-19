// F396 (R-1085, 18 Dec 2026): the 2 app-link files phones and stores fetch from the panel.
// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). Each test is named after its scenario in
// openspec/changes/gym-links-open-the-app/specs/app-links/spec.md. The static files stub answers text/html (the way
// the live server answered on 18 Dec 2026), so a Worker that does not answer these paths itself fails (a) to (d).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { APPLE_APP_SITE_ASSOCIATION, ASSET_LINKS, PLAY_PREVIOUS_SIGNING_SHA256, PLAY_SIGNING_SHA256, PREVIEW_KEY_SHA256, RELEASE_KEY_SHA256, wellKnownResponse } from './wellKnown.js';
import worker from './worker.js';

const env = { ASSETS: { fetch: async () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } }) } };
const ctx = { waitUntil() {} };
const ask = (url, method = 'GET') => worker.fetch(new Request(url, { method }), env, ctx);

test('Android file on the app host', async () => {
  const res = await ask('https://app.mettleup.fit/.well-known/assetlinks.json');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/json');
  const body = await res.json();
  assert.deepEqual(body, ASSET_LINKS);
  const app = body.find((s) => s.target.package_name === 'com.mettleup.app');
  assert.ok(app, 'com.mettleup.app is listed');
  assert.deepEqual(app.relation, ['delegate_permission/common.handle_all_urls']);
  assert.equal(app.target.namespace, 'android_app');
  for (const fp of [RELEASE_KEY_SHA256, PLAY_SIGNING_SHA256, PLAY_PREVIOUS_SIGNING_SHA256]) {
    assert.ok(app.target.sha256_cert_fingerprints.includes(fp), fp);
  }
});

test('iPhone file on the old host', async () => {
  const res = await ask('https://forgeai.aakashpahuja.in/.well-known/apple-app-site-association');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/json');
  assert.equal(res.headers.get('location'), null);
  const body = await res.json();
  const [detail] = body.applinks.details;
  assert.deepEqual(detail.appIDs, ['6LR22K4WZ9.com.mettleup.app']);
  assert.deepEqual(detail.components.map((c) => c['/']), ['/j/*', '/c/*']);
});

test('a redirect host never redirects these paths', async () => {
  for (const host of ['www.mettleup.fit', 'mettleup.fit', 'app.mettleup.fit', 'forgeai.aakashpahuja.in']) {
    for (const path of ['/.well-known/apple-app-site-association', '/.well-known/assetlinks.json']) {
      const res = await ask(`https://${host}${path}`);
      assert.equal(res.status, 200, `${host}${path}`);
      assert.equal(res.headers.get('content-type'), 'application/json', `${host}${path}`);
      assert.equal(res.headers.get('location'), null, `${host}${path}`);
      JSON.parse(await res.text());
    }
  }
});

test('HEAD answers without a body', async () => {
  for (const path of ['/.well-known/assetlinks.json', '/.well-known/apple-app-site-association']) {
    const res = await ask(`https://app.mettleup.fit${path}`, 'HEAD');
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get('content-type'), 'application/json', path);
    assert.equal(res.headers.get('cache-control'), 'public, max-age=3600', path);
    assert.equal(await res.text(), '', path);
  }
});

test('another well-known path is untouched (negative)', () => {
  assert.equal(wellKnownResponse('/.well-known/security.txt', 'GET'), null);
  assert.equal(wellKnownResponse('/.well-known/assetlinks.json', 'POST'), null);
  assert.equal(wellKnownResponse('/.well-known/apple-app-site-association.json', 'GET'), null);
  assert.equal(wellKnownResponse('/.well-known/assetlinks.json/', 'GET'), null);
});

test('the Preview app opens the gym links too', () => {
  const preview = ASSET_LINKS.filter((s) => s.target.package_name === 'com.mettleup.app.preview');
  assert.equal(preview.length, 1);
  assert.deepEqual(preview[0].relation, ['delegate_permission/common.handle_all_urls']);
  assert.deepEqual(preview[0].target.sha256_cert_fingerprints, [PREVIEW_KEY_SHA256]);
  assert.equal(PREVIEW_KEY_SHA256, '05:E8:88:2B:5B:FD:DF:32:35:2E:F6:4E:AB:0B:E4:C2:3D:62:70:9D:C8:75:A3:7A:3A:F3:F8:C3:66:71:CB:6A');
  // negative: the preview key never opens links in the real app, and the real app's keys stay the same 3
  const app = ASSET_LINKS.find((s) => s.target.package_name === 'com.mettleup.app');
  assert.equal(app.target.sha256_cert_fingerprints.includes(PREVIEW_KEY_SHA256), false);
  assert.deepEqual(app.target.sha256_cert_fingerprints, [RELEASE_KEY_SHA256, PLAY_SIGNING_SHA256, PLAY_PREVIOUS_SIGNING_SHA256]);
  assert.equal(preview[0].target.sha256_cert_fingerprints.includes(RELEASE_KEY_SHA256), false);
});

test('the old ForgeAI app is left out', () => {
  assert.equal(ASSET_LINKS.length, 2);
  assert.deepEqual(ASSET_LINKS.map((s) => s.target.package_name), ['com.mettleup.app', 'com.mettleup.app.preview']);
  assert.equal(JSON.stringify(ASSET_LINKS).includes('com.forgeai.app'), false);
  assert.equal(JSON.stringify(APPLE_APP_SITE_ASSOCIATION).includes('com.forgeai.app'), false);
});

test('the answers carry the cache and nosniff headers', async () => {
  for (const path of ['/.well-known/assetlinks.json', '/.well-known/apple-app-site-association']) {
    const res = await ask(`https://app.mettleup.fit${path}`);
    assert.equal(res.headers.get('cache-control'), 'public, max-age=3600', path);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff', path);
  }
});
