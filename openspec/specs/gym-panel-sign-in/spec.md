# gym-panel-sign-in Specification

## Purpose

How the owner, the staff and the trainers of a gym sign in to the gym panel: the limits against guessing, how long a sign-in lives, and a planned plan change.

## Requirements

### Requirement: Limits count the true address of the caller
The gym server SHALL count sign-in tries and new gyms by the address that our own server signed, or by the address that Cloudflare saw. It SHALL NOT use an address that a caller can type in.

#### Scenario: two gyms behind our server
- WHEN two callers with two addresses call through our server
- THEN the gym server sees two addresses

#### Scenario: the sixth new gym in one hour
- WHEN 5 gyms were made in one hour from address A, and a person at address B makes one
- THEN B's gym is made; a sixth one from A gets BUSY

#### Scenario: a stranger types wrong codes for an owner's number
- WHEN a stranger at address A types 5 wrong codes and the owner at address B types the right one-time code
- THEN the owner is signed in

#### Scenario: a typed-in address
- WHEN a caller sends its own x-mu-caller through our server, or straight to the gym server with a wrong signature
- THEN it is not used; the address that Cloudflare saw counts

#### Scenario: a typed-in Cloudflare address
- WHEN a caller sends its own cf-connecting-ip, straight or through our server
- THEN the address that Cloudflare saw counts

#### Scenario: an address in an odd form
- WHEN the address is an IPv4 inside IPv6, or the signed text is not an address
- THEN the IPv4 counts, or the address that Cloudflare saw

#### Scenario: an old signed address
- WHEN the signature is right but older than 300 seconds
- THEN it is not used

#### Scenario: one phone with many IPv6 addresses
- WHEN two calls come from two addresses with the same first 64 bits
- THEN they count as one caller

#### Scenario: no shared secret
- WHEN our server has no secret or the gym server has none
- THEN the call goes on and counts as today

#### Scenario: still works: sign in with the PIN
- WHEN a person types the right PIN
- THEN the person is signed in

#### Scenario: still works: the PIN lock
- WHEN 5 wrong PINs come for one number, from any addresses
- THEN the PIN is locked for 15 minutes, and "Forgot PIN" opens it

#### Scenario: still works: create a gym
- WHEN a new owner with a verified number creates a gym
- THEN the gym exists with its free trial

#### Scenario: still works: a call without our server
- WHEN the panel or the app calls the gym server straight
- THEN the call works and the caller's own address counts

#### Scenario: still works: the member app's calls
- WHEN the member app calls through our server
- THEN method, path, body, apikey and Authorization arrive as sent

#### Scenario: still works: the sign-in log gets its line
- WHEN a person signs in
- THEN the HQ log has one new line with the true network

#### Scenario: still works: the pop-up after a message
- WHEN an owner sends a message to members
- THEN HQ is told to send it at once

### Requirement: A sign-in that nobody uses ends after 30 days
A panel sign-in SHALL end when nobody used it for 30 days. A sign-in in use SHALL NOT end.

#### Scenario: 30 days with no use
- WHEN a sign-in was last used more than 30 days ago
- THEN every call with it answers BAD_KEY, and staff_key_status answers "idle"

#### Scenario: 29 days with no use
- WHEN the panel opens after 29 days
- THEN it works, and the 30 days start again

#### Scenario: the go-live day
- WHEN the change goes live
- THEN no live sign-in ends, however old it is

#### Scenario: removed and signed out win
- WHEN the person was removed, or the device was signed out, and it is also unused
- THEN staff_key_status answers "removed" or "signed_out"

#### Scenario: still works: a desk that works every day
- WHEN a panel is open and loads records each day for 60 days
- THEN it stays signed in, with at most one write an hour

#### Scenario: still works: web alerts for a live sign-in
- WHEN a browser with a live sign-in has alerts on
- THEN it gets them, also after 30 days with no use; a browser that was signed out gets none

#### Scenario: still works: Forgot PIN for a person who works each day
- WHEN a person used the panel each day for 100 days, stopped for 31 days, and taps "Forgot PIN"
- THEN the WhatsApp code works; it is not refused as a login that nobody used

#### Scenario: still works: ten devices
- WHEN a person with 9 unused sign-ins and one in daily use signs in two more times
- THEN the one in daily use stays

### Requirement: A planned plan change happens on its day
A plan change that is due SHALL happen in the next night, also when online buying is off.

#### Scenario: Starter paid while Pro still ran
- WHEN the Pro days ended and online buying is off
- THEN the gym is on Starter after the night, with the same paid-until date, and no record is lost

#### Scenario: a lifetime gym
- WHEN the gym got a lifetime plan in between
- THEN its plan does not change

#### Scenario: not due yet
- WHEN the day is in the future
- THEN nothing changes

#### Scenario: HQ's later choice wins
- WHEN Starter is planned for a gym and HQ sets another plan, or no plan, before that day
- THEN the plan that HQ set stays, and the planned change is gone

#### Scenario: one odd gym does not stop the others
- WHEN a planned change is due for a gym that has no plan, and other gyms have one due too
- THEN the other gyms move, and the gym with no plan stays as it is

#### Scenario: still works: HQ sets a plan
- WHEN HQ sets a plan for a gym with no planned change
- THEN the gym has that plan, and the HQ log has one new line

#### Scenario: still works: the nightly reminders
- WHEN online buying is on
- THEN the reminders come as today, each once

#### Scenario: still works: the restore drill
- WHEN the nightly backup is restored in CI
- THEN every table and column comes back
