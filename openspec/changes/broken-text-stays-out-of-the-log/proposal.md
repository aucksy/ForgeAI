# Broken text stays out of the server log (R-1230, D-92)

When a form reaches our server broken, the server writes why into its own log. The reason came from the reader of the text, and that reason quotes about 10 letters of it: for example "name=Asha&p". So a name or a part of a phone number can stand in the log. Now the log says only "not JSON" and how long the text was.

What people see: nothing changes. Same answers, same forms.

## Mentor view
Small and right. It happens rarely (a normal browser never sends a broken form), so it goes along with the next website landing and needs no deploy of its own. The same fault stood in 9 places, not 4; all 9 are repaired, and a test stops a tenth.

Root cause: R-555 repaired one form (self-join) in place of the kind. The new test reads all server files.

## Gate

Lane: Light
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: audit finding D-92 (docs/system-map/FIX-QUEUE.md, row 191); ORDER.md, Websites
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: no screen changes, only a line in the server log
Preview: no: no change in the Android app
