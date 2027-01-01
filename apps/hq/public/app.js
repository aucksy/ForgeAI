// MettleUp HQ page (#51). Plain static script: no build, no outside files (the Worker's strict CSP
// allows only this address). Every name, number and message from the server is put on screen as
// text (textContent), never as HTML. Nothing is kept in the browser: each page asks the Worker.
import {
  BILLING_CHOICES,
  ENDING_SOON_DAYS,
  FILTERS,
  NOT_READY_WORDS,
  PLAN_CHOICES,
  REASON_KINDS,
  RECORD_KINDS,
  SORTS,
  STATUS_WORDS,
  actionWords,
  afterReply,
  ago,
  aiCostRows,
  assistMonthWords,
  creditRowWords,
  billingBadge,
  branchOf,
  capWords,
  clock,
  codeMessage,
  count,
  csvName,
  dateWords,
  daysLeft,
  deletedWords,
  endOfIndiaDay,
  errorWords,
  feedPhotoSrc,
  feedReportWords,
  feedSure,
  filterNeedsTrial,
  flags,
  groupCards,
  groupPriceWords,
  gymByCode,
  gymsCsv,
  inFilter,
  indiaDayOf,
  matchesSearch,
  needsLines,
  CALL_CHECK,
  spacedNumber,
  CALL_ME_SCREEN,
  answerLink,
  callMatches,
  callRequest,
  mailOf,
  logRows,
  needsRose,
  needsTotal,
  readLogLines,
  faultRows,
  roomSystemLines,
  NOT_CHECKED_WORDS,
  PAY_STATUS_CHOICES,
  CHECK_LIST_CHOICES,
  checkDoneWords,
  checkReasonWords,
  checkWords,
  confirmWords,
  outcomeWords,
  paymentWords,
  underpaidWords,
  overpaidWords,
  firstBranchDeleteWords,
  megabytes,
  planPickValue,
  plusLifeWords,
  planWords,
  newPinLines,
  ownerBackWords,
  presentOwnersLine,
  recordCells,
  removedOwnerLine,
  rupeesExact,
  replySeenWords,
  replyWords,
  ringWords,
  testWords,
  leadFrom,
  sortGyms,
  summary,
  testKind,
  titleWithCount,
  trialPicks,
  webPageWords,
  outageLines,
  whatsappLines,
  aiLines,
  webTotalWords,
  usageLine,
  when,
  cleanMobile,
  keepMobile,
} from './logic.js';

const main = document.getElementById('main');

// ------------------------------------------------------------------ small helpers
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

/** One of the page's icons (index.html's sprite), drawn as a line picture. */
function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'ic');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

class HqError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

async function api(path, body) {
  const init = body === undefined
    ? { credentials: 'same-origin' }
    : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  let res;
  try {
    res = await fetch(path, init);
  } catch (e) {
    console.warn('[hq] no answer', path, e);
    throw new HqError('OFFLINE');
  }
  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    console.warn('[hq] answer was not JSON', path, res.status, e);
  }
  if (res.status === 401 && data && data.error === 'SIGN_IN') {
    location.href = `/auth/login?back=${encodeURIComponent(`/${location.hash}`)}`;
    throw new HqError('SIGN_IN');
  }
  if (!res.ok) throw new HqError((data && data.error) || 'UNKNOWN');
  return data;
}

function note(words, tone = 'bad') {
  return h('p', { class: `note ${tone}`, role: tone === 'bad' ? 'alert' : 'status' }, words);
}

function fail(box, e) {
  const code = e instanceof HqError ? e.code : 'UNKNOWN';
  if (!(e instanceof HqError)) console.error('[hq]', e);
  box.replaceChildren(note(errorWords(code)));
  if (code === 'FRESH') {
    box.append(h('p', {}, h('a', { class: 'button', href: `/auth/login?fresh=1&back=${encodeURIComponent(`/${location.hash}`)}` }, 'Sign in again')));
  }
}

/**
 * A button that runs an action once at a time, showing what happened in `out`. `sure`: a question
 * asked first (for actions that are hard to undo); "Cancel" does nothing.
 */
function action(label, run, { tone = '', out, sure } = {}) {
  const b = h('button', { class: `button ${tone}`, type: 'button' }, label);
  b.addEventListener('click', async () => {
    const question = typeof sure === 'function' ? sure() : sure;
    if (question && !window.confirm(question)) return;
    b.disabled = true;
    if (out) out.replaceChildren();
    try {
      await run();
    } catch (e) {
      if (out) fail(out, e);
      else console.error('[hq] action failed', e);
    } finally {
      b.disabled = false;
    }
  });
  return b;
}

function stat(label, value, hint) {
  return h('div', { class: 'stat' }, h('span', { class: 'stat-value' }, value), h('span', { class: 'stat-label' }, label), hint ? h('span', { class: 'stat-hint' }, hint) : null);
}

function flagList(g) {
  const list = flags(g);
  return list.length ? h('span', { class: 'flags' }, list.map((f) => h('span', { class: `flag ${f.tone}` }, f.words))) : null;
}

function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', {}, hint) : null);
}

function select(options, value) {
  const s = h('select', {}, options.map(([v, words]) => h('option', { value: v }, words)));
  if (value !== undefined) s.value = value;
  return s;
}

function loading() {
  show(h('p', { class: 'muted' }, 'Loading…'));
}

// R-601: the read log's red warning, the logs key reminder, or the grey "off" line, on top of every page.
// F551: above it, WhatsApp's red line (or its grey "switched off" line). R-1263: between them, the red line of the AI.
// Filled from /api/needs (every minute, refreshNeeds).
const banner = document.createElement('div');
banner.className = 'banner';
banner.hidden = true;
function renderBanner(d) {
  const lines = [...outageLines(d && d.outage), ...whatsappLines(d && d.whatsapp), ...aiLines(d && d.ai), ...readLogLines(d && d.readLog)];
  banner.replaceChildren(...lines.map((l) => (l.tone === 'muted' ? h('p', { class: 'muted' }, l.words) : note(l.words, l.tone))));
  banner.hidden = lines.length === 0;
}

/** The page's content (null and false are skipped, so optional parts can be written inline). */
function show(...kids) {
  main.replaceChildren(banner, ...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
}

let gymsCache = [];
let gymsData = null;
let showTestGyms = false;
// The gym list's search, filter and sort, kept while HQ is open (never saved in the browser).
const listState = { q: '', filter: 'all', sort: 'new' };

// ------------------------------------------------------------------ All gyms
async function gymsPage() {
  loading();
  gymsData = await api('/api/gyms');
  gymsCache = gymsData.gyms;
  groupsCache = Array.isArray(gymsData.groups) ? gymsData.groups : [];
  renderGyms();
}

// #41 (0031): gym businesses with several branches. Kept from the last gym list (never saved).
let groupsCache = [];

/** "Gym groups": each business with its branches and their members (counts only). */
function groupsCard(groups, gyms, now, ready) {
  const cards = groupCards(groups, gyms);
  if (!cards.length) return null;
  return h('div', { class: 'card' },
    h('h2', {}, `Gyms with branches (${cards.length})`),
    cards.map((c) => h('div', { class: 'stack' },
      h('p', {}, h('strong', {}, c.name), ` · ${count(c.branches.length, 'branch', 'branches')} · ${c.membersRegister} members in the registers, ${c.membersApp} in the app`),
      h('ul', {}, c.branches.map((b) => {
        const badge = ready && b.gym ? billingBadge(b.gym, now) : null;
        return h('li', {},
          h('a', { href: `#gym/${b.gymId}` }, b.name),
          ` · ${b.joinCode}${b.receiptPrefix ? ` · receipts ${b.receiptPrefix}/…` : ''} · ${b.membersRegister} members (${b.membersApp} in app)`,
          badge ? h('span', { class: `flag ${badge.tone}` }, ` ${badge.words}`) : null);
      })),
      h('p', { class: 'muted' }, groupPriceWords(c.branches.length)))));
}

function openGym(g) {
  location.hash = `#gym/${g.gymId}`;
}

function gymRow(g, now, ready) {
  const badge = ready ? billingBadge(g, now) : null;
  // One wrapper per cell, so on a phone (style.css) the label sits left and the value block right.
  const cell = (label, attrs, ...kids) => h('td', { ...attrs, 'data-label': label }, h('div', { class: 'cell' }, ...kids));
  return h('tr', { tabindex: '0', onclick: () => openGym(g), onkeydown: (e) => e.key === 'Enter' && openGym(g) },
    cell('Gym', {}, h('strong', {}, g.name), h('div', { class: 'muted' }, `${g.joinCode} · ${STATUS_WORDS[g.status] || g.status}`),
      branchLine(g.gymId), flagList(g)),
    ready ? cell('Free trial or plan', {}, badge ? h('span', { class: `flag ${badge.tone}` }, badge.words) : h('span', { class: 'muted' }, '–')) : null,
    cell('Members', { class: 'num' }, `${g.membersRegister}`, h('div', { class: 'muted' }, `${g.membersApp} in app`)),
    cell('Check-ins 7 / 30 days', { class: 'num' }, `${g.checkins7} / ${g.checkins30}`),
    cell('Last desk activity', {}, ago(g.lastDeskActivity, now), h('div', { class: 'muted' }, `${count(g.staff, 'person', 'people')} · ${count(g.liveDevices, 'device')}`)),
    cell('Owner', {}, h('span', {}, g.ownerName || ''), h('div', {}, g.ownerPhone ? h('a', { href: `tel:+91${g.ownerPhone}`, onclick: (e) => e.stopPropagation() }, g.ownerPhone) : '')),
  );
}

/** "Branch 2 of 3 · Iron Temple" under a gym that is a branch of a business; null otherwise. */
function branchLine(gymId) {
  const b = branchOf(groupsCache).get(gymId);
  return b && b.branches >= 2 ? h('div', { class: 'muted' }, `Branch ${b.branchNo} of ${b.branches} · ${b.groupName}`) : null;
}

function renderGyms() {
  const data = gymsData;
  const now = Date.now();
  const ready = data.plansReady === true;
  const hidden = data.gyms.filter((g) => testKind(g)).length;
  const base = showTestGyms ? data.gyms : data.gyms.filter((g) => !testKind(g));
  if (!ready && filterNeedsTrial(listState.filter)) listState.filter = 'all';
  if (!ready && listState.sort === 'trial') listState.sort = 'new';
  const s = summary(base, now);
  const createOut = h('div');
  const exportOut = h('div');
  const tableBox = h('div');
  const countLine = h('p', { class: 'muted', role: 'status' });
  let shown = [];

  const filterPick = select(FILTERS.filter(([f]) => ready || !filterNeedsTrial(f)), listState.filter);
  const sortPick = select(SORTS.filter(([k]) => ready || k !== 'trial'), listState.sort);
  const search = h('input', { type: 'search', value: listState.q, placeholder: 'Gym, code, owner or mobile', autocomplete: 'off', 'aria-label': 'Search gyms' });

  const draw = () => {
    shown = sortGyms(base.filter((g) => matchesSearch(g, listState.q) && inFilter(g, listState.filter, now)), listState.sort, now);
    const filtered = listState.q.trim() || listState.filter !== 'all';
    countLine.textContent = filtered ? `Showing ${shown.length} of ${count(base.length, 'gym')}.` : `${count(base.length, 'gym')}. Tap a gym for more.`;
    if (shown.length) {
      tableBox.replaceChildren(h('div', { class: 'table-wrap' }, h('table', { class: 'gym-table' },
        h('thead', {}, h('tr', {}, ['Gym', ready ? 'Free trial or plan' : null, 'Members', 'Check-ins 7 / 30 days', 'Last desk activity', 'Owner']
          .filter(Boolean).map((t) => h('th', {}, t)))),
        h('tbody', {}, shown.map((g) => gymRow(g, now, ready))))));
    } else if (base.length === 0) {
      tableBox.replaceChildren(h('div', { class: 'card empty' }, h('p', {}, hidden ? 'No real gyms yet. The test and demo gyms are hidden.' : 'No gyms yet.'),
        h('p', { class: 'muted' }, 'A gym appears here the moment its owner taps “Start my gym”, or when you use “Make a gym”.')));
    } else {
      tableBox.replaceChildren(h('div', { class: 'card empty' }, h('p', {}, 'No gym matches.'),
        h('button', { class: 'button', type: 'button', onclick: () => { listState.q = ''; listState.filter = 'all'; search.value = ''; filterPick.value = 'all'; draw(); } }, 'Show all gyms')));
    }
  };
  const pickFilter = (f) => {
    listState.filter = f;
    filterPick.value = f;
    draw();
    tableBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  search.addEventListener('input', () => { listState.q = search.value; draw(); });
  filterPick.addEventListener('change', () => { listState.filter = filterPick.value; draw(); });
  sortPick.addEventListener('change', () => { listState.sort = sortPick.value; draw(); });

  const tile = (label, value, hint, filter) => (filter
    ? h('button', { class: 'stat stat-button', type: 'button', onclick: () => pickFilter(filter), 'aria-label': `${label}: ${value}. Show them.` },
        h('span', { class: 'stat-value' }, value), h('span', { class: 'stat-label' }, label), hint ? h('span', { class: 'stat-hint' }, hint) : null)
    : stat(label, value, hint));

  show(
    h('div', { class: 'page-head' }, h('h1', {}, 'All gyms'), h('button', { class: 'button', type: 'button', onclick: () => createGymForm(createOut, {}) }, 'Make a gym')),
    createOut,
    h('div', { class: 'stats' },
      tile('Gyms', `${s.gyms}`, `${s.newWeek} new this week`, 'all'),
      tile('Members', s.members.toLocaleString('en-IN'), `${s.membersApp.toLocaleString('en-IN')} in the member app`),
      ready ? tile(`Free trials ending in ${ENDING_SOON_DAYS} days`, `${s.endingSoon}`, `${s.onTrial} on a free trial`, 'ending') : null,
      ready ? tile('Trial or plan ended, not paid', `${s.ended}`, 'call them about a plan', 'ended') : null,
      ready ? tile('Paying', `${s.paying}`, 'monthly, yearly or lifetime', 'paying') : null,
      tile('Need a look', `${s.needLook}`, 'paused, warnings, not checked', 'look')),
    ready || base.length === 0 ? null : note(NOT_READY_WORDS, 'warn'),
    data.webOk ? null : note('Feedback, leads and AI use could not be read right now.', 'warn'),
    groupsCard(data.groups, data.gyms, now, ready),
    h('div', { class: 'toolbar' },
      field('Search', search), field('Show', filterPick), field('Sort', sortPick)),
    h('div', { class: 'row wrap between' },
      countLine,
      hidden ? h('label', { class: 'muted check' },
        h('input', { type: 'checkbox', checked: showTestGyms, onchange: (e) => { showTestGyms = e.target.checked; renderGyms(); } }),
        ` Show test and demo gyms (${hidden})`) : null,
      action('Export these gyms (CSV)', () => exportGyms(shown, exportOut), { out: exportOut })),
    exportOut,
    tableBox,
    h('p', { class: 'muted' }, 'Counts and gym-level facts only. Member names and numbers are never shown in HQ; they stay behind support access, which the gym owner sees.'),
  );
  draw();
}

/** "Export gyms (CSV)": written to the log first, then the file of what the list shows. */
async function exportGyms(list, out) {
  if (!list.length) {
    out.replaceChildren(note('No gyms in the list to export.', 'warn'));
    return;
  }
  await api('/api/gyms/export-log', { gyms: list.length, withTestGyms: showTestGyms, filter: listState.filter });
  const url = URL.createObjectURL(new Blob([gymsCsv(list)], { type: 'text/csv;charset=utf-8' }));
  const link = h('a', { href: url, download: csvName() });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  out.replaceChildren(note(`Downloaded ${count(list.length, 'gym')} (${csvName()}). It has owners’ names and mobiles: keep it private.`, 'good'));
}

function createGymForm(box, { gymName = '', phone = '', leadId = null }) {
  const name = h('input', { value: gymName, maxlength: '60', autocomplete: 'off' });
  const owner = h('input', { maxlength: '60', autocomplete: 'off' });
  // R-580: no length limit (it cut "+91 98765 43210" before it was cleaned); the box keeps the 10 digits itself.
  const mobile = h('input', { value: cleanMobile(phone), type: 'tel', inputmode: 'tel', autocomplete: 'off' });
  keepMobile(mobile);
  const out = h('div');
  box.replaceChildren(h('div', { class: 'card' },
    h('h2', {}, leadId ? 'Make a gym for this lead' : 'Make a gym'),
    field('Gym name', name), field('Owner’s name', owner), field('Owner’s mobile', mobile, '10 digits'),
    action('Make the gym', async () => {
      const r = await api('/api/gym/create', { gymName: name.value, ownerName: owner.value, phone: cleanMobile(mobile.value), leadId });
      out.replaceChildren(codeCard(r.name, r.code, `Gym made: ${r.name}, gym code ${r.joinCode}.`, cleanMobile(mobile.value)));
    }, { out }),
    out));
  name.focus();
}

/** `call`: made in "Owner lost their sign-in", while the owner is on the call: 'call' (the saved number) or 'video' (that number is gone). */
function codeCard(gymName, code, lead, phone, call, moved) {
  const msg = codeMessage(gymName, code, phone);
  const copied = h('span', { class: 'muted' });
  return h('div', { class: 'card good' },
    lead ? h('p', {}, lead) : null,
    h('p', {}, 'The owner’s sign-in code (works once, for 30 minutes):'),
    h('p', { class: 'code' }, code),
    h('p', { class: 'muted' }, call ? 'Read this code out on the same call. It is not kept anywhere.' : 'Send it on WhatsApp. It is not kept anywhere: copy it now.'),
    call === 'video' ? note(`Do not send it to ${phone}.`, 'warn') : null,
    // The code belongs to the login, and the login has this number: the owner's own old number does not open it after a move.
    call === 'video' ? h('p', {}, `The owner taps “Sign in”, types the number ${phone} and this code.${moved ? ' That is not their own number now: then they tap “Change number” in Staff & sign-in at once.' : ''}`) : null,
    // No message to send when the number is gone: it would go to the lost phone.
    ...(call === 'video' ? [] : [h('textarea', { readonly: true, rows: '6' }, msg),
    h('button', {
      class: 'button', type: 'button', onclick: async () => {
        try {
          await navigator.clipboard.writeText(msg);
          copied.textContent = ' Copied.';
        } catch (e) {
          console.warn('[hq] copy failed', e);
          copied.textContent = ' Could not copy: select the text above.';
        }
      },
    }, 'Copy the message'), copied]));
}

// ------------------------------------------------------------------ One gym
/** The gym page's "Free trial and plan" card (0030, R-97). Before 0030: one line saying so. */
function planCard(g, id, ready) {
  const head = h('h2', {}, 'Free trial and plan');
  if (!ready) return h('div', { class: 'card' }, head, note(NOT_READY_WORDS, 'warn'));
  const now = Date.now();
  const badge = billingBadge(g, now);
  const trialOut = h('div');
  const planOut = h('div');

  // Extend (or shorten) the free trial: quick picks, never past the cap.
  const picks = trialPicks(g, now);
  const pick = select(picks.map((p) => [p.endsAt, p.label]));
  const trialWhy = h('input', { maxlength: '300', placeholder: 'Why (for example: moving 300 members over from Excel)' });
  const extend = picks.length
    ? h('div', { class: 'stack' },
        field('New end of the free trial', pick),
        field('Why', trialWhy, 'Written in the log. The gym owner reads this.'),
        action('Save the new end', async () => {
          await api('/api/gym/trial', { gymId: id, endsAt: pick.value, reason: trialWhy.value });
          await gymPage(id, `Saved: the free trial now ends ${dateWords(pick.value)}.`);
        }, { out: trialOut }),
        trialOut)
    : note('This free trial is already as long as it can be.', 'warn');

  // The plan, set by hand after a payment.
  const planPick = select(PLAN_CHOICES, planPickValue(g.plan));
  const billPick = select(BILLING_CHOICES, g.billing || 'monthly');
  const until = h('input', { type: 'date', value: indiaDayOf(g.paidUntil) });
  const planWhy = h('input', { maxlength: '300', placeholder: 'Why (for example: paid ₹4,999 by UPI on 24 Oct)' });
  const billField = field('Paid', billPick);
  const untilField = field('Paid until', until, 'The last day the money received covers.');
  const sync = () => {
    billField.hidden = !planPick.value;
    untilField.hidden = !planPick.value || billPick.value === 'lifetime';
  };
  planPick.addEventListener('change', sync);
  billPick.addEventListener('change', sync);
  sync();

  return h('div', { class: 'card' }, head,
    badge ? h('p', {}, h('span', { class: `flag ${badge.tone}` }, badge.words)) : null,
    h('p', {}, g.trialEndsAt ? `Free trial: started ${dateWords(g.trialStartsAt)}, ends ${dateWords(g.trialEndsAt)}.` : 'No free trial on record.'),
    h('p', {}, `Plan: ${planWords(g) || 'none yet'}.`),
    h('p', { class: 'muted' }, `${capWords(g)} Nothing is locked when the free trial ends: members keep their app and the gym keeps its records. To stop a gym, pause it under Status.`),
    h('h3', {}, 'Change the free trial'),
    extend,
    h('h3', {}, 'Set the plan'),
    h('div', { class: 'stack' },
      field('Plan', planPick), billField, untilField,
      field('Why', planWhy, 'Written in the log. The gym owner reads this.'),
      action('Save the plan', async () => {
        const plan = planPick.value || null;
        await api('/api/gym/plan', { gymId: id, plan, billing: plan ? billPick.value : null, paidUntil: plan && billPick.value !== 'lifetime' ? endOfIndiaDay(until.value) : null, reason: planWhy.value });
        await gymPage(id, plan ? 'Saved: the plan is set.' : 'Saved: no plan (back on the free trial).');
      }, { out: planOut, sure: () => (planPick.value ? null : 'Take the plan off this gym? It goes back to its free trial.') }),
      planOut));
}

/**
 * The card "Owner lost their sign-in" (R-1188): what happened with a new PIN in the last 14 days, how HQ made sure,
 * the new sign-in code, and the owners who were removed in the last 30 days. `ownerBack` = { staffId, words } right
 * after "Bring this owner back": the words show here, and that owner is picked for the code.
 */
function resetCard(g, id, ownerBack) {
  const pins = h('div', { class: 'stack' });
  const showPins = (rows) => pins.replaceChildren(...newPinLines(rows).map((l) => (l.tone === 'warn' ? note(l.words, 'warn') : h('p', { class: l.tone === 'muted' ? 'muted' : null }, l.words))));
  showPins(g.newPins);

  const ownerPick = g.owners.length > 1 ? select(g.owners.map((o) => [o.staffId, `${o.name} (${o.phone})`])) : null;
  if (ownerPick && ownerBack && g.owners.some((o) => o.staffId === ownerBack.staffId)) ownerPick.value = ownerBack.staffId;

  const how = select([
    ['', 'Choose one'],
    ['call', 'I called the number that was saved before, and the owner confirmed'],
    ['video', 'The number is gone: the owner showed the gym and an ID on a video call, and knew 2 things about it'],
  ], '');
  const howHint = h('p', { class: 'muted' }, 'Ask 2 things that you can compare on this page: the day the gym started on MettleUp, and its plan or last payment to MettleUp.');
  // A phone cuts the long choice in its closed box: the whole sentence stands under it.
  const howSaid = h('p', { class: 'muted' }, '');
  howSaid.hidden = true;
  how.addEventListener('change', () => {
    howSaid.hidden = !how.value;
    howSaid.textContent = how.value ? `You say: ${how.options[how.selectedIndex].textContent}.` : '';
    // A choice is made: "Choose how you made sure first." goes. A code that was made stays.
    for (const out of [resetOut, removedOut]) if (out.querySelector('.note.bad')) out.replaceChildren();
  });
  const needHow = () => { if (!how.value) throw new HqError('CONFIRM_CALL'); };

  const resetOut = h('div');
  const removed = Array.isArray(g.removedOwners) ? g.removedOwners : [];
  const removedOut = h('div');
  return h('div', { class: 'card', id: 'owner-signin-card' },
    h('h2', {}, 'Owner lost their sign-in'),
    ownerBack ? note(ownerBack.words, 'good') : null,
    h('ol', {},
      h('li', {}, 'Call the number that was saved before, never a number from the email.'),
      h('li', {}, 'Ask the 2 things below on every call: somebody else can hold that number. If an answer is wrong, make no code.'),
      h('li', {}, 'The code works at once, also while a new PIN waits. All sign-ins of this owner end; they set a new PIN after signing in with this code.')),
    pins,
    ownerPick ? field('Which owner', ownerPick) : null,
    field('How did you make sure?', how),
    howSaid,
    howHint,
    action('Make a new sign-in code', async () => {
      needHow();
      const madeSure = how.value;
      const r = await api('/api/gym/reset-signin', { gymId: id, staffId: ownerPick ? ownerPick.value : null, called: true, how: madeSure });
      resetOut.replaceChildren(codeCard(g.name, r.code, `For ${r.name}, ${r.phone}.`, r.phone, madeSure,
        (Array.isArray(g.newPins) ? g.newPins : []).some((p) => p.newNumber && p.state === 'started')));
      // The code ended the request that waited: read the lines again. The code on the page must stay in any case.
      try {
        showPins((await api(`/api/gym?id=${encodeURIComponent(id)}`)).gym.newPins);
      } catch (e) {
        console.warn('[hq] the new PIN lines were not read again', e);
      }
    }, { out: resetOut }),
    resetOut,
    removed.length
      ? h('div', { class: 'stack' },
          h('h3', {}, 'Removed owners, last 30 days'),
          g.owners.length ? note(presentOwnersLine(g.owners), 'warn') : null,
          removed.map((o) => h('div', { class: 'stack' },
            h('p', {}, removedOwnerLine(o)),
            action('Bring this owner back', async () => {
              needHow();
              const r = await api('/api/gym/restore-owner', { gymId: id, staffId: o.staffId, how: how.value });
              await gymPage(id, '', { staffId: o.staffId, words: r.error === 'ALREADY' ? `${o.name} is on the list already.` : ownerBackWords(r.name) });
            }, { tone: 'danger', out: removedOut, sure: () => (how.value ? `Bring ${o.name} back? Every other owner of this gym is signed out and needs a new sign-in code.` : null) }))),
          removedOut)
      : null);
}

async function gymPage(id, flash = '', ownerBack = null) {
  loading();
  const data = await api(`/api/gym?id=${encodeURIComponent(id)}`);
  const g = data.gym;
  const out = h('div');
  const accessBox = h('div');
  const historyBox = h('div');

  const statusActions = [];
  if (g.status === 'trial') {
    statusActions.push(h('p', { class: 'muted' }, 'New gyms start as “New, not checked yet” until you have looked at them (a real gym, a real owner). This is not the free trial.'));
    statusActions.push(action('Mark as checked', async () => { await api('/api/gym/status', { gymId: id, status: 'active' }); await gymPage(id, 'Marked as checked.'); }, { out }));
  }
  if (g.status !== 'suspended') {
    const why = h('input', { placeholder: 'Why (the gym owner is told this by you)', maxlength: '300' });
    statusActions.push(h('p', { class: 'muted' }, 'Pausing makes the gym read-only: staff can sign in, look and download, but cannot add or change anything. Members keep their app.'));
    statusActions.push(h('div', { class: 'row' }, why, action('Pause the gym', async () => {
      await api('/api/gym/status', { gymId: id, status: 'suspended', reason: why.value });
      await gymPage(id, 'The gym is paused.');
    }, { tone: 'danger', out, sure: () => `Pause ${g.name}? Nobody at the gym can add or change anything until you un-pause it.` })));
  } else {
    statusActions.push(action('Un-pause the gym', async () => { await api('/api/gym/status', { gymId: id, status: 'active' }); await gymPage(id, 'The gym is working again.'); }, { out }));
  }

  const reset = resetCard(g, id, ownerBack);

  // Sign out everywhere.
  const soWhy = h('input', { placeholder: 'Why (for example: owner reported a lost phone)', maxlength: '300' });
  const soOut = h('div');
  const signOut = h('div', { class: 'card' },
    h('h2', {}, 'Sign the gym out everywhere'),
    h('p', { class: 'muted' }, 'Every phone and computer of this gym is signed out at once. They sign in again with a new code. The gym owner reads the reason.'),
    soWhy,
    action('Sign out everywhere', async () => {
      const r = await api('/api/gym/sign-out-all', { gymId: id, reason: soWhy.value });
      soOut.replaceChildren(note(`${count(r.devices, 'device')} signed out.${r.oldOwnerKeys ? ' This gym also has an old browser key; tell Claude.' : ''}`, 'good'));
    }, { tone: 'danger', out: soOut, sure: () => `Sign every phone and computer of ${g.name} out now?` }),
    soOut);

  // AI limit.
  const limit = h('input', { type: 'number', min: '0', max: '200', value: data.aiLimit ?? '', inputmode: 'numeric' });
  const aiOut = h('div');
  const ai = h('div', { class: 'card' },
    h('h2', {}, 'AI column matching'),
    data.aiDays === null
      ? note('AI use could not be read right now.', 'warn')
      : h('p', {}, data.aiDays.length
          ? `Last 30 days: ${count(data.aiDays.reduce((n, d) => n + d.calls, 0), 'read')}, about ${rupeesExact(data.aiDays.reduce((n, d) => n + d.rupees, 0))}.`
          : 'No AI use in the last 30 days.'),
    field('Reads a day for this gym', limit, `Normal: ${data.normalAiLimit}. 0 switches it off for this gym.`),
    h('div', { class: 'row' },
      action('Save the limit', async () => {
        const r = await api('/api/ai/limit', { gymId: id, perDay: limit.value === '' ? null : Number(limit.value) });
        aiOut.replaceChildren(note(`Saved: ${r.aiLimit} a day.`, 'good'));
      }, { out: aiOut }),
      action('Back to normal', async () => {
        const r = await api('/api/ai/limit', { gymId: id, perDay: null });
        limit.value = String(r.aiLimit);
        aiOut.replaceChildren(note(`Back to normal: ${r.aiLimit} a day.`, 'good'));
      }, { out: aiOut })),
    aiOut);

  // F201 (0071): the AI assistant's credits. HQ adds a pack after the payment shows (or free credits), with a note.
  const credits = creditsCard(g, id, data);

  renderAccess(accessBox, g, id);

  show(
    h('a', { class: 'back', href: '#gyms' }, '‹ All gyms'),
    h('div', { class: 'page-head' }, h('h1', {}, g.name), h('span', { class: `badge ${g.status}` }, STATUS_WORDS[g.status] || g.status)),
    h('p', { class: 'muted' }, `Gym code ${g.joinCode} · started ${when(g.createdAt)}`),
    branchLine(id),
    flash ? note(flash, 'good') : null,
    flagList({ ...g, aiLimit: null }),
    h('div', { class: 'stats' },
      stat('Members in the register', `${g.membersRegister}`),
      stat('Members in the app', `${g.membersApp}`),
      stat('Check-ins, 7 days', `${g.checkins7}`, `${g.checkins30} in 30 days`),
      stat('Receipts cancelled this month', `${g.receiptsCancelledThisMonth}`),
      stat('Shop orders, 30 days', `${g.orders30}`),
      stat('Staff', `${g.staff}`, `${g.liveDevices} devices signed in`),
      stat('Wrong sign-in codes, 24 h', `${g.failedSignins24h}`),
      stat('Last desk activity', ago(g.lastDeskActivity))),
    h('div', { class: 'card' }, h('h2', {}, 'Owner'),
      g.owners.length ? g.owners.map((o) => h('p', {}, `${o.name} · `, h('a', { href: `tel:+91${o.phone}` }, o.phone))) : h('p', {}, 'No owner on the list.')),
    g.deleteRequest ? h('div', { class: 'card warn' }, h('p', {}, `Delete asked ${when(g.deleteRequest.requestedAt)}: day ${g.deleteRequest.day} of 30.`), h('a', { href: '#deletes' }, 'Open delete requests')) : null,
    planCard(g, id, data.plansReady === true),
    webPageCard(g, id, data),
    h('div', { class: 'card' }, h('h2', {}, 'Status'), h('div', { class: 'stack' }, statusActions), out),
    accessBox,
    reset,
    signOut,
    credits,
    ai,
    h('div', { class: 'card' }, h('h2', {}, 'Sign-in history'),
      h('p', { class: 'muted' }, 'Sign-ins, sign-outs, wrong codes and saves in the admin app (kept 7 days; 1 year from 13 May 2027).'),
      action('Show sign-in history', async () => {
        const r = await api(`/api/gym/access-log?id=${encodeURIComponent(id)}`);
        const counts = Object.entries(r.counts7Days || {}).map(([k, n]) => `${ACCESS_WORDS[k] || k}: ${n}`).join(' · ');
        historyBox.replaceChildren(
          h('p', { class: 'muted' }, r.detailed
            ? 'Support access is open, so names, devices and addresses show (the gym owner sees this look).'
            : 'Times only. Names, devices and addresses show only while support access is open.'),
          counts ? h('p', {}, `Last 7 days: ${counts}`) : null,
          r.rows.length
            ? h('div', { class: 'table-wrap' }, h('table', { class: 'stack-table' }, h('tbody', {}, r.rows.map((x) => h('tr', {}, h('td', {}, when(x.at)), h('td', { 'data-label': 'What' }, ACCESS_WORDS[x.action] || x.action),
                r.detailed ? h('td', { 'data-label': 'Who' }, x.person || '') : null, r.detailed ? h('td', { class: 'muted', 'data-label': 'Device' }, x.device || '') : null, r.detailed ? h('td', { class: 'muted', 'data-label': 'From' }, x.ip || '') : null)))))
            : h('p', {}, 'Nothing yet.'));
      }, { out: historyBox }),
      historyBox),
    h('div', { class: 'card' }, h('h2', {}, 'What HQ did here'),
      g.recentHq.length ? h('ul', { class: 'plain' }, g.recentHq.map((a) => h('li', {}, `${when(a.at)} · ${actionWords(a.action)}${a.reason ? ` · ${a.reason}` : ''}`))) : h('p', {}, 'Nothing yet.')),
  );
  if (ownerBack) reset.scrollIntoView({ block: 'start' });
}

function creditsCard(g, id, data) {
  const head = h('h2', {}, 'AI Assistant credits');
  const w = data.aiCredits;
  if (!w) return h('div', { class: 'card' }, head, note(errorWords('AI_NOT_READY'), 'warn'), assistLimitPart(g, id, data));
  const out = h('div');
  const howMany = h('input', { type: 'number', min: '-5000', max: '5000', step: '1', inputmode: 'numeric', placeholder: '150' });
  const kind = select([['purchase', 'A pack the gym paid for'], ['grant', 'Free credits from MettleUp']], 'purchase');
  const why = h('input', { maxlength: '300', placeholder: 'Note (for example: paid ₹399 by UPI on 12 Nov)' });
  const recent = Array.isArray(w.recent) ? w.recent.slice(0, 10) : [];
  return h('div', { class: 'card' }, head, assistLimitPart(g, id, data),
    h('p', {}, `Balance: ${count(w.balance, 'credit')}. Free every month on this plan: ${w.monthly_free}.`),
    h('p', {}, `This month: ${assistMonthWords(w, data.assistMonth)}.`),
    data.assistMonth ? h('p', { class: 'muted' }, `AI cost this month: about ${rupeesExact(data.assistMonth.rupees)}.`) : null,
    recent.length
      ? h('ul', { class: 'plain' }, recent.map((r) => h('li', {}, `${when(new Date(r.at).toISOString())} · ${creditRowWords(r)}`)))
      : h('p', { class: 'muted' }, 'No credits added or used yet. The owner gets 20 starter credits the first time they open the AI Assistant, and free credits every month while on a paid yearly or lifetime plan: 50 on Starter, 100 on Pro.'),
    h('h3', {}, 'Add AI credits'),
    h('div', { class: 'stack' },
      field('Credits', howMany, 'Packs: 50 (₹149), 150 (₹399), 500 (₹999). A minus number takes free credits back.'),
      field('What it is', kind),
      field('Note', why, 'Written in the log. No names, please.'),
      action('Add AI credits', async () => {
        const r = await api('/api/gym/ai-credits', { gymId: id, credits: Number(howMany.value), kind: kind.value, note: why.value });
        await gymPage(id, `Saved: ${g.name} now has ${count(r.balance, 'AI credit')}.`);
      }, { out, sure: () => `${Number(howMany.value) < 0 ? 'Take back' : 'Add'} ${Math.abs(Number(howMany.value) || 0)} AI credits ${Number(howMany.value) < 0 ? 'from' : 'to'} ${g.name}?` }),
      out));
}

/**
 * R-563 (owner, 15 Nov 2026): one gym's web page, on by default. Off: its page does not open, its admin app hides
 * "Your web page" and the set-up step; the join link keeps working. The first line says when pages are off for every
 * gym (the panel's GYM_PAGES), so he sees why no gym has a page yet.
 */
function webPageCard(g, id, data) {
  const w = webPageWords(data.webPage, data.pagesLive, g.name);
  const out = h('div');
  const why = h('input', { maxlength: '300', placeholder: 'Why (optional, written in the log)' });
  const on = data.webPage ? data.webPage.pageOn !== false : null;
  return h('div', { class: 'card', id: 'web-page-card' },
    h('h2', {}, 'Web page'),
    w.global ? note(w.global, 'warn') : null,
    h('p', {}, w.state),
    w.page ? h('p', { class: 'muted' }, w.page) : null,
    w.button
      ? h('div', { class: 'stack' },
          on ? field('Note', why) : null,
          action(w.button, async () => {
            await api('/api/gym/web-page', { gymId: id, on: !on, reason: on ? why.value : '' });
            await gymPage(id, on ? `The web page of ${g.name} is switched off.` : `The web page of ${g.name} is switched on.`);
          }, { out, tone: on ? 'danger' : '', sure: on ? `Switch off the web page of ${g.name}? Visitors will not see it, and the owner will not see “Your web page”. The join link still works.` : undefined }),
          out)
      : null);
}

/** R-467: the gym's AI Assistant allowance a day. R-1236: an empty box = the normal number of this gym, 0 = off. */
function assistLimitPart(g, id, data) {
  const a = data.assistOwn;
  if (!a) return note('The AI Assistant daily limit can be set once its web database update (0015) is applied.', 'warn');
  const out = h('div');
  const normal = data.assistNormal;
  const box = (own, usual, max) => h('input', { type: 'number', min: '0', max, value: own === null ? '' : String(own), placeholder: `Normal: ${usual}`, inputmode: 'numeric' });
  const asks = box(a.perDay, normal.perDay, '500');
  const mins = box(a.voiceMinutes, normal.voiceMinutes, '120');
  const own = (input) => (input.validity.badInput ? 'not a number' : input.value.trim() === '' ? null : Number(input.value));
  const show = (v) => (v === null ? '' : String(v));
  const whose = (v) => (v.perDay === null && v.voiceMinutes === null ? 'Normal limit.' : 'Set by MettleUp for this gym.');
  const who = h('p', { class: 'muted' }, whose(a));
  const save = (body, words) => action(words, async () => {
    const r = await api('/api/gym/assist-limit', { gymId: id, ...body() });
    asks.value = show(r.assistOwn.perDay);
    mins.value = show(r.assistOwn.voiceMinutes);
    who.textContent = whose(r.assistOwn);
    out.replaceChildren(note(`Saved: ${r.assistOwn.perDay ?? normal.perDay} AI requests and ${r.assistOwn.voiceMinutes ?? normal.voiceMinutes} spoken minutes a day.`, 'good'));
  }, { out });
  return h('div', { class: 'stack' },
    h('h3', {}, 'Daily limit'),
    who,
    field('AI requests a day', asks, `Leave it empty for the normal number: ${normal.perDay} now, because this gym ${normal.paid ? 'has a paid plan' : 'has no paid plan'} (50 with a paid plan, 20 without). 0 switches the AI Assistant off for this gym.`),
    field('Spoken minutes a day', mins, 'Leave it empty for the normal number, 10.'),
    h('div', { class: 'row' },
      save(() => ({ perDay: own(asks), voiceMinutes: own(mins) }), 'Save the limit'),
      save(() => ({ perDay: null, voiceMinutes: null }), 'Back to normal')),
    out);
}

const ACCESS_WORDS = { sign_in: 'Signed in', sign_out: 'Signed out', sign_in_failed: 'Wrong code', push: 'Saved changes', pull_all: 'Pulled the whole gym' };

function renderAccess(box, g, id) {
  const out = h('div');
  const view = h('div');
  const open = g.supportUntil && Date.parse(g.supportUntil) > Date.now();
  if (open) {
    box.replaceChildren(h('div', { class: 'card warn' },
      h('h2', {}, 'Support access is open'),
      h('p', {}, `Opened by ${g.supportOpenedBy === 'gym' ? 'the gym' : 'MettleUp (emergency)'}, until ${when(g.supportUntil)}. Read-only. The gym owner sees every look.`),
      h('div', { class: 'row wrap' }, RECORD_KINDS.map(([kind, words]) => action(words, async () => {
        const r = await api(`/api/access/records?id=${encodeURIComponent(id)}&kind=${kind}`);
        view.replaceChildren(h('h3', {}, `${words} (${r.rows.length}${r.rows.length === 200 ? '+' : ''})`),
          r.rows.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'stack-table' }, h('tbody', {}, r.rows.map((row) => h('tr', {}, recordCells(kind, row).map(([label, value]) => h('td', {}, h('span', { class: 'muted' }, `${label}: `), value ?? ''))))))) : h('p', {}, 'None.'));
      }, { out }))),
      action('Close access now', async () => { await api('/api/access/end', { gymId: id }); await gymPage(id); }, { tone: 'danger', out }),
      out, view));
    return;
  }
  const kind = select(REASON_KINDS);
  const reason = h('textarea', { rows: '2', maxlength: '500', placeholder: 'One sentence: what happened and why you must look' });
  const minutes = select([['15', '15 minutes'], ['30', '30 minutes'], ['60', '60 minutes']], '30');
  box.replaceChildren(h('div', { class: 'card' },
    h('h2', {}, 'Support access'),
    h('p', { class: 'muted' }, 'Closed. Normally the gym opens it (Help and feedback → “Let MettleUp support look”). Open it yourself only in an emergency: it is read-only, it ends by itself, and the gym owner gets an alert at once and sees your reason.'),
    field('Reason', kind), field('What happened', reason), field('For how long', minutes),
    action('Open in an emergency', async () => {
      await api('/api/access/open', { gymId: id, reasonKind: kind.value, reason: reason.value, minutes: Number(minutes.value) });
      await gymPage(id);
    }, { tone: 'danger', out, sure: 'Open support access in an emergency? It is read-only, it ends by itself, and the gym owner gets an alert at once and sees your reason.' }),
    out));
}

// ------------------------------------------------------------------ System
/** R-1231 F561: a lost phone. The Google step comes first: a phone still in the Google account can sign in to HQ again. */
function signInCard() {
  const out = h('div');
  return h('div', { class: 'card' }, h('h2', {}, 'Your sign-in to HQ'),
    h('p', {}, 'Lost a phone or a computer? First remove it from ', h('a', { href: 'https://myaccount.google.com/device-activity', target: '_blank', rel: 'noopener noreferrer' }, 'your Google account'), ', or it can sign in to HQ again.'),
    h('p', { class: 'muted' }, 'Then sign out of HQ on all devices, this one too. The others are out in a minute or two. To sign in again, our gym server must work.'),
    action('Sign out of all devices', async () => {
      await api('/api/sign-out-all', {});
      location.href = '/signed-out?all=1';
    }, { tone: 'danger', out, sure: 'Sign out of HQ on all devices, this one too?' }),
    out);
}

/** R-1405, R-1409: the places of MettleUp Plus for life, the switch of the offer and its limit. It asks first, inside the card. */
function plusLifeCard(first) {
  const body = h('div');
  const button = (label, onclick, tone = '') => h('button', { class: `button ${tone}`, type: 'button', onclick }, label);
  const readAgain = async () => {
    try {
      return (await api('/api/system')).plusLife;
    } catch (e) {
      console.warn('[hq] Plus for life not read', e);
      return null;
    }
  };
  const draw = (p, problem = null) => {
    const w = plusLifeWords(p);
    const line = problem ? note(problem) : null;
    if (!w) {
      const again = button('Try again', async () => {
        again.disabled = true;
        draw(await readAgain());
      });
      body.replaceChildren(...[line, note('HQ could not read this. Try again.', 'warn'), again].filter(Boolean));
      return;
    }
    const foot = h('div');
    const rest = () => foot.replaceChildren(h('div', { class: 'row wrap' }, button(w.button, ask), w.limit ? button(w.limit.button, askLimit) : null));
    const save = async (change = { on: !p.on }, saved = (now) => now.on === !p.on, failed = () => 'Not saved. Try again.') => {
      foot.replaceChildren(h('p', { class: 'muted', role: 'status' }, 'Saving...'));
      try {
        draw((await api('/api/plus-life', change)).plusLife);
      } catch (e) {
        console.warn('[hq] Plus for life not saved', e);
        // The answer can get lost after a good save: then the fresh read already shows the new state.
        const now = await readAgain();
        draw(now, now && saved(now) ? null : failed(now));
      }
    };
    const ask = () => {
      const no = button(w.no, () => {
        rest();
        foot.querySelector('button').focus();
      });
      foot.replaceChildren(h('p', { role: 'status' }, w.question), h('div', { class: 'row wrap' }, button(w.button, () => save(), p.on ? 'danger' : 'primary'), no));
      no.focus();
    };
    const askLimit = () => {
      const l = w.limit;
      const box = h('input', { type: 'number', min: l.least, max: 100000, step: 1, inputmode: 'numeric', value: l.now });
      const wrong = h('div');
      const saveLimit = () => {
        const most = Number(box.value);
        if (!Number.isInteger(most) || most < l.least || most > 100000) {
          wrong.replaceChildren(note(l.wrong));
          box.focus();
          return undefined;
        }
        return save({ most }, (now) => now.pools?.[0]?.most === most, (now) => plusLifeWords(now)?.limit?.failed ?? 'Not saved. Try again.');
      };
      foot.replaceChildren(
        h('label', { class: 'field' }, h('span', {}, l.label), box, h('small', {}, l.hint)), wrong,
        h('div', { class: 'row wrap' }, button(l.save, saveLimit, 'primary'), button(l.no, rest)));
      box.focus();
    };
    rest();
    body.replaceChildren(...[h('p', { role: 'status' }, h('strong', {}, w.state)), ...w.lines.map((words) => h('p', {}, words)), line, foot].filter(Boolean));
  };
  draw(first);
  return h('div', { class: 'card' }, h('h2', {}, 'Plus for life'), body);
}

async function systemPage() {
  loading();
  let d;
  try {
    d = await api('/api/system');
  } catch (e) {
    // R-1231: a lost phone can be signed out also while the gym server is down.
    fail(main, e);
    main.append(signInCard());
    return;
  }
  const s = d.system;
  const mb = megabytes(s.dbBytes);
  const limitMb = megabytes(s.dbLimitBytes);
  show(
    h('h1', {}, 'System'),
    h('div', { class: 'card' }, h('h2', {}, 'Gym server storage'),
      h('p', {}, `${mb} MB of the free ${limitMb} MB`),
      h('div', { class: 'bar', role: 'img', 'aria-label': `${mb} of ${limitMb} MB used` }, h('span', { class: mb / limitMb > 0.8 ? 'bad' : '', style: null, 'data-pct': String(Math.min(100, Math.round((mb / limitMb) * 100))) })),
      // R-1187 HQ: storage line: when HQ last checked by itself (deploy/hq/room.js).
      roomSystemLines(d.room).map((words) => h('p', { class: 'muted' }, words))),
    plusLifeCard(d.plusLife),
    // R-1234: only when there are any (deploy/hq/room.js, once an hour).
    faultRows(d.room).length
      ? h('div', { class: 'card' }, h('h2', {}, 'Small jobs that failed on the gym server'),
        h('p', { class: 'muted' }, 'In the last 7 days. Tell Claude: failed jobs.'),
        h('ul', {}, faultRows(d.room).map((r) => h('li', {}, `${r.name}: ${r.times}`))))
      : null,
    h('div', { class: 'stats' },
      stat('Gyms', `${s.gyms}`, `${s.gymsNew7} new this week, test gyms included`),
      stat('Members in registers', `${s.membersRegister}`, 'test gyms included'),
      stat('Members in the app', `${s.membersApp}`),
      stat('Devices signed in', `${s.liveDevices}`),
      stat('AI cost this month', aiCostRows(d.aiCost).total, 'the parts are below'),
      d.web ? stat('Feedback', ...webTotalWords(d.web).feedback) : null,
      d.web ? stat('Leads', ...webTotalWords(d.web).leads) : null),
    d.web ? null : note('Feedback, leads and AI use could not be read right now.', 'warn'),
    h('div', { class: 'card' }, h('h2', {}, 'AI cost this month'),
      h('ul', { class: 'plain' }, aiCostRows(d.aiCost).rows.map((r) => h('li', {}, `${r.name}: ${r.words}`)))),
    h('div', { class: 'card' }, h('h2', {}, 'Member app downloads'),
      d.releases === null
        ? h('p', { class: 'muted' }, 'Download counts are not available right now. GitHub limits how often HQ can ask; they come back by themselves.')
        : h('div', { class: 'table-wrap' }, h('table', { class: 'stack-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Version'), h('th', {}, 'Released'), h('th', {}, 'App downloads'))),
            h('tbody', {}, d.releases.map((r) => h('tr', {}, h('td', {}, r.tag), h('td', { 'data-label': 'Released' }, when(r.publishedAt)), h('td', { class: 'num', 'data-label': 'App downloads' }, `${r.apkDownloads}`))))))),
    // R-519: the weekly Cloudflare free-limit check (Mondays, 03:00 India time; deploy/hq/usage.js).
    h('div', { class: 'card' }, h('h2', {}, 'Cloudflare free limit'),
      // R-1396: today's count so far, or the reason why there is none.
      d.usageToday && d.usageToday.blind ? note(usageLine(d.usageToday).words.replace('Cloudflare free limit: ', ''), 'warn')
        : d.usageToday ? h('p', {}, `From 05:30 until ${clock(d.usageToday.at)}: ${Number(d.usageToday.requests).toLocaleString('en-IN')} of the ${Number(d.usageToday.limit).toLocaleString('en-IN')} free requests (${d.usageToday.pct}%).`) : null,
      d.usage && d.usage.day
        ? h('p', {}, `Busiest day of the week before ${d.usage.week}: ${Number(d.usage.requests).toLocaleString('en-IN')} of the ${Number(d.usage.limit || 100000).toLocaleString('en-IN')} requests allowed a day (${d.usage.pct}%), on ${d.usage.day}.`)
        : null,
      h('p', { class: 'muted' }, 'HQ looks every 10 minutes. When a day reaches 80% of the limit, and again at 95%, you get an email and an alert. Every Monday HQ also looks at the week before, and Needs you shows a line when a day passed 60%. Past 100,000 requests in a day, the website and HQ stop until 05:30 India time, and the gym panel may stop too.')),
    h('div', { class: 'card' }, h('h2', {}, 'Errors and outages'),
      h('p', { class: 'muted' }, 'Every 10 minutes, HQ tries our website, the gym panel, the gym server, the sign-in and the join page. If one of them does not answer, you get an email and an alert, at any hour. App errors do not show in HQ yet.')),
    h('div', { class: 'card' }, h('h2', {}, 'Which app version members use'),
      h('p', { class: 'muted' }, 'Shows here once a later member app reports its version.')),
    signInCard(),
  );
  // The bar's width, set from code (the page's strict rules allow no inline style in the markup).
  const fill = main.querySelector('.bar > span');
  if (fill) fill.style.width = `${fill.dataset.pct}%`;
}

// ------------------------------------------------------------------ Feedback
// R-1194: asks for a call from the sign-in page are closed here, after the call.
const CALL_STATUS = { new: 'Waiting', done: 'Done', spam: 'Not real' };
// R-1196: emails to contact@mettleup.fit (deploy/mail saves them) are answered in his mail program and closed here.
const MAIL_STATUS = { mail: 'Waiting', done: 'Done', spam: 'Not real' };
const FB_STATUS = [['new', 'New'], ['bug', 'Bug'], ['idea', 'Idea'], ['question', 'Question'], ['praise', 'Praise'], ['spam', 'Spam'], ['done', 'Done']];

/** R-319 item 10: what the AI said, and whether it helped, in words. */
function aiLine(r) {
  if (r.covered === 'none' || (!r.answer && r.covered !== '')) return 'No AI answer (no key, the month’s cap, or the AI failed). The person was told the team will reply.';
  if (!r.answer) return null;
  const tap = r.helped === 'yes' ? 'They tapped “Yes, it helped”.' : r.helped === 'no' ? 'They tapped “No, it did not help”.' : 'They did not tap Yes or No.';
  return `${r.covered === 'no' ? 'The AI could not answer from the help pages and said the team will reply.' : 'Answered by AI from the help pages.'} ${tap}`;
}

// The English helper (12 Nov 2026): is the Gemini key there, and this month's rough cost. Asked once
// per Feedback page; null when it could not be read (the button then still tries and shows the reason).
let englishState = null;

async function feedbackPage(filter = '') {
  loading();
  const d = await api(`/api/feedback${filter ? `?status=${filter}` : ''}`);
  englishState = d.rows.some((r) => r.covered) ? await api('/api/english').catch((e) => {
    console.warn('[hq] English helper state not read', e);
    return null;
  }) : null;
  // The saved numbers, for the asks for a call; null = the list could not be read, and the card says so.
  const gyms = d.rows.some((r) => r.screen === CALL_ME_SCREEN) ? await api('/api/gyms').then((g) => g.gyms, (e) => {
    console.warn('[hq] gyms not read for the asks for a call', e);
    return null;
  }) : null;
  const pick = select([['', 'Everything'], ['call-me', 'Asks for a call'], ['mail', 'Emails'], ['needs-reply', 'Needs reply'], ...FB_STATUS], filter);
  pick.addEventListener('change', () => {
    location.hash = pick.value ? `feedback/${pick.value}` : 'feedback';
  });
  show(
    h('div', { class: 'page-head' }, h('h1', {}, 'Feedback'), field('Show', pick)),
    h('p', { class: 'lead' }, filter === 'call-me' ? 'These people cannot sign in to the admin app. They cannot read a reply there, so call them.'
      : filter === 'mail' ? 'Emails to contact@mettleup.fit. “Answer” opens your mail program. Then tap “Done”.' : 'What members and gyms sent from the apps, with the AI’s answer. “Needs reply”: the AI could not help them. Your reply shows in their app’s Help and feedback.'),
    d.more ? h('p', { class: 'muted' }, 'Showing the first 500 emails.') : null,
    // R-1395: the server sends the newest 200; without this line the older ones look lost.
    filter !== 'mail' && d.rows.length >= 200 ? h('p', { class: 'muted' }, `Showing the newest 200.${filter ? '' : ' Pick one kind under “Show” to see older ones.'}`) : null,
    d.rows.length ? h('div', { class: 'stack' }, d.rows.map((r) => (r.source === 'email' ? mailCard(r) : r.screen === CALL_ME_SCREEN ? callCard(r, gyms) : feedbackCard(r))))
      : h('p', {}, filter === 'needs-reply' ? 'No question is waiting for a reply.' : filter === 'call-me' ? 'Nobody asks for a call.' : filter === 'mail' ? 'No emails here.' : 'Nothing here.'),
  );
}

/** R-1194: an owner who cannot sign in asks for a call. Only a saved number is a link: anybody can type a number. */
function callCard(r, gyms) {
  const c = callRequest(r.text);
  const out = h('div');
  const found = callMatches(gyms, c.number);
  const open = r.status === 'new';
  const close = (status, words, tone) => action(words, async () => {
    await api('/api/feedback/status', { id: r.id, status, note: '' });
    await refreshNeeds();
    await feedbackPage('call-me');
  }, { out, tone });
  return h('div', { class: `card call-me${open ? ' warn' : ''}` },
    h('p', { class: 'muted' }, h('span', { class: `flag${open ? ' bad' : ''}` }, CALL_STATUS[r.status] || r.status), ` ${when(r.at)} · Cannot sign in, asks for a call`),
    h('p', {}, h('strong', {}, c.gym)),
    h('p', {}, `When to call: ${c.time}`),
    h('p', {}, `The number they typed: ${spacedNumber(c.number)}`),
    h('p', {}, h('strong', {}, 'How to help safely')),
    h('ol', { class: 'muted' }, CALL_CHECK.map((x) => h('li', {}, x))),
    gyms === null ? note('The saved numbers could not be read. Open the gym before you call.', 'warn')
      : found.length ? h('div', { class: 'stack' }, found.map((g) => h('div', {},
          h('p', {}, `This is the saved number of ${g.ownerName ? `${g.ownerName}, ` : ''}the first owner of ${g.name}.`),
          h('div', { class: 'row wrap' }, h('a', { class: 'button primary', href: `tel:+91${g.ownerPhone}` }, `Call ${spacedNumber(g.ownerPhone)}`), h('a', { class: 'button', href: `#gym/${g.gymId}` }, 'Open this gym')))))
        : h('div', {}, note('No gym has this number as its first owner’s number. Do not call it. Find the gym, look at all its owners, and call a number that is saved there.', 'warn'), h('a', { class: 'button', href: '#gyms' }, 'Find the gym')),
    c.other ? note(`They also gave another number: ${spacedNumber(c.other)}. Anybody can type a number here. Call it only after an owner on a saved number says that it is right.`, 'warn') : null,
    open ? h('div', { class: 'row wrap' }, close('done', 'Done', 'primary'), close('spam', 'Not real')) : h('div', { class: 'row wrap' }, close('new', 'Put it back')),
    out);
}

/** R-1196: one email to contact@. A stranger wrote it, so everything of it is plain text, and only "Answer" is a link. */
function mailCard(r) {
  const m = mailOf(r.text);
  const link = answerLink(m);
  const robot = r.input === 'robot';
  const open = r.status === 'mail';
  const canAnswer = open && !robot && Boolean(link);
  const out = h('div');
  const then = async () => {
    await refreshNeeds();
    await feedbackPage('mail');
  };
  const close = (status, words) => action(words, async () => {
    await api('/api/feedback/status', { id: r.id, status, note: '' });
    await then();
  }, { out });
  return h('div', { class: `card mail${open ? ' warn' : ''}` },
    h('p', { class: 'muted' }, h('span', { class: `flag${open ? ' bad' : ''}` }, MAIL_STATUS[r.status] || r.status), ` ${when(r.at)} · Email to contact@mettleup.fit${robot ? ' · From a robot' : ''}`),
    m.proven ? null : h('p', {}, h('span', { class: 'flag warn' }, 'Sender not proven')),
    h('p', {}, h('strong', {}, m.subject || 'No subject')),
    h('p', {}, `From: ${[m.from, m.address].filter(Boolean).join(', ')}`),
    m.text ? h('p', { class: 'quote' }, m.text) : h('p', {}, `HQ has no text of this email.${r.app === 'copy sent' ? ' It is in the copy in Gmail.' : ''}`),
    h('p', { class: 'muted' }, r.app === 'copy sent' ? 'Files and the rest of a long text are in the copy in Gmail.' : 'Gmail has not taken the copy yet. Files are only in that copy.'),
    canAnswer && m.answerTo.toLowerCase() !== m.address.toLowerCase() ? note(`Your answer goes to another address: ${m.answerTo}.`, 'warn') : null,
    link ? null : h('p', {}, 'This email has no address to answer to.'),
    note('Anybody can write a name in an email. Before you give a code, or change or delete something, call the number that is saved for the gym.', 'warn'),
    h('div', { class: 'row wrap' },
      canAnswer ? h('a', { class: 'button primary', href: link }, 'Answer') : null,
      open ? [close('done', 'Done'), close('spam', 'Not real')] : close('mail', 'Put it back'),
      action('Delete', async () => {
        await api('/api/mail/delete', { id: r.id });
        await then();
      }, { out, tone: 'danger', sure: 'Delete this email from HQ? The copy in Gmail stays. Delete it there too if the person asked for it.' })),
    out);
}

// `after`: { words, tone, text } right after a reply (R-1249): what happened, and the words that stay in the box.
function feedbackCard(r, after = null) {
  const st = select(FB_STATUS, r.status);
  const nt = h('input', { value: r.note || '', maxlength: '500', placeholder: 'Note (only you see it)' });
  const out = h('div');
  const replyOut = h('div', {}, after ? note(after.words, after.tone) : null);
  const box = h('textarea', { rows: '3', maxlength: '1500', placeholder: 'Your reply. The person reads it in the app’s Help and feedback.' });
  box.value = after?.text || '';
  const ai = aiLine(r);
  // R-452: every reply sent, oldest first (a correction or a top-up shows under the first one).
  const sentList = Array.isArray(r.replyList) && r.replyList.length ? r.replyList : r.reply ? [{ text: r.reply, at: r.reply_at || '' }] : [];
  const replySent = sentList.length
    ? h('div', { class: 'stack' }, sentList.map((x, i) => h('div', { class: 'reply-sent' },
      h('p', { class: 'muted' }, `${sentList.length > 1 ? `Your reply ${i + 1}` : 'Your reply'}${x.at ? `, ${when(x.at)}` : ''}:`), h('p', { class: 'quote' }, x.text))))
    : null;
  // Panel migration 0014 applied: a new reply is added under the others; before it, it replaces the one shown.
  const addsUnder = r.replyListKept === true;
  const card = h('div', { class: `card${r.needsReply ? ' warn' : ''}` },
    h('p', { class: 'muted' },
      r.needsReply ? h('span', { class: 'flag bad' }, 'Needs reply') : null, r.needsReply ? ' ' : null,
      `${when(r.at)} · ${r.source === 'admin' ? 'Admin app' : 'Member app'}${r.app ? ` ${r.app}` : ''}${r.gym ? ` · ${r.source === 'admin' ? 'says it is ' : ''}gym ${r.gym}` : ''}${r.screen ? ` · ${r.screen}` : ''}`),
    h('p', { class: 'quote' }, r.text),
    r.answer ? h('div', { class: 'ai-answer' }, h('p', { class: 'muted' }, 'AI answer:'), h('p', {}, r.answer)) : null,
    ai ? h('p', { class: 'muted' }, ai) : null,
    replySent,
    // Only messages sent from the help box can be replied to (they carry the app's reply secret).
    r.covered ? h('div', { class: 'stack' },
      field(after?.text ? 'Your reply is saved. The same words again send only the pop-up; other words go as a new reply.' : r.reply ? (addsUnder ? 'Send another reply (it shows under the one above, in order)' : 'Send a new reply (it replaces the one above)') : 'Reply', box,
        r.can_push
          ? 'We also send a pop-up to their phone: “The MettleUp team replied”.'
          : replySeenWords(r)),
      englishTools(r, box, replyOut),
      action('Send reply', async () => {
        const text = box.value;
        const res = await api('/api/feedback/reply', { id: r.id, reply: text });
        // The words stay only when the pop-up can be tried again; the note he was typing stays too.
        const next = afterReply({ ...r, note: nt.value }, text.trim(), res, new Date().toISOString());
        card.replaceWith(feedbackCard(next, { ...replyWords(res.pushed, r), text: res.pushed === 'retry' ? text : '' }));
        void refreshNeeds();
      }, { out: replyOut, tone: 'primary' }),
      replyOut) : null,
    h('div', { class: 'row wrap' }, st, nt, action('Save', async () => {
      await api('/api/feedback/status', { id: r.id, status: st.value, note: nt.value });
      out.replaceChildren(note('Saved.', 'good'));
      void refreshNeeds();
    }, { out })),
    out);
  return card;
}

/** This month's English helper cost, in small words. */
function englishCostWords(month) {
  if (!month || !month.calls) return 'English helper (Gemini): nothing used this month.';
  return `English helper (Gemini) this month: about ${rupeesExact(month.rupees)} for ${count(month.calls, 'rewrite')}.`;
}

/**
 * Under a reply box: "Rewrite" (Gemini makes the owner's draft clear and polite and puts it back in the box;
 * nothing is sent) and "Undo" (his own words back). Without the Gemini key: "Add the Gemini key first".
 */
function englishTools(r, box, replyOut) {
  const cost = h('p', { class: 'muted' }, englishState && englishState.keyOn ? englishCostWords(englishState.month) : '');
  if (englishState && englishState.keyOn === false) {
    return h('div', { class: 'row wrap' }, h('button', { class: 'button', type: 'button', disabled: true, title: 'The English helper needs its Gemini key on the HQ server.' }, 'Add the Gemini key first'));
  }
  let mine = null;
  const undo = h('button', { class: 'button', type: 'button', hidden: true }, 'Undo');
  undo.addEventListener('click', () => {
    if (mine !== null) box.value = mine;
    mine = null;
    undo.hidden = true;
    replyOut.replaceChildren(note('Your own words are back.', 'good'));
  });
  const rewrite = action('Rewrite', async () => {
    if (box.value.trim().length < 2) throw new HqError('DRAFT_EMPTY');
    const draft = box.value;
    const res = await api('/api/english/rewrite', { id: r.id, draft });
    mine = draft;
    box.value = res.text;
    undo.hidden = false;
    if (englishState) englishState.month = res.month;
    cost.textContent = englishCostWords(res.month);
    replyOut.replaceChildren(note('Rewritten. Nothing is sent yet: check it, change anything, then tap Send reply. Undo brings your own words back.', 'good'));
  }, { out: replyOut });
  return h('div', {}, h('div', { class: 'row wrap' }, rewrite, undo), cost);
}

// ------------------------------------------------------------------ Needs you (R-319 item 8)
// One list of what waits for the owner, a number on the menu and in the tab title, and (once he turns
// it on with the button, never on load) a short sound and a pop-up when something new arrives while
// HQ is open. Asked every minute, also while the tab is in the background.
const BASE_TITLE = 'MettleUp HQ';
let needsData = null;

// R-1392: one sound maker for the whole visit. A browser lets a page make a sound only after a tap or a key, so it is woken
// there; between two sounds it sleeps.
let sound = null;
function wakeSound() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!sound && Ctx) sound = new Ctx();
  return sound;
}
function firstTouch() {
  removeEventListener('click', firstTouch, true);
  removeEventListener('keydown', firstTouch, true);
  try {
    const ctx = wakeSound();
    void ctx?.resume().then(() => ctx.suspend()).catch((e) => console.warn('[hq] the alert sound is not ready', e));
  } catch (e) {
    console.warn('[hq] the alert sound is not ready', e);
  }
}
addEventListener('click', firstTouch, true);
addEventListener('keydown', firstTouch, true);

async function beep() {
  try {
    const ctx = wakeSound();
    if (!ctx) return;
    // No tap yet: the browser holds this until the first tap, maybe an hour later. A sound that late would ring for nothing.
    const asked = Date.now();
    await ctx.resume();
    if (Date.now() - asked > 3000) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.4);
    o.onended = () => void ctx.suspend().catch((e) => console.warn('[hq] the sound maker did not sleep', e));
  } catch (e) {
    console.warn('[hq] the alert sound could not play', e);
  }
}

async function alertNew(lines) {
  if (!lines.length) return;
  // R-1392: no sound where alerts are not turned on.
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  void beep();
  const options = { body: lines.map((l) => l.words).join('\n'), tag: 'hq-needs', renotify: true, icon: '/icons/icon-192-v2.png', data: { href: lines[0].href } };
  try {
    // R-1238: through the service worker, as the alerts of our server: Android shows no other kind, and one replaces the other.
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg?.active && reg.showNotification) {
      await reg.showNotification('MettleUp HQ: needs you', options);
      return;
    }
    const n = new Notification('MettleUp HQ: needs you', options);
    n.onclick = () => {
      window.focus();
      location.hash = lines[0].href.slice(1);
      n.close();
    };
  } catch (e) {
    console.warn('[hq] the pop-up could not be shown', e);
  }
}

async function refreshNeeds() {
  let d;
  try {
    d = await api('/api/needs');
  } catch (e) {
    console.warn('[hq] needs you not read', e);
    return;
  }
  void alertNew(needsRose(needsData, d));
  needsData = d;
  renderBanner(d);
  const n = needsTotal(d);
  document.title = titleWithCount(BASE_TITLE, n);
  for (const badge of document.querySelectorAll('[data-needs-badge]')) {
    badge.textContent = n > 99 ? '99+' : String(n);
    badge.hidden = n === 0;
  }
  if ((location.hash.replace(/^#/, '') || 'gyms') === 'needs' && !main.querySelector('textarea, input:focus')) needsPage(false);
}

/** The browser key (base64url) as bytes, for pushManager.subscribe. */
function keyBytes(b64u) {
  const s = b64u.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

// R-1238: this device gets the alarms also when HQ is closed. One try each time HQ opens, so a device that the browser or
// "Sign out of all devices" took off the list comes back by itself. -> { state: 'on' | 'no' | 'cannot', lastAt }. Never throws.
/** The normal "Sign out" (index.html): no more alerts on this device, for example a shared computer. Never throws. */
async function ringNoMore() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    await (await reg?.pushManager?.getSubscription())?.unsubscribe();
  } catch (e) {
    console.warn('[hq] the alerts of this device could not be ended', e);
  }
}

let ringTry = null;
let ringAddress = null; // the address that HQ has for this browser
const ringHere = () => (ringTry ??= (async () => {
  try {
    if (!('serviceWorker' in navigator)) return { state: 'cannot' };
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 10_000))]);
    if (!reg) return { state: 'no' };
    if (!reg.pushManager) return { state: 'cannot' };
    const res = await fetch('/push/web-key', { credentials: 'same-origin' });
    if (!res.ok) return { state: 'no' };
    // The first visit after a deploy: wait until the new service worker works, the old one may not know alerts.
    await reg.update?.().catch((e) => console.warn('[hq] no newer service worker', e));
    const fresh = reg.installing || reg.waiting;
    if (fresh) {
      await new Promise((done) => {
        setTimeout(done, 10_000);
        fresh.addEventListener('statechange', () => fresh.state === 'activated' && done());
        if (fresh.state === 'activated') done();
      });
    }
    const options = { userVisibleOnly: true, applicationServerKey: keyBytes((await res.json()).key) };
    let sub;
    let was = null; // R-1245: the address before this one: HQ takes it off its list
    try {
      sub = await reg.pushManager.subscribe(options);
    } catch (e) {
      // An old subscription with another key stands in the way: take it away and try once more.
      const old = e.name === 'InvalidStateError' ? await reg.pushManager.getSubscription() : null;
      if (!old) throw e;
      was = old.endpoint;
      await old.unsubscribe();
      sub = await reg.pushManager.subscribe(options);
    }
    const { endpoint, keys } = sub.toJSON();
    const saved = await api('/api/alarm-phone', { endpoint, p256dh: keys?.p256dh, auth: keys?.auth, ...(was ? { was } : {}) });
    if (!saved.took) return { state: 'no' };
    ringAddress = endpoint;
    return { state: 'on', lastAt: saved.lastAt };
  } catch (e) {
    console.warn('[hq] this device could not be added for alerts', e);
    return { state: 'no' };
  }
})());

let ringKnown = null;
function drawRing(out) {
  const again = ringKnown.state === 'no' && action('Try again', async () => {
    ringTry = null;
    out.replaceChildren(ringWait());
    await showRing(out);
  }, { out });
  // Google shows this warning to people on Android only.
  const covered = ringKnown.state === 'on' && /Android/i.test(navigator.userAgent) && h('p', { class: 'muted' }, 'If Chrome covers an alert with a spam warning, open it and always allow this site.');
  out.replaceChildren(...[note(...ringWords(ringKnown)), again, covered].filter(Boolean));
  drawTest();
}
const ringWait = () => h('p', { class: 'muted' }, 'HQ is getting alerts ready on this device.');
async function showRing(out) {
  ringKnown = await ringHere();
  drawRing(out);
}

function alertsControl() {
  const out = h('div', { 'data-ring': '' });
  if (!('Notification' in window)) return h('p', { class: 'muted' }, 'This browser cannot show pop-ups. HQ still shows the number on the menu and in the tab title.');
  if (Notification.permission === 'granted') {
    if (ringKnown) drawRing(out);
    else {
      out.append(ringWait());
      void showRing(out);
    }
    return out;
  }
  if (Notification.permission === 'denied') return note('Alerts are blocked in this browser. To get them, tap the icon to the left of the web address, open the permissions, and allow notifications. In the installed app, allow them in the settings of your phone or computer. Then open HQ again.', 'warn');
  const box = h('div', {},
    h('p', { class: 'muted' }, 'HQ can alert you on this device when something new needs you, even when HQ is closed.'),
    action('Turn on alerts', async () => {
      const p = await Notification.requestPermission();
      if (p !== 'granted') {
        out.replaceChildren(note('Alerts stay off, because this browser does not allow them. Tap the icon to the left of the web address, open the permissions, and allow notifications. In the installed app, allow them in the settings of your phone or computer.', 'warn'));
        return;
      }
      void beep();
      await showRing(out);
      box.replaceChildren(out); // the offer goes: alerts are on now, or its own "Try again" stands there
    }, { out }),
    out);
  return box;
}

// R-1245: the owner's phone, through the MettleUp app (deploy/hq/appPhone.js). He sends any message in the app, picks it here,
// and says if the test showed. The box stays the same one, so the look for news each minute never closes a question.
const appBox = h('div', {});
let appKnown = null; // { state: 'none' | 'on' | 'dead', lastAt }
let appOpen = false; // he is adding a phone
let appSaidAt = 0; // our store can give the old answer for a minute after a change

let appFocus = false; // a tap in this box: the button is switched off while it works, and the browser drops the focus
appBox.addEventListener('click', () => { appFocus = true; }, true);
function drawApp(...kids) {
  const had = appFocus || appBox.contains(document.activeElement);
  appFocus = false;
  const title = h('h3', { tabindex: '-1' }, 'Your phone, through the MettleUp app');
  appBox.replaceChildren(title, ...kids.filter(Boolean));
  if (had) title.focus({ preventScroll: true }); // the button that he tapped is gone
}
const drawButtons = (...kids) => h('div', { class: 'row wrap' }, kids.filter(Boolean));
const closeApp = () => h('button', { class: 'button', type: 'button', onclick: () => { appOpen = false; drawAppState(); } }, 'Cancel');

function drawAppState() {
  const out = h('div');
  const add = h('button', { class: 'button', type: 'button', onclick: askForMessage }, 'Add my phone');
  if (appKnown.state === 'on') {
    drawApp(
      note(`This phone gets the alerts of HQ. The last one went out on ${when(new Date(appKnown.lastAt).toISOString())}.`, 'good'),
      h('p', { class: 'muted' }, 'If Chrome shows alerts on the same phone too, both can ring.'),
      drawButtons(action('Take this phone off', async () => {
        appKnown = await api('/api/app-phone', { what: 'off' });
        appSaidAt = Date.now();
        drawAppState();
      }, { out, sure: 'Take this phone off? The MettleUp app on it then shows no alerts of HQ.' })), out);
  } else if (appKnown.state === 'dead') {
    drawApp(note('This phone is not reached any more. MettleUp was deleted there, or the phone is new.', 'warn'), drawButtons(add));
  } else {
    drawApp(h('p', { class: 'muted' }, 'HQ can alert your phone through the MettleUp app. This way does not need Chrome.'), drawButtons(add));
  }
  drawTest();
}

let appReading = false;
async function readApp() {
  if (appReading || appOpen || Date.now() - appSaidAt < 2 * 60_000) return;
  appReading = true;
  if (!appKnown) drawApp(h('p', { class: 'muted' }, 'HQ is looking for your phone.'));
  try {
    const d = await api('/api/app-phone');
    if (appOpen) return;
    appKnown = d;
    drawAppState();
  } catch (e) {
    console.warn('[hq] the phone app could not be read', e);
    if (appOpen) return; // he began to add his phone: his step stays
    drawApp(note('HQ cannot read this right now. Try again in a minute.', 'warn'), drawButtons(action('Try again', readApp)));
  } finally {
    appReading = false;
  }
}

const HOW_TO_SEND = 'On your phone, open MettleUp. Go to Profile > Settings > Help and feedback. Send any message, for example: HQ.';
function askForMessage() {
  appOpen = true;
  const out = h('div');
  drawApp(h('p', {}, HOW_TO_SEND), drawButtons(action('I sent it', pickMessage, { out }), closeApp()), out);
}

async function pickMessage() {
  const { rows } = await api('/api/app-phone', { what: 'list' });
  const out = h('div');
  if (rows.length === 0) {
    drawApp(note('No message came in the last 10 minutes. Wait a few seconds, then look again.', 'warn'), h('p', { class: 'muted' }, HOW_TO_SEND), drawButtons(action('Look again', pickMessage, { out }), closeApp()), out);
    return;
  }
  drawApp(
    h('p', {}, 'Which message is yours?'),
    ...rows.map((r) => h('div', {},
      h('p', { class: 'quote' }, r.words, h('br'), h('span', { class: 'muted' }, ago(r.at))),
      drawButtons(action('This is my phone', () => testPhone(r), { out, sure: r.canPush ? 'Send a test alert to the phone of this message?' : null })))),
    drawButtons(action('Look again', pickMessage, { out }), closeApp()), out);
}

const NOT_SENT = {
  'no-address': 'This phone sent no address for alerts. It must be an Android phone that is in a gym, with "Messages from your gym" on. Open the Gym tab there one time, then send a new message.',
  dead: 'This phone cannot be reached. Open MettleUp on it, then send a new message.',
  gone: 'This message is too old, or it is not there any more. Send a new message.',
};
async function testPhone(row) {
  const { sent } = row.canPush ? await api('/api/app-phone', { what: 'test', id: row.id }) : { sent: 'no-address' };
  const out = h('div');
  if (sent !== 'sent') {
    const why = NOT_SENT[sent];
    drawApp(note(why ?? 'The test did not go out. Try again in a minute.', 'warn'), drawButtons(why ? action('Look again', pickMessage, { out }) : action('Send the test again', () => testPhone(row), { out }), closeApp()), out);
    return;
  }
  drawApp(
    h('p', {}, 'The test alert went out. Did your phone show it?'),
    drawButtons(
      action('Yes, it showed', async () => {
        try {
          appKnown = await api('/api/app-phone', { what: 'yes', id: row.id });
        } catch (e) {
          if (!(e instanceof HqError) || e.code !== 'GONE') throw e;
          // His first "Yes" was saved, but the answer was lost on the way: the phone is on.
          const d = await api('/api/app-phone');
          if (d.state === 'on') {
            appKnown = d;
            appOpen = false;
            drawAppState();
            return;
          }
          drawApp(note(NOT_SENT.gone, 'warn'), drawButtons(action('Look again', pickMessage, { out }), closeApp()), out);
          return;
        }
        appOpen = false;
        appSaidAt = Date.now();
        drawAppState();
      }, { out }),
      h('button', { class: 'button', type: 'button', onclick: () => {
        drawApp(
          note('Your phone is not added yet. On your phone, open Settings > Apps > MettleUp > Notifications, and turn on "Messages from your gym".', 'warn'),
          drawButtons(action('Send the test again', () => testPhone(row), { out }), closeApp()), out);
      } }, 'No, nothing came')), out);
}

/** One test for all ways. It stands there when there is a device that can get it. */
const testBox = h('div', {});
const testOut = h('div', {});
const testButton = drawButtons(action('Send me a test', async () => {
  const d = await api('/api/alarm-test', { endpoint: ringKnown?.state === 'on' ? ringAddress : null });
  const now = Date.now();
  // This browser was asked and did not take it: it is not "on" any more, and "Try again" adds it again.
  if (ringKnown?.state === 'on') ringKnown = d.here ? { state: 'on', lastAt: now } : { state: 'no' };
  if (d.app.outcome === 'dead') appKnown = { state: 'dead' };
  else if (d.app.took > 0) appKnown = { state: 'on', lastAt: now };
  if (ringKnown) for (const el of document.querySelectorAll('[data-ring]')) drawRing(el);
  if (appKnown && !appOpen) drawAppState();
  testOut.replaceChildren(note(...testWords(d)));
}, { out: testOut }));
function drawTest() {
  const can = ringKnown?.state === 'on' || appKnown?.state === 'on';
  if (!can) testBox.replaceChildren();
  else if (!testBox.contains(testButton)) testBox.replaceChildren(testButton, testOut);
}

const NEEDS_ICONS = { calls: 'leads', mails: 'feedback', 'mail-full': 'feedback', 'mail-quiet': 'feedback', outage: 'system', help: 'feedback', leads: 'leads', gyms: 'gyms', feedback: 'feedback', payments: 'pay', checks: 'pay', 'feed-reports': 'feed', usage: 'system', readlog: 'system', 'readlog-key': 'system', whatsapp: 'system', 'whatsapp-replies': 'system', ai: 'system' };

/** R-1243: a line whose page is this page is no link and has no arrow: a tap on it did nothing. */
const needsBox = (l) => {
  const kind = `card needs-line ${l.key} ${l.tone || ''}`;
  return l.href === '#needs' ? ['div', { class: `${kind} still` }] : ['a', { class: kind, href: l.href }];
};

/** Every line opens a page: "Tap one". Some do: the arrow says which. None: no words. */
const tapWords = (lines) => {
  const open = lines.filter((l) => l.href !== '#needs').length;
  if (!open) return '';
  return open === lines.length ? ' Tap one to open it.' : ' Tap one with an arrow to open it.';
};

async function needsPage(withLoading = true) {
  if (withLoading) loading();
  if (!needsData || withLoading) await refreshNeeds();
  const lines = needsLines(needsData);
  const total = needsTotal(needsData);
  if (withLoading || !appKnown) void readApp();
  show(
    h('div', { class: 'hero' },
      h('h1', {}, 'Needs you'),
      h('p', { class: 'lead' }, total
        ? `${count(total, 'thing')} to do.${tapWords(lines)}`
        : lines.length ? 'Nothing to do. Only messages to read.' : 'Nothing is waiting. New leads, feedback, gyms and payments show here.')),
    lines.length
      ? h('div', { class: 'stack' }, lines.map((l) => h(...needsBox(l),
          h('span', { class: 'needs-ic' }, icon(NEEDS_ICONS[l.key] || 'needs')),
          h('span', { class: 'needs-words' }, l.words),
          l.href === '#needs' ? null : h('span', { class: 'needs-go' }, icon('next')))))
      : h('div', { class: 'card all-clear' }, h('div', { class: 'needs-ic' }, icon('needs')), h('h2', {}, 'All clear'), h('p', { class: 'muted' }, 'HQ checks again every minute.')),
    needsData && [needsData.callsWaiting, needsData.mailsWaiting, needsData.mailsQuiet, needsData.leadsNew, needsData.feedbackNew, needsData.helpNeedsReply, needsData.gymsNew].some((v) => v === null)
      ? note('One part of this list could not be counted right now. The rest is up to date.', 'warn') : null,
    h('div', { class: 'card' }, h('h2', {}, 'Alerts'),
      h('h3', {}, 'This browser'), alertsControl(), appBox, testBox,
      h('p', { class: 'muted' }, 'When HQ is closed, you get an email, and an alert goes to your phone app and to the 3 browsers that you used last, if alerts are on there. On a computer, the browser must be running. For something new, that is at most one an hour, sooner when an owner cannot sign in or a report in the Gym feed must be answered, and none from 10 pm to 8 am. For an outage, it is at any hour.')),
  );
}

// ------------------------------------------------------------------ Leads
const LEAD_STATUS = [['new', 'New'], ['called', 'Called'], ['demo', 'Demo'], ['won', 'Won'], ['lost', 'Lost']];

async function leadsPage() {
  loading();
  const d = await api('/api/leads');
  show(
    h('h1', {}, 'Leads'),
    h('p', { class: 'lead' }, 'Gyms that asked for a free demo on the website. Kept 12 months unless they become a customer.'),
    d.rows.length >= 300 ? h('p', { class: 'muted' }, 'Showing the newest 300 leads.') : null,
    // F184: leads a member brought in (the "Recommend MettleUp to your gym" link on mettleup.fit).
    d.rows.length ? h('p', {}, `From members’ shared links: ${d.rows.filter((r) => r.source === 'member-referral').length} of ${d.rows.length}. From pamphlets: ${d.rows.filter((r) => ['paper-en', 'paper-hi'].includes(r.source)).length} of ${d.rows.length}.`) : null,
    d.rows.length ? h('div', { class: 'stack' }, d.rows.map((r) => {
      const st = select(LEAD_STATUS, r.status);
      const nt = h('input', { value: r.note || '', maxlength: '500', placeholder: 'Note' });
      const out = h('div');
      const make = h('div');
      return h('div', { class: 'card' },
        // The website's top form can send a number without a gym name (deploy/panel/leads.js, 25 Oct).
        h('p', {}, h('strong', {}, r.gym || 'Gym name: not entered'), r.city ? ` · ${r.city}` : '', ' · ', h('a', { href: `tel:+91${r.phone}` }, r.phone)),
        h('p', { class: 'muted' }, `${when(r.at)}${r.size ? ` · ${r.size} members` : ''}${r.today ? ` · uses ${r.today} today` : ''}${r.lang === 'hi' ? ' · Hindi' : ''}${leadFrom(r.source)}`),
        h('div', { class: 'row wrap' }, st, nt, action('Save', async () => {
          await api('/api/leads/status', { id: r.id, status: st.value, note: nt.value });
          out.replaceChildren(note('Saved.', 'good'));
        }, { out }), h('button', { class: 'button', type: 'button', onclick: () => createGymForm(make, { gymName: r.gym, phone: r.phone, leadId: r.id }) }, 'Make a gym for this lead')),
        out, make);
    })) : h('p', {}, 'No leads yet.'),
  );
}

// ------------------------------------------------------------------ Reports in the Gym feed (R-1402, 0239)
/** The reported photo: it comes only when its card is drawn, and only for a report that has one. */
function feedPhoto(r) {
  const box = h('div', { class: 'feed-photo' }, h('p', { class: 'muted' }, 'The photo is loading…'));
  api(`/api/feed-photo?report=${r.id}`).then((d) => {
    const src = feedPhotoSrc(d && d.photo);
    box.replaceChildren(src ? h('img', { src, alt: 'The reported photo', width: '160', height: '160' }) : h('p', { class: 'muted' }, 'The photo is not there any more.'));
  }).catch((e) => {
    console.warn('[hq] feed photo', e);
    box.replaceChildren(note('The photo could not be loaded. Open this page again.', 'warn'));
  });
  return box;
}

function feedReportCard(r) {
  const w = feedReportWords(r);
  const out = h('div');
  const stop = h('input', { type: 'checkbox', 'data-testid': 'feed-stop' });
  const answer = (label, remove, tone = '') => action(label, async () => {
    try {
      await api('/api/feed-decide', { report: r.id, remove, stop: !w.answered && stop.checked });
    } catch (e) {
      if (!(e instanceof HqError && e.code === 'REPORT_GONE')) throw e;
      await feedReportsPage(note(errorWords(e.code), 'warn'));
      return;
    }
    void refreshNeeds();
    await feedReportsPage(note(!remove ? 'Kept. The report is closed.' : r.kind === 'person' ? 'The photo and the line are deleted.' : 'The workout is removed from the feed.', 'good'));
  }, { out, tone, sure: () => feedSure(r, remove, !w.answered && stop.checked) });
  const take = r.kind === 'person' ? 'Remove photo and line' : 'Remove';
  // What HQ removed can come back; what the gym removed is the gym's to put back. A deleted photo or line is gone.
  const again = !w.answered ? null : r.decision === 'kept' ? answer(take, true, 'danger') : r.decidedBy === 'hq' && r.kind === 'post' ? answer('Put it back', false) : null;
  return h('div', { class: `card ${!w.answered && w.over ? 'bad' : ''}`, 'data-testid': 'feed-report' },
    h('div', { class: 'row between' }, h('strong', {}, w.title), w.answered ? null : h('span', { class: `flag ${w.over ? 'bad' : 'warn'}` }, w.left)),
    h('p', { class: 'meta' }, r.gym || 'A gym that is not there any more', ' · ', w.from),
    h('p', {}, 'Reason: ', h('strong', {}, w.reason)),
    h('p', { class: 'quote' }, w.lines.join('\n')),
    r.hasPhoto ? feedPhoto(r) : null,
    w.blocked ? h('p', {}, w.blocked) : null,
    w.note ? note(w.note, 'warn') : null,
    w.answered ? h('p', {}, h('strong', {}, w.answered)) : h('label', { class: 'check' }, stop, ' Also stop this member in the Gym feed'),
    w.answered ? (again ? h('div', { class: 'row wrap' }, again) : null) : h('div', { class: 'row wrap' }, answer(take, true, 'danger'), answer('Keep', false)),
    out);
}

async function feedReportsPage(said = null) {
  if (!said) loading();
  const d = await api('/api/feed-reports');
  const reports = Array.isArray(d.reports) ? d.reports : [];
  const open = reports.filter((r) => !r.decidedAt);
  const done = reports.filter((r) => r.decidedAt);
  const many = Array.isArray(d.many) ? d.many : [];
  show(
    h('h1', {}, 'Feed reports'),
    h('p', { class: 'lead' }, 'Members report a workout or a profile in the Gym feed. The gym or MettleUp must answer in 24 hours. The gym sees most reports too, but never who reported.'),
    said,
    open.length ? h('div', { class: 'stack' }, open.map(feedReportCard)) : h('div', { class: 'card all-clear' }, h('div', { class: 'needs-ic' }, icon('feed')), h('h2', {}, 'No open reports'), h('p', { class: 'muted' }, 'You get an email when a member reports something.')),
    Number(d.open) > open.length ? note(`${d.open} reports are open. These are the 50 oldest.`, 'warn') : null,
    many.length ? h('div', { class: 'card' }, h('h2', {}, 'Blocked by 3 or more people in 30 days'),
      h('p', { class: 'muted' }, 'The gym does not see this.'),
      h('ul', { class: 'plain' }, many.map((m) => h('li', {}, h('strong', {}, m.name || 'A member'), ` · ${m.gym || 'A gym that is not there any more'} · ${m.count} people`)))) : null,
    done.length ? h('details', {}, h('summary', {}, `Answered reports (${done.length})`), h('div', { class: 'stack' }, done.map(feedReportCard))) : null,
  );
}

// ------------------------------------------------------------------ Delete requests
async function deletesPage() {
  loading();
  const [d, gyms] = await Promise.all([api('/api/delete-requests'), gymsCache.length ? Promise.resolve({ gyms: gymsCache, groups: groupsCache }) : api('/api/gyms')]);
  gymsCache = gyms.gyms;
  groupsCache = Array.isArray(gyms.groups) ? gyms.groups : [];
  const out = h('div');
  const waiting = (d.waiting || []).map((w) => {
    const gym = w.joinCode ? gymByCode(gymsCache, w.joinCode) : null;
    return h('div', { class: 'card warn' },
      h('p', {}, `${when(w.at)} · from the admin app`),
      h('p', { class: 'quote' }, w.text),
      w.checked ? null : note(NOT_CHECKED_WORDS, 'warn'),
      gym ? action(`Write it down for ${gym.name}`, async () => {
        await api('/api/delete-requests/add', { gymId: gym.gymId, kind: 'gym', requestedAt: w.at, source: 'admin_app', sourceRef: `fb-${w.feedbackId}` });
        await deletesPage();
      }, { out }) : note('No gym with that code. It may be deleted already.', 'warn'));
  });

  const gymPick = select(gymsCache.map((g) => [g.gymId, `${g.name} (${g.joinCode})`]));
  const kindPick = select([['gym', 'Delete the whole gym'], ['member', 'Erase one member']]);
  const memberRef = h('input', { maxlength: '80', placeholder: 'For a member: how to find them, for example “mobile ending 4321”' });
  const source = select([['email', 'By email'], ['phone', 'By phone'], ['other', 'Other']]);
  const date = h('input', { type: 'date' });
  const addOut = h('div');

  const open = d.requests.filter((r) => !r.doneAt && !r.cancelledAt);
  const closed = d.requests.filter((r) => r.doneAt || r.cancelledAt);
  // R-1254: a gym that is deleted, with rows still in the web database. The card stays until they are gone.
  const unfinished = closed.filter((r) => (d.webLeft || []).includes(r.requestId)).map((r) => {
    const said = h('div');
    return h('div', { class: 'card warn' },
      h('p', {}, h('strong', {}, `${r.gymName} (${r.joinCode})`), ` · deleted ${when(r.doneAt)}`),
      h('p', {}, 'The gym’s rows in the web database still have to go. Tell the gym it is done after that.'),
      action('Finish the delete', async () => {
        await api('/api/delete-requests/web-rows', { requestId: r.requestId });
        await deletesPage();
      }, { out: said }), said);
  });
  show(
    h('h1', {}, 'Delete requests'),
    h('p', { class: 'lead' }, 'The privacy notice promises a delete within 30 days. Each step is written in the log.'),
    out,
    waiting.length ? h('div', { class: 'stack' }, h('h2', {}, 'New from the admin app'), waiting) : null,
    d.webLeft ? null : note('We could not look in the web database. Load this page again.', 'warn'),
    unfinished.length ? h('div', { class: 'stack' }, h('h2', {}, `Not finished (${unfinished.length})`), unfinished) : null,
    h('h2', {}, `Open (${open.length})`),
    open.length ? h('div', { class: 'stack' }, open.map(requestCard)) : h('p', {}, 'None open.'),
    h('div', { class: 'card' }, h('h2', {}, 'Write down a request that came another way'),
      field('Gym', gymPick), field('What', kindPick), memberRef, field('How it came', source), field('Asked on', date, 'Leave empty for today'),
      action('Write it down', async () => {
        await api('/api/delete-requests/add', { gymId: gymPick.value, kind: kindPick.value, memberRef: memberRef.value, source: source.value, requestedAt: date.value ? `${date.value}T12:00:00+05:30` : null });
        await deletesPage();
      }, { out: addOut }), addOut),
    closed.length ? h('details', {}, h('summary', {}, `Closed (${closed.length})`), h('ul', { class: 'plain' }, closed.map((r) => h('li', {}, `${r.gymName} (${r.joinCode}) · ${r.kind === 'gym' ? 'gym' : `member ${r.memberRef || ''}`} · ${r.doneAt ? `done ${when(r.doneAt)}` : `cancelled ${when(r.cancelledAt)}`}`)))) : null,
  );
}

function requestCard(r) {
  const out = h('div');
  const left = daysLeft(r);
  const firstBranch = r.kind === 'gym' ? firstBranchDeleteWords(groupsCache, r.gymId) : '';
  const step = (s, words, tone) => action(words, async () => { await api('/api/delete-requests/step', { requestId: r.requestId, step: s }); await deletesPage(); }, { out, tone });
  const typed = h('input', { maxlength: '6', placeholder: 'Type the gym code', autocomplete: 'off' });
  const cancelWhy = h('input', { maxlength: '300', placeholder: 'Why it is cancelled' });
  const row = h('div', { class: 'row' });
  const cancelRow = h('div', { class: 'row' });
  return h('div', { class: `card ${left <= 5 ? 'bad' : ''}` },
    h('p', {}, h('strong', {}, `${r.gymName} (${r.joinCode})`), ` · ${r.kind === 'gym' ? 'delete the whole gym' : `erase a member: ${r.memberRef || ''}`}`),
    h('p', {}, `Asked ${when(r.requestedAt)} · day ${r.day} of 30 · ${left > 0 ? `${left} days left` : left === 0 ? 'last day' : `${-left} days late`}`),
    r.calledAt ? null : note(NOT_CHECKED_WORDS, 'warn'),
    h('ol', { class: 'steps' },
      h('li', {}, r.calledAt ? `Called the gym’s own number ✓ (${when(r.calledAt)})` : step('called', 'I called the gym’s own number and the owner confirmed')),
      r.kind === 'gym'
        ? h('li', {}, r.remindedAt ? `Reminded them to download their data ✓ (${when(r.remindedAt)})` : step('reminded', 'I reminded them to download their data first'))
        : h('li', {}, 'Open support access on the gym, find the member, and erase their details by hand (receipts stay: the law keeps them). Then:', ' ', step('member_done', 'Done: the member is erased')),
      r.kind === 'gym'
        ? h('li', {}, 'Delete: nothing can be brought back after this.', firstBranch ? note(firstBranch, 'warn') : null, (row.append(typed, action('Delete the gym for ever', async () => {
            const res = await api('/api/delete-requests/delete-gym', { requestId: r.requestId, typedCode: typed.value });
            // The next look reads the gyms again: the first branch of a business can be another one now.
            gymsCache = [];
            const said = deletedWords(res);
            out.replaceChildren(note(said.words, said.tone));
            row.replaceChildren(h('strong', {}, 'Deleted \u2713')); // R-1323: a second press, or "Cancel the request", would wipe what is said below
            cancelRow.remove();
          }, { tone: 'danger', out, sure: () => `Delete ${r.gymName} for ever? Every member, receipt and record of this gym is erased. This cannot be undone.${firstBranch ? ` ${firstBranch}` : ''}` })), row))
        : null),
    (cancelRow.append(cancelWhy, action('Cancel the request', async () => {
      await api('/api/delete-requests/step', { requestId: r.requestId, step: 'cancel', note: cancelWhy.value });
      await deletesPage();
    }, { out, sure: 'Cancel this delete request? Do this only when the gym told you it no longer wants the delete.' })), cancelRow),
    out);
}

// ------------------------------------------------------------------ Messages (R-243)
// What HQ sends to every gym's admin app: it shows in the bell at the top right (the panel Worker's
// /api/hq-news, deploy/panel/hqNews.js). Every gym gets the same words: never write one gym's details.
async function messagesPage() {
  loading();
  let d;
  try {
    d = await api('/api/messages');
  } catch (e) {
    if (e instanceof HqError && e.code === 'MSG_NOT_READY') {
      show(h('h1', {}, 'Messages'), note(errorWords('MSG_NOT_READY'), 'warn'));
      return;
    }
    throw e;
  }
  const title = h('input', { maxlength: '80', placeholder: 'For example: New: gym timings' });
  const body = h('textarea', { maxlength: '500', rows: '5', placeholder: 'What changed, where to find it, and what it does for the gym.' });
  const label = h('input', { maxlength: '30', placeholder: 'For example: Open plans' });
  const link = h('input', { maxlength: '200', placeholder: '/plans or https://…' });
  const out = h('div');
  const sent = d.rows.filter((r) => !r.removed_at);
  const removed = d.rows.filter((r) => r.removed_at);
  show(
    h('h1', {}, 'Messages'),
    h('p', { class: 'lead' }, 'A message here goes to every gym. It shows in the bell at the top right of their admin app, within a minute. Never write one gym’s or one member’s details.'),
    h('div', { class: 'card' }, h('h2', {}, 'New message to every gym'),
      field('Title', title),
      field('Message', body, 'Up to 500 letters. Plain words: the gym owner reads it on a phone.'),
      field('Button words (optional)', label),
      field('Button opens (optional)', link, 'An admin app page, for example /plans or /settings, or an https:// address.'),
      action('Send to every gym', async () => {
        await api('/api/messages/send', { title: title.value, body: body.value, label: label.value, link: link.value });
        await messagesPage();
      }, { out, sure: () => `Send “${title.value.trim()}” to every gym now?` }),
      out),
    h('h2', {}, `Sent (${sent.length})`),
    sent.length ? h('div', { class: 'stack' }, sent.map(messageCard)) : h('p', {}, 'Nothing sent yet.'),
    removed.length ? h('details', {}, h('summary', {}, `Taken back (${removed.length})`), h('ul', { class: 'plain' }, removed.map((r) => h('li', {}, `${when(r.at)} · ${r.title} · taken back ${when(r.removed_at)}`)))) : null,
  );
}

function messageCard(r) {
  const out = h('div');
  return h('div', { class: 'card' },
    h('p', { class: 'muted' }, when(r.at)),
    h('p', {}, h('strong', {}, r.title)),
    h('p', { class: 'quote' }, r.body),
    r.link ? h('p', { class: 'muted' }, `Button “${r.label}” opens ${r.link}`) : null,
    action('Take back', async () => {
      await api('/api/messages/remove', { id: r.id });
      await messagesPage();
    }, { out, tone: 'danger', sure: 'Take this message back? Gyms stop seeing it in their bell.' }),
    out);
}

// ------------------------------------------------------------------ Payments to MettleUp (T79, 0060)
// Gym owners pay by UPI or bank transfer from their admin app (Settings -> Pay MettleUp) and send the
// reference number. Check it in the bank app, then Confirm (the gym's plan and paid-until move on) or
// say why not (the owner reads the reason). Below: MettleUp's own payment details that owners see.
async function paymentsPage(status = 'pending') {
  loading();
  let d;
  try {
    d = await api(`/api/payments?status=${encodeURIComponent(status)}`);
  } catch (e) {
    if (e instanceof HqError && e.code === 'PAY_NOT_READY') {
      show(h('h1', {}, 'Payments'), note(errorWords('PAY_NOT_READY'), 'warn'));
      return;
    }
    throw e;
  }
  const pick = select(PAY_STATUS_CHOICES, d.status);
  pick.addEventListener('change', () => void paymentsPage(pick.value).catch((e) => fail(main, e)));
  const detailsBox = h('div', { class: 'card' }, h('h2', {}, 'Your payment details'), h('p', { class: 'muted' }, 'Loading…'));
  // Shown only once it has something to say (switched off: it is removed and never seen).
  const checksBox = h('div', { class: 'card', hidden: true });
  show(
    h('h1', {}, 'Payments'),
    checksBox,
    h('p', { class: 'lead' }, 'What gym owners say they paid MettleUp. Find the payment in your bank or UPI app by its reference number and amount, then confirm it. Nothing is locked for a gym while a payment waits.'),
    field('Show', pick),
    d.rows.length ? h('div', { class: 'stack' }, d.rows.map((p) => paymentCard(p, d.status))) : h('p', {}, d.status === 'pending' ? 'No payments waiting.' : 'None.'),
    detailsBox,
  );
  void payDetailsCard(detailsBox);
  void checksCard(checksBox);
}

// 0064: money the payment company took that did not become a plan (the amount was not the price we asked
// for, or the gym changed in between). Refund it in the company's dashboard, or set the plan by hand on the
// gym's page, then mark it here with a note (one line in the Log).
async function checksCard(box, which = 'open') {
  let d;
  try {
    d = await api(`/api/billing-checks?which=${encodeURIComponent(which)}`);
  } catch (e) {
    if (e instanceof HqError && e.code === 'CHECKS_NOT_READY') {
      // Switched off (no online buying yet, or 0064 not applied): the card is not shown at all.
      box.remove();
      return;
    }
    fail(box, e);
    return;
  }
  const pick = select(CHECK_LIST_CHOICES, d.which);
  pick.addEventListener('change', () => void checksCard(box, pick.value));
  box.hidden = false;
  box.replaceChildren(
    h('h2', {}, 'Online payments to check'),
    h('p', { class: 'muted' }, 'Money a gym paid online that did not become a plan. Refund it in the payment company’s dashboard, or set the plan by hand on the gym’s page. Then mark it here with a note.'),
    field('Show', pick),
    d.rows.length
      ? h('div', { class: 'stack' }, d.rows.map((c) => checkCard(c, () => checksCard(box, d.which))))
      : h('p', {}, d.which === 'open' ? 'Nothing to check.' : 'None.'));
}

function checkCard(c, reload) {
  const out = h('div');
  const noteBox = h('input', { maxlength: '300', placeholder: 'Note for the log: the refund id, or the plan you set' });
  const mark = (how, label, sure) => action(label, async () => {
    await api('/api/billing-checks/done', { id: c.id, how, note: noteBox.value });
    await reload();
  }, { out, sure });
  return h('div', { class: 'card' },
    h('p', {}, h('strong', {}, c.gymName || 'Gym'), c.gymCode ? ` · ${c.gymCode}` : '', c.gymId ? [' · ', h('a', { href: `#gym/${c.gymId}` }, 'Open gym')] : null),
    h('p', {}, checkWords(c)),
    h('p', { class: 'muted' }, `Not added to a plan: ${checkReasonWords(c.reason)}.`),
    c.checkedAt
      ? h('p', { class: 'muted' }, checkDoneWords(c))
      : h('div', { class: 'row wrap' }, noteBox,
          mark('refunded', 'Mark refunded', 'Only mark it when the money has been sent back. Go ahead?'),
          mark('applied_by_hand', 'Mark added by hand', 'Only mark it when you have set the gym’s plan yourself. Go ahead?')),
    out);
}

function paymentCard(p, status) {
  const out = h('div');
  const why = h('input', { maxlength: '300', placeholder: 'Why not (the gym owner reads this): for example, no payment with this reference arrived' });
  const noteBox = h('input', { maxlength: '300', placeholder: 'Note for the log (optional)' });
  const under = p.status === 'pending' ? underpaidWords(p) || overpaidWords(p) : '';
  return h('div', { class: 'card' },
    h('p', {}, h('strong', {}, p.gymName || 'Gym'), p.gymCode ? ` · ${p.gymCode}` : '', p.gymId ? [' · ', h('a', { href: `#gym/${p.gymId}` }, 'Open gym')] : null),
    h('p', {}, paymentWords(p)),
    p.status === 'pending'
      ? h('div', { class: 'stack' },
          under ? note(under, 'warn') : null,
          h('p', { class: 'muted' }, confirmWords(p)),
          h('div', { class: 'row wrap' }, noteBox, action('Confirm', async () => {
            await api('/api/payments/confirm', { paymentId: p.id, note: noteBox.value });
            await paymentsPage(status);
          }, { out, tone: 'primary', sure: () => `${under ? `${under} ` : ''}${confirmWords(p)} Only confirm when the money is in the bank. Go ahead?` })),
          h('div', { class: 'row wrap' }, why, action('Not confirmed', async () => {
            await api('/api/payments/reject', { paymentId: p.id, reason: why.value });
            await paymentsPage(status);
          }, { out, tone: 'danger', sure: 'Tell the gym owner this payment is not confirmed, with your reason?' })))
      : h('p', { class: 'muted' }, outcomeWords(p)),
    out);
}

async function payDetailsCard(box) {
  let d;
  try {
    d = await api('/api/pay-details');
  } catch (e) {
    fail(box, e);
    return;
  }
  const v = d.details || {};
  const input = (value, attrs = {}) => h('input', { value: value || '', ...attrs });
  const upi = input(v.upiId, { maxlength: '120', autocomplete: 'off' });
  const payee = input(v.payeeName, { maxlength: '60', autocomplete: 'off' });
  const aname = input(v.accountName, { maxlength: '80', autocomplete: 'off' });
  const acc = input(v.accountNumber, { maxlength: '24', inputmode: 'numeric', autocomplete: 'off' });
  const ifsc = input(v.ifsc, { maxlength: '11', autocomplete: 'off' });
  const bank = input(v.bankName, { maxlength: '60', autocomplete: 'off' });
  const out = h('div');
  // Folded (a long form most days nobody changes); open when nothing is set yet.
  box.replaceChildren(h('details', { class: 'fold', open: !d.details },
    h('summary', {}, h('span', {}, h('h2', {}, 'Your payment details'),
      h('span', { class: 'muted' }, d.details ? `What gym owners pay to${v.upiId ? `: UPI ${v.upiId}` : ''}` : 'Not set yet'))),
    h('p', { class: 'muted' }, d.details
      ? `Gym owners see these on Pay MettleUp (a UPI QR code with the amount, and the bank details). Last changed ${when(d.updatedAt)}.`
      : 'Not set: gym owners see “Payment is not available yet” and no QR code. Fill these in to start taking payments.'),
    h('p', { class: 'muted' }, 'Kept only in the gym server, never in the code. Any signed-in gym owner can read them, so a UPI ID without your mobile number is safer.'),
    h('div', { class: 'stack' },
      field('UPI ID', upi, 'Like name@bank.'),
      field('Name on UPI', payee, 'The name UPI apps show when paying.'),
      field('Account name', aname),
      field('Account number', acc),
      field('IFSC', ifsc),
      field('Bank (optional)', bank),
      action('Save payment details', async () => {
        await api('/api/pay-details', { upiId: upi.value, payeeName: payee.value, accountName: aname.value, accountNumber: acc.value, ifsc: ifsc.value, bankName: bank.value });
        out.replaceChildren(note('Saved. Gym owners see the new details the next time they open Pay MettleUp.', 'good'));
      }, { out, tone: 'primary', sure: 'Change where gym owners send money?' }),
      out)));
}

// ------------------------------------------------------------------ Log
async function logPage(before = null, list = null) {
  if (!list) loading();
  const d = await api(`/api/audit${before ? `?before=${before}` : ''}`);
  // R-1187: the hourly storage check's own rows are not drawn. "Show older" below still counts every row.
  const rows = logRows(d.rows).map((r) => h('tr', {},
    h('td', {}, when(r.at)), h('td', { 'data-label': 'What' }, actionWords(r.action)), h('td', { 'data-label': 'Gym' }, r.gymName || ''), h('td', { 'data-label': 'Reason' }, r.reason || ''), h('td', { class: 'muted', 'data-label': 'Who' }, r.actor), h('td', { class: 'muted', 'data-label': 'From' }, r.ip || '')));
  if (list) {
    list.append(...rows);
  } else {
    list = h('tbody', {}, rows);
    show(
      h('h1', {}, 'Log'),
      h('p', { class: 'lead' }, 'Everything done in HQ, and every look at a gym in HQ. A look or a change made straight in the database is not in this list. Nobody can change or delete a line. Kept 2 years.'),
      h('p', { class: 'muted' }, 'The hourly storage check is not listed.'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'stack-table' }, h('thead', {}, h('tr', {}, ['When', 'What', 'Gym', 'Reason', 'Who', 'From'].map((t) => h('th', {}, t)))), list)),
      h('div', { id: 'more' }));
  }
  const more = document.getElementById('more');
  const last = d.rows.length ? d.rows[d.rows.length - 1].id : null;
  more.replaceChildren(d.rows.length === 100 && last ? action('Show older', () => logPage(last, list)) : h('p', { class: 'muted' }, 'That is everything.'));
}

// ------------------------------------------------------------------ router
const MORE_PAGES = ['leads', 'messages', 'feedreports', 'deletes', 'system', 'log'];
const ROUTES = { needs: () => needsPage(), payments: () => paymentsPage(), gyms: gymsPage, system: systemPage, feedback: () => feedbackPage(''), leads: leadsPage, messages: messagesPage, feedreports: () => feedReportsPage(), deletes: deletesPage, log: () => logPage() };

async function route() {
  const hash = location.hash.replace(/^#/, '') || 'gyms';
  const top = hash.split('/')[0] === 'gym' ? 'gyms' : hash.split('/')[0];
  for (const a of document.querySelectorAll('nav a')) a.classList.toggle('on', a.getAttribute('href') === `#${top}`);
  // Phone: the pages behind "More" light up the More button.
  document.getElementById('menu-toggle')?.classList.toggle('on', MORE_PAGES.includes(top));
  try {
    const gym = /^gym\/([0-9a-f-]{36})$/.exec(hash);
    const fb = /^feedback\/([a-z-]{2,20})$/.exec(hash);
    if (gym) await gymPage(gym[1]);
    else if (fb) await feedbackPage(fb[1]);
    else await (ROUTES[hash] || gymsPage)();
  } catch (e) {
    fail(main, e);
  }
}

async function start() {
  try {
    const me = await api('/api/me');
    document.getElementById('who').textContent = me.email;
  } catch (e) {
    console.warn('[hq] who am I failed', e);
  }
  window.addEventListener('hashchange', () => void route());
  // R-1238: a tap on an alert. Words that are half typed here stay: then only this window comes to the front.
  navigator.serviceWorker?.addEventListener?.('message', (e) => {
    const typed = [...main.querySelectorAll('textarea, input')].some((x) => x.type !== 'checkbox' && x.value !== x.defaultValue);
    if (/^#[a-z/-]+$/.test(e.data?.open || '') && !typed) location.hash = e.data.open;
  });
  document.querySelector('a[href="/auth/logout"]')?.addEventListener('click', async (e) => {
    e.preventDefault();
    await Promise.race([ringNoMore(), new Promise((r) => setTimeout(r, 3000))]);
    location.assign('/auth/logout');
  });
  // R-319 item 8: Needs you, every minute (also in a background tab, so the sound and pop-up still come).
  void refreshNeeds();
  window.setInterval(() => void refreshNeeds(), 60_000);
  if ('Notification' in window && Notification.permission === 'granted') void showRing(h('div'));
  await route();
}

void start();
