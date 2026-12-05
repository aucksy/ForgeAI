// QA helper (runScript), part INV-e: the test gym's owner sends one message to the gym, the way the admin app's
// "Send a message" does (owner_send_message). Sent AFTER the phone joined: since 0106 (R-657) a message from before
// the join comes already read, so only a message sent after the join may light the bell's count.
// Env (runScript env:): MSG_URL (the server), MSG_APIKEY (the publishable key the app ships with), MSG_KEY (the test
// gym's owner key, from run-device-qa.sh), MSG_KIND, MSG_TITLE, MSG_BODY. Kept in a file: inside ${...} the first }
// ends it. The key is never printed.
var base = String(MSG_URL).replace(/\/+$/, '');
var apikey = String(MSG_APIKEY);
var ownerKey = String(MSG_KEY);
if (base.indexOf('http') !== 0 || !apikey || apikey === 'undefined' || !ownerKey || ownerKey === 'undefined' || ownerKey === 'none' || ownerKey.indexOf('$') === 0) {
  throw new Error('gym-message: MSG_URL / MSG_APIKEY / MSG_KEY were not passed in');
}
var r = http.post(base + '/rest/v1/rpc/owner_send_message', {
  headers: { apikey: apikey, 'Content-Type': 'application/json' },
  body: JSON.stringify({ p_key: ownerKey, p_kind: String(MSG_KIND), p_title: String(MSG_TITLE), p_body: String(MSG_BODY) }),
});
if (r.status < 200 || r.status >= 300) {
  throw new Error('gym-message: owner_send_message answered ' + r.status + ': ' + String(r.body).substring(0, 200));
}
console.log('gym-message: sent "' + String(MSG_TITLE) + '"');
output.gymMessageSent = 1;
