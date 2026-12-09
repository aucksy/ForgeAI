// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). R-844: the signed requests to the second account's R2.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { amzDate, r2Config, r2Store, s3Encode, signV4 } from './r2s3.js';

test('AWS Signature v4 matches Amazon\'s own published example (GET object with a Range header)', async () => {
  // docs.aws.amazon.com AmazonS3 "Signature Calculations for the Authorization Header", example "GET Object".
  const auth = await signV4({
    method: 'GET', host: 'examplebucket.s3.amazonaws.com', path: '/test.txt', query: {},
    headers: { host: 'examplebucket.s3.amazonaws.com', range: 'bytes=0-9',
      'x-amz-content-sha256': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'x-amz-date': '20130524T000000Z' },
    payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', amzDate: '20130524T000000Z',
    region: 'us-east-1', service: 's3', keyId: 'AKIAIOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  });
  assert.equal(auth, 'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, '
    + 'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41');
});

test('AWS Signature v4 matches Amazon\'s example with a query (GET bucket list)', async () => {
  const auth = await signV4({
    method: 'GET', host: 'examplebucket.s3.amazonaws.com', path: '/', query: { 'max-keys': '2', prefix: 'J' },
    headers: { host: 'examplebucket.s3.amazonaws.com',
      'x-amz-content-sha256': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'x-amz-date': '20130524T000000Z' },
    payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', amzDate: '20130524T000000Z',
    region: 'us-east-1', service: 's3', keyId: 'AKIAIOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  });
  assert.match(auth, /Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7$/);
});

test('R2 is off unless all four values are set; keys keep their slashes, everything else is encoded', () => {
  assert.equal(r2Config({}), null);
  assert.equal(r2Config({ BACKUP_R2_ACCOUNT: 'a', BACKUP_R2_BUCKET: 'b', BACKUP_R2_KEY_ID: 'k' }), null);
  const cfg = r2Config({ BACKUP_R2_ACCOUNT: 'acc', BACKUP_R2_BUCKET: 'mettleup-backups', BACKUP_R2_KEY_ID: 'k', BACKUP_R2_SECRET: 's' });
  assert.equal(cfg.host, 'acc.r2.cloudflarestorage.com');
  assert.equal(s3Encode('snap/2026-12-09/part/0', true), 'snap/2026-12-09/part/0');
  assert.equal(s3Encode('a b+c/d'), 'a%20b%2Bc%2Fd');
  assert.equal(amzDate(new Date('2026-12-09T21:30:05.123Z')), '20261209T213005Z');
});

test('the store signs every call, never sends the secret, lists across pages and reads a refusal in plain words', async () => {
  const calls = [];
  const pages = [
    '<ListBucketResult><IsTruncated>true</IsTruncated><Contents><Key>snap/2026-12-01/meta</Key></Contents><NextContinuationToken>t&amp;2</NextContinuationToken></ListBucketResult>',
    '<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>web/2026-12-01.json</Key></Contents></ListBucketResult>',
  ];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (init.method === 'GET' && url.includes('list-type')) return new Response(pages.shift(), { status: 200 });
    if (init.method === 'GET') return new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 });
    if (init.method === 'PUT' && url.endsWith('/bad')) return new Response('<Error><Code>AccessDenied</Code></Error>', { status: 403 });
    return new Response('', { status: 200 });
  };
  const cfg = r2Config({ BACKUP_R2_ACCOUNT: 'acc', BACKUP_R2_BUCKET: 'mettleup-backups', BACKUP_R2_KEY_ID: 'KEYID', BACKUP_R2_SECRET: 'TOPSECRET' });
  const s = r2Store(cfg, { fetchImpl, now: () => new Date('2026-12-09T21:30:00Z') });
  await s.put('snap/2026-12-10/part/0', new Uint8Array([1, 2, 3]));
  assert.equal(calls[0].url, 'https://acc.r2.cloudflarestorage.com/mettleup-backups/snap/2026-12-10/part/0');
  assert.equal(calls[0].init.method, 'PUT');
  assert.match(calls[0].init.headers.Authorization, /^AWS4-HMAC-SHA256 Credential=KEYID\/20261209\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
  assert.equal(calls[0].init.headers['x-amz-content-sha256'], 'UNSIGNED-PAYLOAD');
  assert.ok(!JSON.stringify(calls[0].init.headers).includes('TOPSECRET'));
  assert.deepEqual(await s.list('snap/'), ['snap/2026-12-01/meta', 'web/2026-12-01.json']);
  assert.match(calls[2].url, /continuation-token=t%262/);
  assert.equal(await s.get('nothing'), null);
  await assert.rejects(s.put('bad', new Uint8Array([1])), /R2 answered 403 AccessDenied/);
  await s.del('snap/2026-12-01/meta');
  assert.equal(calls.at(-1).init.method, 'DELETE');
});
