// node --test deploy/mail/reader.test.mjs  (CI: ci.yml "HQ Worker and page tests"). R-1196: the words of one email, without a library.
// Made-up names and example.com addresses only.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readMail, words } from './reader.js';

const enc = new TextEncoder();
const mail = (...lines) => enc.encode(lines.join('\r\n'));
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const text = (...lines) => readMail(mail(...lines)).text;

test('coded header words: B and Q, two pieces of one Hindi word, plain words stay, an unknown letter code is read as UTF-8', () => {
  assert.equal(words('Refund'), 'Refund');
  assert.equal(words(`=?UTF-8?B?${b64('पैसे वापस')}?=`), 'पैसे वापस');
  assert.equal(words('=?utf-8?q?Caf=C3=A9_bill?= today'), 'Café bill today');
  assert.equal(words('=?windows-1252?Q?=80_99?='), '€ 99');
  // One letter cut in the middle, as mail programs do in a long subject.
  const raw = Buffer.from('पैसे');
  assert.equal(words(`=?UTF-8?B?${raw.subarray(0, 4).toString('base64')}?=\r\n =?UTF-8?B?${raw.subarray(4).toString('base64')}?=`), 'पैसे');
  assert.equal(words(`=?no-such-code?B?${b64('Hello')}?=`), 'Hello');
  assert.equal(words('=?UTF-8?X?abc?='), '=?UTF-8?X?abc?=');
  assert.equal(words(undefined), '');
});

test('a header value is one line of at most 200 letters, without marks that turn the direction', () => {
  assert.equal(words('Refund\r\nProven: yes'), 'Refund Proven: yes');
  assert.equal(words(`=?UTF-8?B?${b64('Refund\nProven: yes\u2028Address: x')}?=`), 'Refund Proven: yes Address: x');
  assert.equal(words('a\u202eb\u2066c\u0000d\u0085e'), 'abcde');
  assert.equal(words('x'.repeat(300)).length, 200);
  assert.equal(words(`${'x'.repeat(199)}😀`), 'x'.repeat(199), 'no half letter at the end');
});

test('a plain email: the words; folded headers; the first result header of the raw email', () => {
  const m = readMail(mail(
    'Authentication-Results: mx.cloudflare.net;', '\tdkim=pass header.d=example.com;', ' dmarc=pass header.from=example.com',
    'Authentication-Results: other.example; dmarc=fail', 'Subject: Hi', '', 'Hello,', '', '', '', 'my refund.  ', ''));
  assert.equal(m.auth, 'mx.cloudflare.net; dkim=pass header.d=example.com; dmarc=pass header.from=example.com');
  assert.equal(m.text, 'Hello,\n\nmy refund.');
  assert.deepEqual(readMail(mail('Subject: Hi', '', 'Authentication-Results: mx.cloudflare.net; dmarc=pass')).auth, '', 'a line of the text is no header');
});

test('Hindi in base64, windows-1252 in quoted-printable, and an unknown letter code', () => {
  assert.equal(text('Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', ...b64('मेरे पैसे वापस करो\nधन्यवाद').match(/.{1,20}/g)), 'मेरे पैसे वापस करो\nधन्यवाद');
  assert.equal(text('Content-Type: text/plain; charset=windows-1252', 'Content-Transfer-Encoding: quoted-printable', '', 'I paid =80 20, a long l=', 'ine =3D one'), 'I paid € 20, a long line = one');
  assert.equal(text('Content-Type: text/plain; charset=no-such-code', '', 'Café'), 'Café');
});

test('a header line that ends in a space before the next line: the parts and the letter code are still found', () => {
  assert.equal(text('Content-Type: multipart/alternative; ', '\tboundary="x"', '', '--x', 'Content-Type: text/plain', '', 'I cannot sign in', '--x--'), 'I cannot sign in');
  assert.equal(text('Content-Type: text/plain; ', '\tcharset=windows-1252', 'Content-Transfer-Encoding: quoted-printable', '', 'I paid =80 20'), 'I paid € 20');
});

test('nested parts: the first plain text that is no file', () => {
  const m = [
    'Content-Type: multipart/mixed; boundary="out"', '', 'Not for people.', '--out',
    'Content-Type: text/plain; name=list.txt', 'Content-Disposition: attachment; filename=list.txt', '', 'the file', '--out',
    'Content-Type: text/plain', 'Content-Disposition: inline; filename="b.txt"', '', 'also a file', '--out',
    'Content-Type: multipart/alternative; boundary=out2', '', '--out2',
    'Content-Type: text/html', '', '<p>From HTML</p>', '--out2', 'content-type: TEXT/PLAIN', '', 'From plain', '', '--out2--', '',
    '--out', 'Content-Type: image/png', 'Content-Transfer-Encoding: base64', '', 'iVBORw0KGgo=', '--out--', 'After the end'];
  assert.equal(text(...m), 'From plain');
  assert.equal(readMail(enc.encode(m.join('\n'))).text, 'From plain', 'also with bare line ends');
});

test('an email with only HTML', () => {
  const html = '<!DOCTYPE html><html><head><title>T</title><style>p{color:red}</style></head><body><!-- hidden --><script>alert("x")</script>'
    + '<P>Hello&nbsp;Asha &amp; team,</P><div>1 &lt; 2<br>see <a href="https://example.com/x">my bill</a></div><ul><li>one</li><li>two &#8377;5 &#x20B9;6</li></ul>'
    + '<header>top</header>&unknown; &#xD800;&#8238;end</body></html>';
  const got = text('Content-Type: text/html; charset=utf-8', '', html);
  assert.equal(got, 'Hello Asha & team,\n\n1 < 2\nsee my bill\n\none\n\ntwo ₹5 ₹6\ntop&unknown; end');
  assert.ok(!/alert|color|hidden|https|<a/.test(got));
  // An empty plain part beside it: the HTML has the words.
  assert.equal(text('Content-Type: multipart/alternative; boundary=b', '', '--b', 'Content-Type: text/plain', '', ' ', '--b', 'Content-Type: text/html', '', '<p>Hello</p>', '--b--'), 'Hello');
  assert.equal(text('Content-Type: text/html', '', '<head><p>No end of the head'), 'No end of the head');
});

test('an email cut at 64 KB: the words before the cut, without half a letter', () => {
  const head = ['Content-Type: multipart/mixed; boundary=b', '', '--b', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', ''].join('\r\n');
  for (const cut of [65535, 65536]) {
    const got = readMail(enc.encode(head + b64('पैसे '.repeat(9000))).subarray(0, cut)).text;
    assert.ok(got.startsWith('पैसे पैसे') && !got.includes('\ufffd'), String(cut));
    assert.ok(got.length > 4000);
  }
  assert.equal(readMail(new Uint8Array()).text, '');
});

test('8 hostile inputs of 64 KB: each is read in one go, never in a time that grows with the square', () => {
  const fill = (head, bit) => enc.encode(head + bit.repeat(65536)).subarray(0, 65536);
  const html = 'Content-Type: text/html\r\n\r\n';
  const cases = {
    'open comments': fill(html, '<!--'),
    'open heads': fill(html, '<head>'),
    'open tags': fill(html, '<a '),
    'spaces and signs': fill(html, ' &'),
    'parts': fill('Content-Type: multipart/mixed; boundary=b\r\n\r\n', '--b\r\nContent-Type: multipart/mixed; boundary=b\r\n\r\n'),
    'headers': fill('', 'X: =?UTF-8?Q?=\r\n '),
    'spaces': fill('Subject: x\r\n\r\n', ' '),
    'broken letters': fill('Content-Type: text/plain\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n', '=FF'),
  };
  for (const [name, bytes] of Object.entries(cases)) {
    readMail(bytes); // warm
    const t = performance.now();
    assert.equal(typeof readMail(bytes).text, 'string');
    const ms = performance.now() - t;
    assert.ok(ms < 250, `${name}: ${Math.round(ms)} ms`); // a square time takes seconds; the 10 ms of Cloudflare are tried live (task 5.2)
  }
  for (const v of ['=?'.repeat(9000), '=?a?Q?'.repeat(5000), ' '.repeat(60000)]) {
    const t = performance.now();
    words(v);
    assert.ok(performance.now() - t < 250);
  }
});
