// F105 (7 Nov 2026), UAT of More -> Trainers: trainer pages and personal-training bookings, on a phone (375 x 812)
// with computer pictures (1280 x 900). Every step taps the real screen; pictures go to e2e/.results/uat (CI uploads
// them as "dashboard-uat-pictures"). The gym's server is the pretend one (support.mjs). Today is Saturday
// 17 Oct 2026, 10:00 am India time.
//
//  1. A server without 0065 (the live server today): the page says plainly "Trainer pages are not ready for your
//     gym yet" and offers nothing to press; nothing is sent.
//  2. With 0065 but no one ticked "Trainer": "No trainers yet", with the way to Staff & sign-in.
//  3. Two trainers: their cards, the week, today's grid.
//  4. Rohit's page: Edit (a wrong shift, then Mon-Sat 6-10 am and 5-9 pm, what he teaches); his members with
//     personal-training classes left.
//  5. Book Asha with Rohit at 5 pm (from the grid). Clashes: Asha again with Meena (member busy), Bilal with Rohit
//     at 5:30 (trainer busy), Ravi (no classes left), Bilal at 11 am (outside hours: warned, then "Book anyway").
//  6. Cancel a booking.
//  7. The front desk on a second phone: sees the trainers and the week, can book, cannot edit a trainer's page.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, Refusal, addDeskPerson, addMember, addPlan, expectFitsPhone, open, openApp, secondPhone, see, sell, sheet, signIn, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage });
}

function rosterIdOf(server, fullName) {
  const r = [...server.records.values()].find((x) => x.k === 'member' && !x.x && x.d.fullName === fullName);
  if (!r) throw new Error(`no member ${fullName}`);
  return r.id;
}

/** A personal-training pack sold earlier (a new record version, like the server after another desk's sale). */
function ptPack(server, memberName, { classes, used, trainer }) {
  const base = [...server.records.values()].find((x) => x.k === 'membership' && !x.x);
  if (!base) throw new Error('no membership to copy');
  const memberId = rosterIdOf(server, memberName);
  const id = `ms-pt-${memberId}`;
  server.version += 1;
  server.records.set(`membership:${id}`, {
    k: 'membership',
    id,
    x: false,
    ver: server.version,
    d: {
      ...base.d, id, memberId, planName: 'Personal training 10', startsOn: '2026-10-01', endsOn: '2026-11-30',
      ptSessions: classes, ptLog: Array.from({ length: used }, () => '2026-10-10'), trainer, cancelled: false,
    },
  });
}

/** The chosen day's button in the day row is pressed and wholly inside the phone's width. */
async function expectDayInView(page, label) {
  const btn = page.getByRole('main').getByTestId('pt-days').getByRole('button', { name: new RegExp(`^${label}`) });
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(async () => {
      const b = await btn.boundingBox();
      const w = page.viewportSize().width;
      return b !== null && b.x >= 0 && b.x + b.width <= w;
    }, { message: `${label} is inside the ${page.viewportSize().width}px screen` })
    .toBe(true);
}

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

test.use({ viewport: { width: 375, height: 812 } });

test('F105: trainers, not ready, profiles, the week, booking clashes, cancel, the desk', async ({ page, browser }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });
  await addMember(page, { name: 'Bilal Khan', phone: '98290 33333' });
  await addMember(page, { name: 'Ravi Kumar', phone: '98290 22222' });
  ptPack(server, 'Asha Verma', { classes: 10, used: 4, trainer: 'Rohit' });
  ptPack(server, 'Bilal Khan', { classes: 5, used: 0, trainer: null });
  const main = page.getByRole('main');
  const booked = () => server.ptBookings.filter((b) => !b.cancelled);

  // 1. The live server today has no 0065: the page says so, nothing to press, nothing sent.
  await open(page, 'Trainers');
  await expect(page.getByRole('heading', { name: 'Trainers', exact: true })).toBeVisible();
  await expect(main.getByTestId('trainers-not-ready')).toContainText('Trainer pages are not ready for your gym yet');
  await expect(main.getByTestId('trainers-not-ready')).toContainText('Nothing you do here is saved.');
  await expect(main.getByRole('button', { name: 'Book personal training' })).toHaveCount(0);
  await expect(main.getByTestId('trainer-card')).toHaveCount(0);
  await expectFitsPhone(page, 'on Trainers, not ready');
  await shot(page, 'phone-trainers-1-not-ready');
  expect(server.log.filter((c) => ['owner_book_pt', 'owner_save_trainer_profile', 'owner_cancel_pt'].includes(c.fn))).toHaveLength(0);

  // 2. With 0065, nobody ticked yet.
  server.scheduleServer = true;
  await page.reload();
  await go(page, '/trainers');
  await expect(main.getByTestId('trainers-empty')).toContainText('No trainers yet');
  await expect(main.getByTestId('trainers-empty')).toContainText('tick "Trainer" next to each trainer');
  await expect(main.getByRole('button', { name: 'Open Staff & sign-in' })).toBeVisible();
  await shot(page, 'phone-trainers-2-no-trainers');

  // 3. Two trainers.
  server.ptTrainers = [{ id: 'st-rohit', name: 'Rohit Sharma' }, { id: 'st-meena', name: 'Meena' }];
  server.ptAssigned = { [rosterIdOf(server, 'Bilal Khan')]: 'st-meena' };
  await page.reload();
  await go(page, '/trainers');
  const rohitCard = main.getByTestId('trainer-card').filter({ hasText: 'Rohit Sharma' });
  await expect(rohitCard).toContainText('What they teach is not added yet');
  await expect(rohitCard).toContainText('Today: Working hours not set');
  await expect(rohitCard).toContainText('1 personal-training member');
  await expect(main.getByTestId('trainer-card').filter({ hasText: 'Meena' })).toContainText('1 personal-training member');
  await expect(main.getByText('Personal training this week')).toBeVisible();
  await expect(main.getByTestId('pt-grid')).toBeVisible();
  // Before 10 am today is over: no free slot at 9:30 am, free from 10:30.
  await expect(main.getByRole('button', { name: 'Book Rohit Sharma at 9:30 am' })).toHaveCount(0);
  await expect(main.getByRole('button', { name: 'Book Rohit Sharma at 10:30 am' })).toBeVisible();
  // The chosen day (today, Saturday: far right of the row) is scrolled into view on a phone.
  await expectDayInView(page, 'Sat 17 Oct');
  await expectFitsPhone(page, 'on Trainers with two trainers');
  await shot(page, 'phone-trainers-3-list-and-week');

  // 4. Rohit's page: Edit.
  await rohitCard.getByRole('button', { name: 'Open Rohit Sharma’s page' }).tap();
  await expect(page.getByRole('heading', { name: 'Rohit Sharma', exact: true })).toBeVisible();
  await expect(main.getByTestId('trainer-members')).toContainText('Asha Verma');
  await expect(main.getByTestId('trainer-members')).toContainText('6 personal-training classes left');
  await expect(main.getByTestId('trainer-members')).not.toContainText('session');
  await main.getByRole('button', { name: 'Edit page' }).tap();
  const edit = sheet(page, 'Edit Rohit Sharma’s page');
  await edit.getByLabel('What they teach').fill('Strength and weight loss');
  for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) await edit.getByRole('button', { name: d, exact: true }).tap();
  // Shift times are picked in the app's own words ("6:00 am"), not typed.
  await edit.getByLabel('Shift starts', { exact: true }).selectOption({ label: '10:00 am' });
  await edit.getByLabel('Shift ends', { exact: true }).selectOption({ label: '6:00 am' });
  await edit.getByRole('button', { name: 'Save page' }).tap();
  await expect(edit.getByTestId('edit-problem')).toContainText('Each shift must end after it starts.');
  await expectFitsPhone(page, 'in Edit trainer page');
  await shot(page, 'phone-trainers-4-edit-error', false);
  expect(server.log.filter((c) => c.fn === 'owner_save_trainer_profile')).toHaveLength(0);
  await edit.getByLabel('Shift starts', { exact: true }).selectOption({ label: '6:00 am' });
  await edit.getByLabel('Shift ends', { exact: true }).selectOption({ label: '10:00 am' });
  await edit.getByLabel('Second shift starts').selectOption({ label: '5:00 pm' });
  await edit.getByLabel('Second shift ends').selectOption({ label: '9:00 pm' });
  await edit.getByRole('button', { name: 'Save page' }).tap();
  await expect(edit).toBeHidden();
  await expect(page.getByText('Saved Rohit Sharma’s page.')).toBeVisible();
  await expect(page.getByRole('main').getByTestId('trainer-profile')).toContainText('Teaches: Strength and weight loss');
  // "Teaches" once on the page (the card), not again under the name.
  await expect(main.getByText(/Teaches:/)).toHaveCount(1);
  const hours = main.getByTestId('trainer-hours');
  await expect(hours).toContainText('Saturday6:00 am to 10:00 am, 5:00 pm to 9:00 pm');
  await expect(hours).toContainText('SundayDay off');
  // Each day is one row: Saturday's times sit level with "Saturday", above Sunday's line.
  const sat = await hours.getByText('Saturday', { exact: true }).boundingBox();
  const satTimes = await hours.getByText('6:00 am to 10:00 am, 5:00 pm to 9:00 pm').last().boundingBox();
  const sun = await hours.getByText('Sunday', { exact: true }).boundingBox();
  expect(Math.abs(satTimes.y - sat.y)).toBeLessThan(4);
  expect(satTimes.y + satTimes.height).toBeLessThanOrEqual(sun.y);
  await expectFitsPhone(page, 'on Rohit’s page (375 px)');
  await page.setViewportSize({ width: 390, height: 844 });
  await expectFitsPhone(page, 'on Rohit’s page (390 px)');
  await page.setViewportSize({ width: 375, height: 812 });
  await shot(page, 'phone-trainers-5-rohit-page');

  // 5. Book Asha with Rohit at 5 pm today, from the grid.
  await go(page, '/trainers');
  await main.getByRole('button', { name: 'Book Rohit Sharma at 5:00 pm' }).tap();
  let book = sheet(page, 'Book personal training');
  await expect(book).toContainText('Rohit Sharma, Saturday: 6:00 am to 10:00 am, 5:00 pm to 9:00 pm');
  // Members with classes left are listed first; Ravi (none) is not, until searched.
  await expect(book.getByRole('button', { name: /^Asha Verma/ })).toContainText('6 personal-training classes left');
  await expect(book.getByRole('button', { name: /^Ravi Kumar/ })).toHaveCount(0);
  await book.getByRole('button', { name: /^Asha Verma/ }).tap();
  await expectFitsPhone(page, 'in Book personal training');
  await shot(page, 'phone-trainers-6-book-sheet', false);
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(book).toBeHidden();
  await expect(page.getByText('Booked: Asha Verma with Rohit Sharma, Sat 17 Oct, 5:00 pm to 6:00 pm.')).toBeVisible();
  expect(booked()).toHaveLength(1);
  // R-1267: the ready message to Asha. Nothing is sent by itself; "Done" closes it.
  let tell = sheet(page, 'Session booked');
  await expect(tell.getByLabel('Message (you can change it)')).toHaveValue(/^Hi Asha, your personal training session with Rohit Sharma is booked for Saturday 17 Oct, 5 pm to 6 pm\./);
  const link = tell.getByRole('link', { name: 'Send on WhatsApp' });
  await expect(link).toHaveAttribute('href', /919829011111/);
  await expect(link).toHaveAttribute('href', /5%20pm%20to%206%20pm/);
  await expect(tell.getByTestId('pt-tell')).toContainText('Nothing is sent to Asha by itself.');
  await expectFitsPhone(page, 'in Session booked');
  // R-1267: the box shows every line of the message (it cut the last line in half).
  expect(await tell.getByLabel('Message (you can change it)').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  await shot(page, 'r1267-phone-session-booked', false);
  await tell.getByRole('button', { name: 'हिन्दी' }).tap();
  await expect(tell.getByLabel('Message (you can change it)')).toHaveValue(/शनिवार 17 अक्टूबर, शाम 5 बजे से शाम 6 बजे तक/);
  await tell.getByRole('button', { name: 'English' }).tap();
  await tell.getByRole('button', { name: 'Done' }).tap();
  await expect(tell).toBeHidden();
  await expect(main.getByRole('button', { name: 'Asha Verma with Rohit Sharma, 5:00 pm to 6:00 pm' })).toBeVisible();

  // Member busy: Asha with Meena at 5 pm.
  await main.getByRole('button', { name: 'Book Meena at 5:00 pm' }).tap();
  book = sheet(page, 'Book personal training');
  await book.getByRole('button', { name: /^Asha Verma/ }).tap();
  await expect(book.getByTestId('book-member')).toContainText('1 class already booked');
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(book.getByTestId('book-problem')).toContainText('Asha Verma is already booked at 5:00 pm that day. Pick another time.');
  await shot(page, 'phone-trainers-7-member-busy', false);
  // Trainer busy: Bilal with Rohit at 5:30 pm.
  await book.getByRole('button', { name: 'Change member' }).tap();
  await book.getByRole('button', { name: /^Bilal Khan/ }).tap();
  await book.getByLabel('Trainer').selectOption({ label: 'Rohit Sharma' });
  await book.getByLabel('Start time').selectOption({ label: '5:30 pm' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(book.getByTestId('book-problem')).toContainText('Rohit Sharma already has Asha Verma at 5:00 pm. Pick another time.');
  // No classes left: Ravi.
  await book.getByRole('button', { name: 'Change member' }).tap();
  await book.getByRole('searchbox', { name: 'Search member name' }).fill('Ravi');
  await expect(book.getByRole('button', { name: /^Ravi Kumar/ })).toContainText('No personal-training classes left');
  await book.getByRole('button', { name: /^Ravi Kumar/ }).tap();
  await book.getByLabel('Start time').selectOption({ label: '7:00 pm' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(book.getByTestId('book-problem')).toContainText('Ravi Kumar has no personal-training classes left. Sell a personal-training plan first.');
  await shot(page, 'phone-trainers-8-no-classes', false);
  expect(booked()).toHaveLength(1);
  // Outside hours: Bilal with Rohit at 11 am: warned, then booked with "Book anyway".
  await book.getByRole('button', { name: 'Change member' }).tap();
  await book.getByRole('searchbox', { name: 'Search member name' }).fill('Bilal');
  await book.getByRole('button', { name: /^Bilal Khan/ }).tap();
  await book.getByLabel('Start time').selectOption({ label: '11:00 am' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(book.getByTestId('book-outside')).toContainText('This is outside Rohit Sharma’s working hours.');
  await shot(page, 'phone-trainers-9-outside-hours', false);
  expect(booked()).toHaveLength(1);
  await book.getByRole('button', { name: 'Book anyway' }).tap();
  await expect(book).toBeHidden();
  await sheet(page, 'Session booked').getByRole('button', { name: 'Done' }).tap();
  expect(booked()).toHaveLength(2);
  expect(booked()[1]).toMatchObject({ trainerId: 'st-rohit', start: 660, length: 60 });
  await expect(main.getByRole('button', { name: 'Bilal Khan with Rohit Sharma, 11:00 am to 12:00 pm' })).toBeVisible();
  // Changing the day scrolls the row too: Monday back into view, then Sunday.
  await main.getByTestId('pt-days').getByRole('button', { name: /^Mon 12 Oct/ }).tap();
  await expectDayInView(page, 'Mon 12 Oct');
  await main.getByTestId('pt-days').getByRole('button', { name: /^Sun 18 Oct/ }).tap();
  await expectDayInView(page, 'Sun 18 Oct');
  await main.getByTestId('pt-days').getByRole('button', { name: /^Sat 17 Oct/ }).tap();
  await expectDayInView(page, 'Sat 17 Oct');
  // Past half hours (before 10 am today) read differently from "Off" (not working), and the key says which is which.
  await expect(main.getByTestId('pt-grid').getByLabel('Already over').first()).toBeVisible();
  await expect(main.getByTestId('pt-grid').getByLabel('Not working').first()).toHaveText('Off');
  await expect(main.getByTestId('pt-grid')).not.toContainText('–');
  await expect(main.getByTestId('pt-key')).toHaveText(/Free to book.*Booked.*Not working.*Already over/);
  await expectFitsPhone(page, 'on Trainers with bookings');
  await shot(page, 'phone-trainers-10-week-with-bookings');
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, 'computer-trainers-10-week-with-bookings');
  await page.setViewportSize({ width: 375, height: 812 });

  // 6. Cancel Bilal's booking.
  await main.getByRole('button', { name: 'Bilal Khan with Rohit Sharma, 11:00 am to 12:00 pm' }).tap();
  const detail = sheet(page, 'Bilal Khan with Rohit Sharma');
  await expect(detail).toContainText('Sat 17 Oct, 11:00 am to 12:00 pm');
  await expect(detail).toContainText('5 personal-training classes left');
  await shot(page, 'phone-trainers-11-booking', false);
  // R-1267: the message of a booking that was made before, from its own sheet.
  await detail.getByRole('button', { name: 'Message on WhatsApp' }).tap();
  tell = sheet(page, 'Message Bilal Khan');
  await expect(tell.getByLabel('Message (you can change it)')).toHaveValue(/^Hi Bilal, your personal training session with Rohit Sharma is booked for Saturday 17 Oct, 11 am to 12 noon\./);
  await expect(tell.getByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute('href', /919829033333/);
  await tell.getByRole('button', { name: 'Close', exact: true }).last().tap();
  await expect(tell).toBeHidden();
  await main.getByRole('button', { name: 'Bilal Khan with Rohit Sharma, 11:00 am to 12:00 pm' }).tap();
  await detail.getByTestId('pt-cancel-booking').tap();
  await expect(detail).toBeHidden();
  await expect(page.getByText('Booking cancelled.')).toBeVisible();
  expect(booked()).toHaveLength(1);
  tell = sheet(page, 'Session cancelled');
  await expect(tell.getByLabel('Message (you can change it)')).toHaveValue(/^Hi Bilal, your personal training session with Rohit Sharma on Saturday 17 Oct, 11 am to 12 noon, is cancelled\. Message us/);
  await shot(page, 'r1267-phone-session-cancelled', false);
  await tell.getByTestId('pt-tell-close').tap();
  await expect(tell).toBeHidden();
  await expect(main.getByRole('button', { name: 'Bilal Khan with Rohit Sharma, 11:00 am to 12:00 pm' })).toHaveCount(0);

  // Rohit's page shows the booking and Asha's classes booked.
  await go(page, `/trainers/st-rohit`);
  await expect(main.getByTestId('trainer-bookings')).toContainText('Sat 17 Oct, 5:00 pm to 6:00 pm');
  await expect(main.getByTestId('trainer-members')).toContainText('6 personal-training classes left · 1 class already booked');
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, 'computer-trainers-12-rohit-page');
  await page.setViewportSize({ width: 375, height: 812 });

  // 7. The front desk on a second phone: reads and books; no Edit on a trainer's page.
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  await open(desk, 'Trainers');
  const deskMain = desk.getByRole('main');
  await expect(deskMain.getByTestId('trainer-card')).toHaveCount(2);
  await expect(deskMain.getByRole('button', { name: 'Asha Verma with Rohit Sharma, 5:00 pm to 6:00 pm' })).toBeVisible();
  await deskMain.getByRole('button', { name: 'Open Rohit Sharma’s page' }).tap();
  await expect(desk.getByRole('heading', { name: 'Rohit Sharma', exact: true })).toBeVisible();
  await expect(deskMain.getByRole('button', { name: 'Edit page' })).toHaveCount(0);
  await expect(deskMain.getByRole('button', { name: 'Book with Rohit Sharma' })).toBeVisible();
  await expectFitsPhone(desk, 'on the desk’s trainer page');
  await shot(desk, 'phone-trainers-13-desk-trainer-page');
  // R-1267: the front desk gets the message too.
  await deskMain.getByRole('button', { name: 'Book with Rohit Sharma' }).tap();
  const deskBook = sheet(desk, 'Book personal training');
  await deskBook.getByRole('button', { name: /^Bilal Khan/ }).tap();
  await deskBook.getByLabel('Start time').selectOption({ label: '7:00 pm' });
  await deskBook.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(sheet(desk, 'Session booked').getByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute('href', /919829033333/);
  await desk.context().close();
});

// R-1267: the message tells what the server has, never what the boxes say after a lost answer.
test('R-1267: a lost answer, another desk, a started session and a member with no full number', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });
  await addMember(page, { name: 'Bilal Khan', phone: '98290 33333' });
  ptPack(server, 'Asha Verma', { classes: 10, used: 0, trainer: 'Rohit' });
  ptPack(server, 'Bilal Khan', { classes: 10, used: 0, trainer: 'Rohit' });
  // Bilal's number as an old import left it: not complete.
  const bilal = server.records.get(`member:${rosterIdOf(server, 'Bilal Khan')}`);
  server.version += 1;
  server.records.set(`member:${bilal.id}`, { ...bilal, ver: server.version, d: { ...bilal.d, phone: '98290' } });
  server.scheduleServer = true;
  server.ptTrainers = [{ id: 'st-rohit', name: 'Rohit Sharma' }];
  const seed = (id, fullName, start) => server.ptBookings.push({ id, trainerId: 'st-rohit', memberId: rosterIdOf(server, fullName), day: '2026-10-17', start, length: 60, byName: 'Owner', requestId: null, cancelled: false });
  seed('pt-started', 'Asha Verma', 540);
  seed('pt-evening', 'Asha Verma', 1140);
  const main = page.getByRole('main');
  await page.reload();
  await go(page, '/trainers/st-rohit');
  await see(page.getByRole('heading', { name: 'Rohit Sharma', exact: true }));

  // The answer of the first "Book" is lost; the desk changes the time and taps again: the first one is told.
  const answer = server.answer.bind(server);
  let lose = true;
  server.answer = (fn, args) => {
    const out = answer(fn, args);
    if (fn === 'owner_book_pt' && lose) {
      lose = false;
      throw new Error('answer lost');
    }
    return out;
  };
  await main.getByRole('button', { name: 'Book with Rohit Sharma' }).tap();
  const book = sheet(page, 'Book personal training');
  await book.getByRole('button', { name: /^Asha Verma/ }).tap();
  await book.getByLabel('Start time').selectOption({ label: '5:00 pm' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await see(book.getByTestId('book-problem'));
  await book.getByLabel('Start time').selectOption({ label: '6:00 pm' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  let tell = sheet(page, 'Session booked');
  await expect(tell).toContainText('Your first try was saved: Asha Verma with Rohit Sharma, Sat 17 Oct, 5:00 pm to 6:00 pm.');
  await expect(tell.getByLabel('Message (you can change it)')).toHaveValue(/5 pm to 6 pm/);
  await shot(page, 'r1267-phone-first-try-saved', false);
  await tell.getByRole('button', { name: 'Done' }).tap();
  await expect(tell).toBeHidden();

  // Another desk cancelled the evening session meanwhile: this desk never says "booked".
  await main.getByRole('button', { name: /7:00 pm to 8:00 pm/ }).tap();
  server.ptBookings.find((b) => b.id === 'pt-evening').cancelled = true;
  await sheet(page, 'Asha Verma with Rohit Sharma').getByRole('button', { name: 'Message on WhatsApp' }).tap();
  tell = sheet(page, 'Session cancelled');
  await expect(tell.getByLabel('Message (you can change it)')).toHaveValue(/on Saturday 17 Oct, 7 pm to 8 pm, is cancelled\./);
  await tell.getByRole('button', { name: 'Done' }).tap();
  await expect(tell).toBeHidden();

  // A session that has started: no message on its sheet, and the owner's cancel leaves the short note only.
  await main.getByRole('button', { name: /9:00 am to 10:00 am/ }).tap();
  const started = sheet(page, 'Asha Verma with Rohit Sharma');
  await see(started.getByRole('button', { name: 'Cancel booking' }));
  await expect(started.getByRole('button', { name: 'Message on WhatsApp' })).toHaveCount(0);
  await started.getByRole('button', { name: 'Cancel booking' }).tap();
  await see(page.getByText('Booking cancelled. Asha Verma with Rohit Sharma, Sat 17 Oct, 9:00 am to 10:00 am.'));
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // No full number: the short note only.
  await main.getByRole('button', { name: 'Book with Rohit Sharma' }).tap();
  await book.getByRole('button', { name: /^Bilal Khan/ }).tap();
  await book.getByLabel('Start time').selectOption({ label: '8:00 pm' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await see(page.getByText('Booked: Bilal Khan with Rohit Sharma, Sat 17 Oct, 8:00 pm to 9:00 pm.'));
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

// R-1421 (0232): one class left, and another desk books it while this sheet is open.
test('R-1421: the last class goes to one desk; the other one reads why and sees the booking', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });
  ptPack(server, 'Asha Verma', { classes: 3, used: 2, trainer: 'Rohit' });
  server.scheduleServer = true;
  server.ptTrainers = [{ id: 'st-rohit', name: 'Rohit Sharma' }];
  const main = page.getByRole('main');
  await page.reload();
  await go(page, '/trainers/st-rohit');
  await see(page.getByRole('heading', { name: 'Rohit Sharma', exact: true }));
  await main.getByRole('button', { name: 'Book with Rohit Sharma' }).tap();
  const book = sheet(page, 'Book personal training');
  await book.getByRole('button', { name: /^Asha Verma/ }).tap();
  await book.getByLabel('Start time').selectOption({ label: '5:00 pm' });
  // The other desk is faster; the server has the rule of 0232.
  server.ptBookings.push({ id: 'pt-other-desk', trainerId: 'st-rohit', memberId: rosterIdOf(server, 'Asha Verma'), day: '2026-10-17', start: 1140, length: 60, byName: 'Desk', requestId: null, cancelled: false });
  const answer = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_book_pt') throw new Refusal('NO_CLASSES');
    return answer(fn, args);
  };
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(book.getByTestId('book-problem')).toContainText('All the personal-training classes this member has left are already booked.');
  await shot(page, 'r1421-phone-last-class', false);
  await book.getByRole('button', { name: 'Close' }).first().tap();
  await see(main.getByRole('button', { name: /7:00 pm to 8:00 pm/ }));
  expect(server.ptBookings).toHaveLength(1);
});

// R-1267: the message always goes to the person and in the language it is about, also in the rare cases.
test('R-1267: another member after a lost answer, a session cancelled before, the language of the gym, an archived member', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });
  await addMember(page, { name: 'Bilal Khan', phone: '98290 33333' });
  ptPack(server, 'Asha Verma', { classes: 10, used: 0, trainer: 'Rohit' });
  ptPack(server, 'Bilal Khan', { classes: 10, used: 0, trainer: 'Rohit' });
  const asha = rosterIdOf(server, 'Asha Verma');
  const bilal = rosterIdOf(server, 'Bilal Khan');
  server.scheduleServer = true;
  server.ptTrainers = [{ id: 'st-rohit', name: 'Rohit Sharma' }];
  const seed = (id, memberId, start) => server.ptBookings.push({ id, trainerId: 'st-rohit', memberId, day: '2026-10-17', start, length: 60, byName: 'Owner', requestId: null, cancelled: false });
  seed('pt-evening', asha, 1140);
  seed('pt-bilal', bilal, 1200);
  const main = page.getByRole('main');
  const words = (box) => box.getByLabel('Message (you can change it)');
  const hiddenPart = (box) => words(box).evaluate((el) => el.scrollHeight - el.clientHeight);

  // The language that the desk picked in the box of a member's page is the language of the next message too.
  await page.reload();
  await go(page, `/members/${asha}`);
  await page.getByRole('button', { name: 'WhatsApp', exact: true }).tap();
  const hers = sheet(page, 'WhatsApp Asha Verma');
  await hers.getByRole('button', { name: 'Both', exact: true }).tap();
  await expect(words(hers)).toHaveValue(/^Hi Asha[\s\S]*नमस्ते Asha जी/);
  await hers.getByRole('button', { name: 'Close' }).first().tap();
  await expect(hers).toBeHidden();
  await go(page, '/trainers/st-rohit');
  await see(page.getByRole('heading', { name: 'Rohit Sharma', exact: true }));

  // The answer of "Book" for Asha is lost; the desk picks Bilal and taps again: the server has Asha, so the message is for Asha.
  const answer = server.answer.bind(server);
  let lose = true;
  server.answer = (fn, args) => {
    const out = answer(fn, args);
    if (fn === 'owner_book_pt' && lose) {
      lose = false;
      throw new Error('answer lost');
    }
    return out;
  };
  await main.getByRole('button', { name: 'Book with Rohit Sharma' }).tap();
  const book = sheet(page, 'Book personal training');
  await book.getByRole('button', { name: /^Asha Verma/ }).tap();
  await book.getByLabel('Start time').selectOption({ label: '5:00 pm' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await see(book.getByTestId('book-problem'));
  await book.getByRole('button', { name: 'Change member' }).tap();
  await book.getByRole('button', { name: /^Bilal Khan/ }).tap();
  await book.getByLabel('Start time').selectOption({ label: '6:00 pm' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  let tell = sheet(page, 'Session booked');
  await expect(tell).toContainText('Your first try was saved: Asha Verma with Rohit Sharma, Sat 17 Oct, 5:00 pm to 6:00 pm.');
  await expect(words(tell)).toHaveValue(/^Hi Asha, [\s\S]*5 pm to 6 pm[\s\S]*नमस्ते Asha जी/);
  await expect(words(tell)).not.toHaveValue(/Bilal/);
  const link = tell.getByRole('link', { name: 'Send on WhatsApp' });
  await expect(link).toHaveAttribute('href', /919829011111/);
  // "Both" is the longest message: every line shows, and the green button can still be reached.
  expect(await hiddenPart(tell)).toBeLessThanOrEqual(1);
  await see(link);
  await expect(link).toBeInViewport({ ratio: 1 }); // in-view
  await expectFitsPhone(page, 'in Session booked, both languages');
  await shot(page, 'r1267-phone-other-member-both', false);
  await tell.getByRole('button', { name: 'Done' }).tap();
  await expect(tell).toBeHidden();
  expect(server.ptBookings.filter((b) => b.memberId === bilal)).toHaveLength(1);

  // The answer is lost again, and another desk cancels that booking before the second tap: never "Session booked".
  lose = true;
  await main.getByRole('button', { name: 'Book with Rohit Sharma' }).tap();
  await book.getByRole('button', { name: /^Asha Verma/ }).tap();
  await book.getByLabel('Start time').selectOption({ label: '6:00 pm' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await see(book.getByTestId('book-problem'));
  const atSix = () => server.ptBookings.filter((b) => b.start === 1080 && !b.cancelled);
  expect(atSix()).toHaveLength(1);
  atSix()[0].cancelled = true;
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(book.getByTestId('book-problem')).toContainText('Your first try was saved, and then it was cancelled on another device. This class is not booked now. Tap "Book" to book it again.');
  await shot(page, 'r1267-phone-cancelled-between', false);
  expect(atSix()).toHaveLength(0);
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(tell).toContainText('Booked: Asha Verma with Rohit Sharma, Sat 17 Oct, 6:00 pm to 7:00 pm.');
  expect(atSix()).toHaveLength(1);
  await tell.getByRole('button', { name: 'Done' }).tap();
  await expect(tell).toBeHidden();

  // Another desk cancelled the evening session before: "Cancel booking" here ends the same way, not in an error.
  await main.getByRole('button', { name: /7:00 pm to 8:00 pm/ }).tap();
  server.ptBookings.find((b) => b.id === 'pt-evening').cancelled = true;
  await sheet(page, 'Asha Verma with Rohit Sharma').getByTestId('pt-cancel-booking').tap();
  tell = sheet(page, 'Session cancelled');
  await expect(words(tell)).toHaveValue(/^Hi Asha, [\s\S]*on Saturday 17 Oct, 7 pm to 8 pm, is cancelled\. Message us to pick another time\./);
  await tell.getByRole('button', { name: 'Done' }).tap();
  await expect(tell).toBeHidden();

  // Bilal left the gym (archived): his session can be cancelled, and the message does not ask him to pick another time.
  const his = server.records.get(`member:${bilal}`);
  server.version += 1;
  server.records.set(`member:${bilal}`, { ...his, ver: server.version, d: { ...his.d, archived: true } });
  await page.reload();
  await main.getByRole('button', { name: /8:00 pm to 9:00 pm/ }).tap();
  await sheet(page, 'Bilal Khan with Rohit Sharma').getByTestId('pt-cancel-booking').tap();
  tell = sheet(page, 'Session cancelled');
  await expect(words(tell)).toHaveValue(/^Hi Bilal, [\s\S]*8 pm to 9 pm, is cancelled\./);
  await expect(words(tell)).not.toHaveValue(/Message us to pick another time|दूसरा समय/);
  await shot(page, 'r1267-phone-archived-member', false);
});

// R-845 (C-85): the Book sheet offers days that can really be booked, whatever week the page shows. Today is
// Saturday 17 Oct 2026, 10:00 am; today + 31 is Tuesday 17 Nov. Rohit already has Bilal next Tuesday at 6 pm.
test('R-845: booking from a past, next or far week offers bookable days and sees clashes outside the week', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });
  await addMember(page, { name: 'Bilal Khan', phone: '98290 33333' });
  ptPack(server, 'Asha Verma', { classes: 10, used: 0, trainer: 'Rohit' });
  server.scheduleServer = true;
  server.ptTrainers = [{ id: 'st-rohit', name: 'Rohit Sharma' }];
  server.ptBookings.push({
    id: 'pt-seed', trainerId: 'st-rohit', memberId: rosterIdOf(server, 'Bilal Khan'), day: '2026-10-20', start: 1080, length: 60,
    byName: 'Owner', requestId: null, cancelled: false,
  });
  const main = page.getByRole('main');
  const SEVEN = ['Sat 17 Oct', 'Sun 18 Oct', 'Mon 19 Oct', 'Tue 20 Oct', 'Wed 21 Oct', 'Thu 22 Oct', 'Fri 23 Oct'];
  const dayList = (book) => book.getByLabel('Day', { exact: true }).locator('option');
  const sent = () => server.log.filter((c) => c.fn === 'owner_book_pt');
  await page.reload();

  // S1: Rohit's page on last week, "Book with Rohit Sharma": today and the next 6 days, starting on today.
  await go(page, '/trainers/st-rohit');
  await expect(page.getByRole('heading', { name: 'Rohit Sharma', exact: true })).toBeVisible();
  await main.getByRole('button', { name: 'Last week' }).tap();
  await main.getByRole('button', { name: 'Book with Rohit Sharma' }).tap();
  let book = sheet(page, 'Book personal training');
  await expect(dayList(book)).toHaveText(SEVEN);
  await expect(book.getByLabel('Day', { exact: true })).toHaveValue('2026-10-17');
  // N6: today's start times begin after 10:00 am.
  await expect(book.getByLabel('Start time').locator('option', { hasText: /^9:30 am$/ })).toHaveCount(0);
  await expectFitsPhone(page, 'in Book on a past week');
  await shot(page, 'phone-trainers-r845-1-past-week-sheet', false);
  // R-845 G6 life event: the phone turned sideways and back with the sheet open: the same 7 days, today still picked.
  await page.setViewportSize({ width: 812, height: 375 });
  await expect(dayList(book)).toHaveText(SEVEN);
  await shot(page, 'phone-trainers-r845-1b-sheet-sideways', false);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(dayList(book)).toHaveText(SEVEN);
  await expect(book.getByLabel('Day', { exact: true })).toHaveValue('2026-10-17');

  // S8: a clash next Tuesday (outside the shown week) is caught in the sheet; nothing is sent.
  await book.getByRole('button', { name: /^Asha Verma/ }).tap();
  await book.getByLabel('Day', { exact: true }).selectOption({ label: 'Tue 20 Oct' });
  await book.getByLabel('Start time').selectOption({ label: '6:00 pm' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(book.getByTestId('book-problem')).toContainText('Rohit Sharma already has Bilal Khan at 6:00 pm. Pick another time.');
  expect(sent()).toHaveLength(0);
  await shot(page, 'phone-trainers-r845-2-clash-next-week', false);

  // A free time books; N3: the page stays on last week.
  await book.getByLabel('Start time').selectOption({ label: '7:00 pm' });
  await book.getByRole('button', { name: 'Book', exact: true }).tap();
  await expect(book).toBeHidden();
  await expect(page.getByText('Booked: Asha Verma with Rohit Sharma, Tue 20 Oct, 7:00 pm to 8:00 pm.')).toBeVisible();
  expect(server.ptBookings.filter((b) => !b.cancelled && b.id !== 'pt-seed')).toMatchObject([{ day: '2026-10-20', start: 1140 }]);
  await sheet(page, 'Session booked').getByRole('button', { name: 'Done' }).tap();
  await expect(main.getByRole('button', { name: 'This week' })).toBeVisible();
  await expect(main.getByText(/week of 5 Oct/)).toBeVisible();

  // S2: the week calendar on last week: "Book personal training" offers the same 7 days, not today alone.
  await go(page, '/trainers');
  await main.getByRole('button', { name: 'Last week' }).tap();
  await main.getByRole('button', { name: 'Book personal training' }).tap();
  book = sheet(page, 'Book personal training');
  await expect(dayList(book)).toHaveText(SEVEN);
  await book.getByRole('button', { name: 'Cancel', exact: true }).tap();

  // S7: next week with Thursday picked opens on Thursday.
  await main.getByRole('button', { name: 'This week' }).tap();
  await main.getByRole('button', { name: 'Next week' }).tap();
  await main.getByTestId('pt-days').getByRole('button', { name: /^Thu 22 Oct/ }).tap();
  await main.getByRole('button', { name: 'Book personal training' }).tap();
  book = sheet(page, 'Book personal training');
  await expect(book.getByLabel('Day', { exact: true })).toHaveValue('2026-10-22');
  await book.getByRole('button', { name: 'Cancel', exact: true }).tap();

  // S4: the week of 16 Nov straddles day 31: only Mon 16 and Tue 17 Nov.
  for (let i = 0; i < 4; i++) await main.getByRole('button', { name: 'Next week' }).tap();
  await main.getByRole('button', { name: 'Book personal training' }).tap();
  book = sheet(page, 'Book personal training');
  await expect(dayList(book)).toHaveText(['Mon 16 Nov', 'Tue 17 Nov']);
  await book.getByRole('button', { name: 'Cancel', exact: true }).tap();
  // S5: Wednesday 18 Nov is past day 31: no Free button, its own label, and the key says so.
  await main.getByTestId('pt-days').getByRole('button', { name: /^Wed 18 Nov/ }).tap();
  const grid = main.getByTestId('pt-grid');
  await expect(grid.getByLabel('More than 31 days ahead').first()).toBeVisible();
  await expect(grid.getByRole('button')).toHaveCount(0);
  await expect(grid.getByLabel('Already over')).toHaveCount(0);
  await expect(main.getByTestId('pt-key')).toContainText('More than 31 days ahead');
  // R-845 G5: the line above the grid says why nothing can be booked, never "Tap a free time to book."
  await expect(main.getByText('Wednesday: More than 31 days ahead. You can book up to 31 days ahead.')).toBeVisible();
  await expectFitsPhone(page, 'on a day past 31 days');
  await shot(page, 'phone-trainers-r845-3-far-day');
  await main.getByTestId('pt-days').getByRole('button', { name: /^Tue 17 Nov/ }).tap();
  await expect(grid.getByRole('button', { name: 'Book Rohit Sharma at 6:00 am' })).toBeVisible();
  await expect(main.getByTestId('pt-key')).not.toContainText('More than 31 days ahead');

  // S5: a week wholly past day 31 offers today and the next 6 days.
  await main.getByRole('button', { name: 'Next week' }).tap();
  await main.getByRole('button', { name: 'Book personal training' }).tap();
  book = sheet(page, 'Book personal training');
  await expect(dayList(book)).toHaveText(SEVEN);
  await shot(page, 'phone-trainers-r845-4-far-week-sheet', false);
});
