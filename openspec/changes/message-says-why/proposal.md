# The WhatsApp message says what the code is for (R-1185)

## Owner summary

**Today.** When a person verifies a number, WhatsApp opens with "MettleUp code 123456. After you send this, go back to the MettleUp page." It does not say what the code does.

**After this change.** The message names it: a new PIN for the gym panel, a new gym, the number in the MettleUp app, or joining a gym. It also says "Send this only if you asked for it." Our answer in WhatsApp says what to do if you did not ask. The answer "We could not find your MettleUp code" is right for members in the app too: it names no page.

**Cost.** Rs 0. It goes with the next gym panel deploy.

## Mentor view

- Right problem: yes. A person should know what they send.
- Words alone do not stop a person who does not read. A real lock is a second step with its own plan.
- What not to build now: a new screen.

## What Changes

- deploy/panel/phoneInbound.js: one message and one answer for each of the four purposes, English and Hinglish for the message. "MettleUp code 123456" stays first and is read as before.

## Impact

deploy/panel and its test; the made-up answers of six browser tests in apps/dashboard/e2e. No app release: the member app shows the server's words.

## Gate

- Lane: Light
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel's server, not the Android app
- No new design: only the words of a WhatsApp message change
