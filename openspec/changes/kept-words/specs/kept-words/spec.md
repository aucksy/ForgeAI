## ADDED Requirements

### Requirement: A rewrite starts from the owner's own words
Each rewrite button of a message card SHALL send the words that stand on the card.

#### Scenario: Shorter after an edit
- WHEN the owner changes the English words and taps "Shorter"
- THEN the AI gets the changed words, and the card shows its shorter version

#### Scenario: the message has Hindi words too
- WHEN the owner changes the English words of a message that has Hindi words, and taps "Shorter"
- THEN the AI is asked to write the Hindi again from the changed words, and the card stays on English

#### Scenario: Hindi is on
- WHEN the owner changes the Hindi words and taps "Shorter"
- THEN the AI gets the changed Hindi and is asked to write the English again

#### Scenario: the AI does not answer
- WHEN the owner changed the words and the rewrite fails
- THEN the changed words stay on the card, and the card says that it did not work

#### Scenario: still works: a message that nobody changed
- WHEN the owner taps "Shorter" on the AI's own words
- THEN the AI gets those words and the same ask as before

### Requirement: A language button keeps the owner's own words
#### Scenario: English changed, then Both
- WHEN the owner changes the English words and taps "Both"
- THEN the AI writes the Hindi from the changed words, and the card shows both

#### Scenario: no rewrite left
- WHEN 5 rewrites are used and the owner taps "Both" after a change
- THEN the card shows the changed English and the Hindi that is there

#### Scenario: Both changed, then English, then Hindi
- WHEN the owner changes each part on "Both", and taps "English" and then "Hindi"
- THEN each language shows the changed part, and the AI is not asked

#### Scenario: a gym closed message
- WHEN the owner changes the words of a "Gym closed" message and then taps a language button
- THEN the day line shows one time

#### Scenario: words of his own on the day line
- WHEN the owner writes "Gym closed: Sunday 15 Nov. Open 6 to 10 am only." and taps "More polite" or a language
- THEN the hours stay in the message

#### Scenario: English tapped first
- WHEN the owner changes the English, taps "English" and then "Both"
- THEN the AI writes the Hindi again from the changed words

#### Scenario: only one language is changed and both go out
- WHEN the owner changes only the Hindi and taps "Both"
- THEN the card says "You changed only the Hindi words. The English words are still the old ones. Read them before you send."

#### Scenario: he typed both languages
- WHEN the owner changes the Hindi, taps "English", changes the English and taps "Both" or "Shorter"
- THEN his Hindi words stay, the AI does not write them again by itself, and no line says that one language is old

#### Scenario: another day
- WHEN his own words name 15 Nov, he taps a language, and then picks 16 Nov
- THEN the words name 16 Nov, and 15 Nov is not there

### Requirement: The ask box keeps what was not sent
#### Scenario: the question fails
- WHEN the owner sends the words of the box and no answer comes
- THEN the words are in the box again

#### Scenario: the panel is closed
- WHEN the owner types in the box, closes the AI Assistant and opens it again
- THEN the words are in the box

#### Scenario: the cross of the voice screen
- WHEN the voice screen shows the heard words and the owner taps the cross
- THEN the words are in the box, after the words that were there, and nothing is asked

#### Scenario: Cancel on the voice screen
- WHEN the owner taps "Cancel"
- THEN the box stays as it was

#### Scenario: a sent request
- WHEN the owner sends the words of the box
- THEN the box is empty, also after the AI Assistant is closed and opened

#### Scenario: another panel
- WHEN another owner signs in on this browser
- THEN the box is empty

#### Scenario: a question of the old branch fails
- WHEN he opened another branch before the answer came
- THEN each branch keeps its own words

### Requirement: Small words are true
#### Scenario: a pass member who owes money
- WHEN a pass member still owes ₹1,000 for an earlier plan
- THEN the page says "They still owe your gym ₹1,000." and not "no dues"

#### Scenario: still works: a pass member with nothing owed
- WHEN a pass member owes nothing
- THEN the page says "No plan and no dues"

#### Scenario: a gym with no member app
- WHEN the owner opens Branding
- THEN the title "Turn on the member app first" stands over the button "Turn on the shop"

#### Scenario: the member form
- WHEN the desk opens the member form
- THEN "Needed for the birthday wish." stands under "Date of birth"

### Requirement: The AI makes no promise about a body, and a failed clip costs no time
#### Scenario: the rules
- WHEN the AI writes a message, rewrites one, or answers a visitor
- THEN its rules say never to promise a result for the body

#### Scenario: each voice service fails
- WHEN no voice service can read a clip of 5 seconds
- THEN the 5 seconds go back to the gym's speaking time of the day

#### Scenario: a clip that is not sound
- WHEN the voice service says that the clip is not good
- THEN its seconds stay used

#### Scenario: many failed clips
- WHEN more than 20 clips of one gym fail in one day
- THEN the next failed clip uses its seconds

#### Scenario: still works: a clip that is read
- WHEN a clip of 5 seconds is read
- THEN 5 seconds count

### Requirement: History and credits are the owner's own
#### Scenario: a changed expense
- WHEN the AI drafts ₹3,200, and the owner makes it ₹3,500 and saves
- THEN History says "Expense ₹3,500"

#### Scenario: a changed title
- WHEN the owner changes the title of a message and sends it
- THEN History names the message with his title

#### Scenario: a changed title and then a button
- WHEN the owner changes the title, taps a language or "Shorter", and sends
- THEN History names the message with his title

#### Scenario: still works: a message that nobody changed
- WHEN the owner sends the AI's own words
- THEN History names it with the AI's title

#### Scenario: another branch is opened while the credits are asked
- WHEN the answer of the old branch comes after the new branch is open
- THEN the credits of the new branch show, and the AI Assistant stays

#### Scenario: a message of the old branch is paid after the change of branch
- WHEN he taps Send in one branch and opens another one before the answer comes
- THEN the other branch shows its own credits

#### Scenario: one branch used all its questions of today
- WHEN he opens another branch
- THEN the ask box of that branch is open
