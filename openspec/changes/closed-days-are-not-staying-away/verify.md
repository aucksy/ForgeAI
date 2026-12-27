# Verify: closed-days-are-not-staying-away (R-1364)

## The 9 finds of D-13, one row each (read in the code of this branch, 27 Dec 2026)

| Find | State | Where |
| --- | --- | --- |
| FN-B-switch-panel-forms-01: a freeze still reads "stopped coming" | Closed by R-1201 | logic/attendance.ts awayFacts (freezes); test/crm/freezeDays.test.ts |
| FN-B-switch-panel-logic-1-a-03: closed days count as staying away | Closed by this change | logic/attendance.ts quietDays; test/crm/quietDays.test.ts |
| FN-B-truth-panel-assistant-b-01: two different lists | Closed by R-1201; the closed days are in both lists with this change | assistant/answer.ts and suggestions.ts call awayFacts |
| FN-B-truth-panel-assistant-b-02: "not seen for months" in the first days back | Closed by R-1201 | awayFacts counts from the first day of a new plan after a gap |
| FN-B-truth-panel-logic-1-b-01: the AI counts a member who renewed today | Closed by R-1201 | the same |
| FN-B-truth-panel-screens-1-b-01: green "Training" beside a red "Last visit" | Closed by this change | logic/attendance.ts lastVisitIsLate; ui/screens/MemberDetail.tsx |
| FN-B-switch-phone-shop-1-a-02: a reminder on a closed day | OPEN, member app | Card R-1344, row F492 (Mobile chat, after 0.88.0) |
| FN-B-switch-phone-shop-2-a-01: a reminder during a pause | OPEN, member app | The same |
| FN-B-truth-phone-shop-2-b-01: a reminder the day after a new plan | OPEN, member app | The same |
