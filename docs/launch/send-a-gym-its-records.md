# Send a gym the records that the download does not hold (R-1252)

The data agreement, section 8, promises: we call the gym's number to confirm, then we send the records within 30 days. The main records (members, plans, memberships, payments, check-ins, enquiries, expenses) come from "Download main records" in Settings. If that download does not work, we send those within 7 days.

## 1. Who asks
Only an owner of the gym, by email or in Help and feedback. Write down the day of the request: the 30 days start then. A staff person or a member is not enough.

## 2. Call the gym
Call the number on the gym's page in HQ, never a number from the message. The owner confirms by voice: that the request is his, which records, for which branches, and the email address for the files. No confirmation: send nothing.

## 3. MettleUp's yes
Reading a gym's records in the database needs a yes of MettleUp's owner that names this gym. Get it first, each time.

## 4. Take the records
In the Supabase dashboard, SQL editor. Read only. One gym id at a time, one query for each kind; save each answer as CSV. Always with `where gym_id = '<GYM_ID>'`, except where a line says otherwise.

| Records | Table |
|---|---|
| Shop orders | `shop_orders` |
| Staff | `gym_staff`: only name, phone, role, created_at, removed_at |
| Member photos | `gym_member_photos` (the picture is in the column `jpeg`) |
| Measurements | `gym_body_measurements` |
| Diet plans | `gym_diet_plans` |
| Trainers and their members | `gym_trainers`, `gym_trainer_members`, `gym_trainer_profiles` |
| Bookings | `gym_pt_bookings` |
| Messages of the gym to members | `gym_messages`; who got them: `gym_message_to`, joined on `message_id` (it has no gym id) |
| Messages of members to the gym | `gym_talk_threads`, `gym_talk_messages`, `trainer_questions` |

Never send: PINs, sign-in codes, sessions, keys, the workouts in a member's own MettleUp account, or a record of another gym. When `gym_talk_threads.anonymous` is true, leave out the member's id and name: the member wrote without a name.

Check before sending: every row has the right gym id, and the number of rows is the number in the database.

## 5. Send it safely
1. Put the files in one ZIP file with a strong password.
2. Send it to the address that the owner confirmed on the call.
3. Tell the password on a second call to the gym's number, never in the email.
4. When the owner has opened it, delete the files from the computer, the recycle bin and the sent mail.

## 6. Write it down
In `docs/CLAUDE-NOTES.md`: the day of the request, the day of the call, the gym's code, the kinds of records and the day they were sent. No name, no number, no record: that file is public. Mark the request in HQ as done.

## 7. Try-out
Not tried yet. Do it once on the test gym Crispy Curves before the new agreement goes live: all kinds of records, a ZIP file to MettleUp's own address, open it, delete it. Then write the date here.
