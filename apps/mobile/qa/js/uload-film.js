// QA helper (runScript), R-1287: starts and ends one film of the iPhone's screen, for ios-uload.yaml. The films are made
// on the Mac by tools/uload_ios.py; it answers "busy" while it works (each answer within 4 seconds), then "ok" or
// "failed: why". A film that failed never stops the flow: the count at the end names it.
// Env (runScript env:): FILM_URL (the helper's address on this Mac), DO ("start" or "stop"), CASE and N (for "start").
var at = String(FILM_URL);
var what = String(DO);
if (at.indexOf('http://127.0.0.1:') !== 0) throw new Error('uload-film: FILM_URL was not passed in');
if (what !== 'start' && what !== 'stop') throw new Error('uload-film: DO must be start or stop');
var r = http.get(at + '/' + what + (what === 'start' ? '?case=' + String(CASE) + '&film=' + parseInt(N, 10) : ''));
for (var i = 0; i < 40 && r.status === 200 && String(r.body) === 'busy'; i++) r = http.get(at + '/wait');
if (r.status !== 200) throw new Error('uload-film: ' + what + ' did not work: ' + String(r.body).substring(0, 300));
console.log('uload-film: ' + what + ' ' + String(r.body).substring(0, 300));
