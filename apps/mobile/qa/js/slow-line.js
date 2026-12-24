// QA helper (runScript), R-1142: stalls or opens the Mac's line to our own addresses and the exercise clips, for
// ios-slow-line.yaml. The simulator uses the network of the Mac. The small helper on the Mac is in the R-1142 step of
// .github/workflows/ios.yml; it answers only after the line really is stalled (or open), so the next tap is safe.
// Env (runScript env:): LINE (the helper's address on this Mac), DO ("stall" or "open").
var line = String(LINE);
var what = String(DO);
if (line.indexOf('http://127.0.0.1:') !== 0) throw new Error('slow-line: LINE was not passed in');
if (what !== 'stall' && what !== 'open') throw new Error('slow-line: DO must be stall or open');
var r = http.get(line + '/' + what);
if (r.status !== 200) throw new Error('slow-line: ' + what + ' did not work: ' + String(r.body).substring(0, 300));
console.log('slow-line: ' + String(r.body).substring(0, 300));
