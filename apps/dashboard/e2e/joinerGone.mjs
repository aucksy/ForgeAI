// R-1226 (F555): what a shared phone or tablet still holds of the last person who joined on /m/<code>.
import { expect } from '@playwright/test';

/** Every place in this tab that still holds the person: the tab's store and the boxes behind the page on screen. */
function leftOf(page, words) {
  return page.evaluate((list) => {
    const out = [];
    const look = (where, text) => list.forEach((w) => String(text || '').includes(w) && out.push(`${where}: ${w}`));
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      const raw = sessionStorage.getItem(key);
      look(`store ${key}`, raw);
      if (!key.startsWith('mettleup.join.')) continue;
      const kept = JSON.parse(raw);
      for (const f of ['name', 'first', 'last', 'phone', 'gender', 'photo', 'proof', 'proofPhone', 'wa']) if (kept[f]) out.push(`store field ${f}`);
    }
    for (const id of ['first', 'last', 'phone']) if (document.getElementById(id).value) out.push(`box ${id}`);
    for (const id of ['adult', 'health']) if (document.getElementById(id).checked) out.push(`tick ${id}`);
    if (document.querySelector('input[name=gender]:checked')) out.push('gender');
    if (document.getElementById('photo-img').getAttribute('src')) out.push('photo');
    if (document.getElementById('summary-photo')) out.push('summary photo');
    document.querySelectorAll('[data-vars]').forEach((n) => look(`error ${n.id}`, n.dataset.vars));
    look('page', document.querySelector('main').textContent);
    return out;
  }, words);
}

/** Before the join is sent the person must be found (so the check below can fail). */
export async function expectJoinerHeld(page, words) {
  const left = await leftOf(page, words);
  for (const f of ['store field first', 'store field phone', 'box first', 'box phone']) expect(left).toContain(f);
}

/** After it, nothing of the person is left. */
export async function expectJoinerGone(page, words) {
  await expect.poll(() => leftOf(page, words)).toEqual([]);
}
