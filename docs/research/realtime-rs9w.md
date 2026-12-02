# Realtime RS9W access machine: research (F302), 2 Dec 2026

Owner ask, 2 Dec 2026: a gym plans to install a Realtime RS9W. What do we know about its API, is there anything new, how would it work with MettleUp, and what must Realtime answer?

**Short answer:** Probably yes, but only if Realtime gives us the machine's connection document. They do not publish it. The RS9W has **no face recognition**: fingerprint, card and PIN only.

## A. What the RS9W is
- Low-cost fingerprint, card and PIN machine for attendance and door access. No face camera. ([official page](https://realtimebiometrics.com/products/rs-9w))
- Wi-Fi, LAN or USB stick; battery backup.
- 1,200 fingerprints, 1,200 cards, 100,000 entries (some dealers list 1,000).
- "Wiegand in and out" (standard wire link to turnstiles and door controllers); sold "with user validity", so it can refuse a member after an end date ([Amazon listing](https://www.amazon.in/Realtime-Attendance-Control-Fingerprint-Password/dp/B0C1BQBCQJ)). No page names its lock output.
- Still on sale. Realtime face models are a separate range (e.g. T52F+).

## B. Ways our software could talk to it
1. **Machine sends to a server we name: LIKELY.** Realtime's own cloud (StaffKhata) works this way: staff type a server address into the machine, with "WebSocket" or "FK Web (HTTP)". Entries arrive within seconds; the cloud can send members to the machine; the machine keeps entries while offline ([StaffKhata guide](https://staffkhata.com/guide/biometric-devices)). RS9W not named there; message format not public. Volunteers decoded the same method for a similar family (Realand), which can also open the door in WebSocket mode ([GitHub](https://github.com/Vibhav-Aggarwal/ebkn-m61-protocol)). This is the route we want.
2. **Realtime "Biometrics API": exists (PROVEN), details UNKNOWN.** "Free API", keys from Realtime. Describes only sending entries out; nothing about adding members, end dates or blocking ([page](https://realtimebiometrics.com/integrations/biometrics-api)).
3. **StaffKhata API: UNKNOWN.** Public spec lists only a health check ([spec](https://staffkhata.com/.well-known/openapi.json)).
4. **Paid gateway (Cams Biometrics): LIKELY.** Lists "Realtime / Startek". Forwards entries in seconds, member changes in about 15 s. Paid licence per machine ([Cams](https://camsbiometrics.com/application/biometric-web-api.html)).
5. **ZKTeco/eSSL push (ADMS): probably not.** No evidence Realtime uses it, so our eSSL plan does not carry over as-is.
6. **Windows program on a gym PC: LIKELY,** but breaks our "no PC at the gym" rule.

## C. New in 2025-2026
- StaffKhata added a gym management section and a machine guide. StaffKhata competes with us.
- Realtime added an integrations page with one item (the Biometrics API).
- No developer programme, test-machine offer or MQTT support found.

## D. How it would work with MettleUp (best route)
1. Gym owner types our server address into the RS9W once.
2. A member joins in the admin panel; our server sends name and fee end date to the machine.
3. Member scans a finger once at the machine (no face reader, so no app photo).
4. Fees run out: the machine refuses on its own, even offline. Renewal: our server sends the new end date.
5. Each scan reaches our attendance log in seconds; offline scans upload later.
6. Several branches: each machine has its own serial number; we choose which members go to which machine.

Fallback: Cams gateway (monthly cost per machine), or the machine works alone with staff setting end dates by hand, plus USB export.

## E. Questions for Realtime or the dealer
1. Send the full protocol document for the RS9W cloud connection (WebSocket and/or FK Web).
2. Can the RS9W send to our own server address instead of StaffKhata?
3. Which firmware is needed, and is it on this unit?
4. Do entries arrive in real time, or must our server fetch them on a schedule?
5. Can our server add, change and delete members on the machine?
6. Can our server set a start and end date per member, so the machine refuses expired members by itself?
7. Can our server block or unblock one member at once?
8. Can our server open the door or turnstile remotely?
9. Can fingerprint data be downloaded and sent back later, or to a second machine?
10. When the internet drops, what does the machine keep, and does it upload it all later?
11. Does the RS9W have a lock relay output, and can it drive a tripod turnstile?
12. Send the endpoint list for the Biometrics API (apirealtime.com): can it add or block members, or only send entries?
13. Any charge or licence for the API or protocol, per machine or per year?
14. Can you lend a test machine or give a test account?
15. Where is fingerprint data stored (machine, Realtime cloud, which country), and will you sign a data processing agreement?
16. Is there a face model with the same connection method?

## F. View
Cheap fingerprint machine. It can do the core job (refuses expired members, even offline), but has no face reader and no published connection document. Matrix, our standard pick, publishes its guide. Main risk: Realtime will not share the protocol and pushes the gym to StaffKhata. Send questions 1, 5, 6 and 13 first; if no written answer within a week, steer the gym to Matrix. Privacy: fingerprints are personal data under the DPDP Act; get member consent and keep fingerprint data on the machine, not in our database.
