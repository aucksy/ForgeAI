# Design

`linkOtherName` in `apps/dashboard/src/crm/logic/phoneLinks.ts` compares first names with the key that the server uses (`_first_name_key`, 0023): first word, letters only, lower case.

| State | Line |
|---|---|
| First name in the app is the member's first name | no |
| Another member here has this number and that first name (a family) | no |
| That other member is archived, or has another number | yes |
| The app user gave no name, or the server has no name for the member | no |
| One name in Hindi letters, the other in English letters | no: we cannot compare them |
| The member list is not read yet | the name on the request decides |

The line is text under the question, in the colour of a warning. The two buttons stay as they are. The card is in English, as before.

The alert: `_alert_phone_link` (0075) asks `_poster_other_name` (0204), which uses the same rule on the server, for the English letters a to z. An older panel page shows the new line as it is; its finished alert opens the list of Members and not one member. The panel of this change reads the member's name from the new line, so it goes live before 0204.
