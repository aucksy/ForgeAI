#!/usr/bin/env bash
# R-915 on the iPhone (28 Dec 2026): "Start as a new member" / "Remove test member" and what the iPhone keeps.
# An iPhone keeps its Keychain (where the sign-in lives) when an app is deleted, an Android phone does not. So:
#   A  join, start again: the sign-in is really in the Keychain (else the rest proves nothing)
#   B  reset, app deleted and installed again: the welcome shows, the old sign-in is gone and never sent
#   C  the same number joins again: a new account and a new gym member
#   D  reset, app NOT deleted: the app cleans itself and shows the sign-in page
#   E  the same number joins again, still without deleting the app
# Needs: UDID, OUT, GITHUB_WORKSPACE, APP (today's app), PREV_APP + PREV_TAG (the released one).
# Our server names go to this Mac (reset_standin.py), so the app is unchanged and the live server gets nothing.
set -u
B=com.mettleup.app
QA="$GITHUB_WORKSPACE/apps/mobile/qa"
W="$RUNNER_TEMP/reset"
LOG="$OUT/reset-server.log"
KC="$HOME/Library/Developer/CoreSimulator/Devices/$UDID/data/Library/Keychains/keychain-2-debug.db"
NAMES="app.mettleup.fit forgeai.aakashpahuja.in hdxzqbdiokjklnypfisq.supabase.co"
bad=0
say() { echo "$*" | tee -a "$OUT/reset-proof.txt"; }
no() { say "::error::$*"; bad=1; }
mkdir -p "$W" "$OUT/shots"

# ---- the stand-in server, trusted by this simulator only
( cd "$W"
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=MettleUp test root" -keyout root.key -out root.pem \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign"
  openssl req -newkey rsa:2048 -nodes -subj "/CN=app.mettleup.fit" -keyout leaf.key -out leaf.csr
  printf 'subjectAltName=%s\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n' \
    "$(for n in $NAMES; do printf 'DNS:%s,' "$n"; done | sed 's/,$//')" > leaf.ext
  openssl x509 -req -in leaf.csr -CA root.pem -CAkey root.key -CAcreateserial -days 30 -sha256 -extfile leaf.ext -out leaf.pem
) > "$OUT/reset-cert.log" 2>&1 || { echo "::error::no test certificate, see reset-cert.log"; exit 1; }
xcrun simctl keychain "$UDID" add-root-cert "$W/root.pem" || { echo "::error::the simulator did not take the test certificate"; exit 1; }
for n in $NAMES; do printf '127.0.0.1 %s\n::1 %s\n' "$n" "$n" | sudo tee -a /etc/hosts > /dev/null; done
sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder
sudo python3 "$GITHUB_WORKSPACE/scripts/ci/reset_standin.py" "$W/leaf.pem" "$W/leaf.key" "$LOG" > "$OUT/reset-server-out.log" 2>&1 &
trap 'sudo pkill -f reset_standin.py; for n in '"$NAMES"'; do sudo sed -i "" "/ $n\$/d" /etc/hosts; done' EXIT
sleep 3
reset_now() { curl -sf --cacert "$W/root.pem" -X POST -d '{}' https://app.mettleup.fit/test/reset > /dev/null; }
reset_now || { echo "::error::the stand-in server does not answer"; cat "$OUT/reset-server-out.log"; exit 1; }

kept() { sqlite3 "$KC" "SELECT count(*) FROM genp WHERE agrp LIKE '%mettleup%'" 2>/dev/null || echo "?"; }
lines() { wc -l < "$LOG" | tr -d ' '; }
since() { tail -n +"$(($1 + 1))" "$LOG"; }

# $1 flow, $2 tag. Never a clean state in a flow: these steps delete and install the app themselves.
flow() {
  maestro --device "$UDID" test -e TAG="$2" -e NUM=9876500122 "$QA/$1.yaml" \
    --test-output-dir "$OUT/maestro-$1-$2" --debug-output "$OUT/maestro-$1-$2" > "$OUT/maestro-$1-$2.log" 2>&1
  local rc=$?
  xcrun simctl io "$UDID" screenshot "$OUT/shots/ios-r915-$2-$1-end.png" > /dev/null 2>&1
  tail -12 "$OUT/maestro-$1-$2.log"
  return $rc
}
fresh_install() {
  xcrun simctl terminate "$UDID" $B 2> /dev/null
  xcrun simctl uninstall "$UDID" $B
  say "   Keychain rows after the app was deleted: $(kept)"
  xcrun simctl install "$UDID" "$1" || { no "$2: the app did not install"; return 1; }
}

# Our simulator app is built without signing, so the iPhone gives it no Keychain (-34018, run 52230293627): the sign-in
# would live nowhere and B would prove nothing. Two ways to give the app its Keychain name; a tiny program tries both
# first. The code of the app stays the same.
#   names: the way of Xcode, the names stand inside the program (scripts/ci/ios_sim_keys.py)
#   sign:  the names stand in the signature
way() {  # $1 names | sign, $2 the program, $3 what is signed (the program or its .app)
  if [ "$1" = names ]; then
    lipo "$2" -thin arm64 -output "$2.arm" 2> /dev/null && mv "$2.arm" "$2"
    python3 "$GITHUB_WORKSPACE/scripts/ci/ios_sim_keys.py" "$2" $B && chmod +x "$2" && codesign --force --sign - "$3"
  else
    python3 "$GITHUB_WORKSPACE/scripts/ci/ios_sim_keys.py" --plist $B > "$W/keys.plist" && codesign --force --sign - --entitlements "$W/keys.plist" "$3"
  fi
}
cat > "$W/probe.m" <<'X'
#import <Foundation/Foundation.h>
#import <Security/Security.h>
int main(void) { @autoreleasepool {
  NSDictionary *q = @{(id)kSecClass: (id)kSecClassGenericPassword, (id)kSecAttrService: @"probe", (id)kSecAttrAccount: @"probe"};
  NSMutableDictionary *a = [q mutableCopy]; a[(id)kSecValueData] = [@"x" dataUsingEncoding:NSUTF8StringEncoding];
  SecItemDelete((__bridge CFDictionaryRef)q);
  OSStatus s = SecItemAdd((__bridge CFDictionaryRef)a, NULL);
  SecItemDelete((__bridge CFDictionaryRef)q);
  printf("probe %d\n", (int)s); return s == 0 ? 0 : 1; } }
X
xcrun -sdk iphonesimulator clang -target arm64-apple-ios17.0-simulator -fobjc-arc -framework Foundation -framework Security \
  -Wl,-headerpad,0x1000 "$W/probe.m" -o "$W/probe" || no "the tiny program was not built"
WAY=""
for w in none names sign; do
  cp "$W/probe" "$W/probe-$w"
  [ "$w" = none ] || way "$w" "$W/probe-$w" "$W/probe-$w" > "$W/way.txt" 2>&1 || say "   way $w: $(tail -1 "$W/way.txt")"
  r=$(xcrun simctl spawn "$UDID" "$W/probe-$w" 2>&1 | tail -1); say "   Keychain, way $w: ${r:-killed}"
  [ -z "$WAY" ] && [ "$r" = "probe 0" ] && WAY=$w
done
if [ -z "$WAY" ]; then no "no way to give the test app a Keychain: B proves nothing about the sign-in"
elif [ "$WAY" != none ]; then
  for x in "$PREV_APP" "$APP"; do way "$WAY" "$x/MettleUp" "$x" 2>&1 | tail -1; done
fi

story() {  # $1 the app, $2 its tag
  say "== $2: $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$1/Info.plist")"
  fresh_install "$1" "$2" || return
  # A
  flow ios-r915-join "$2-a" || { no "$2 A: the member did not get in"; return; }
  local acc n rows
  acc=$(grep -oE 'PHONE ACCOUNT [0-9]+' "$LOG" | tail -1 | grep -oE '[0-9]+')
  xcrun simctl terminate "$UDID" $B; n=$(lines)
  xcrun simctl launch "$UDID" $B > /dev/null; sleep 25
  rows=$(kept); say "$2 A: account $acc joined. Keychain rows: $rows"
  if since "$n" | grep -q "by account $acc "; then say "ok $2 A: the sign-in of account $acc was still there after a new start"
  else no "$2 A: the sign-in did not live in the Keychain, so B proves nothing"; fi
  # B
  reset_now
  fresh_install "$1" "$2" || return
  n=$(lines)
  if flow ios-r915-fresh "$2-b"; then say "ok $2 B: the welcome page shows, no old gym"; else no "$2 B: the welcome page did not show"; fi
  # C
  if flow ios-r915-join "$2-c"; then say "ok $2 C: the same number got in"; else no "$2 C: the same number did not get in"; fi
  if since "$n" | grep -q "(GONE)"; then no "$2 B: the old sign-in was sent again"; else say "ok $2 B: the old sign-in was never sent again"; fi
  if since "$n" | grep -q "PHONE ACCOUNT $((acc + 1)) NEW" && since "$n" | grep -q "JOINED as gym member"; then say "ok $2 C: a new account $((acc + 1)) and a new gym member"
  else no "$2 C: not a new account or not a new gym member"; fi
  say "$2 C: Keychain rows: $(kept)"
  # D
  xcrun simctl terminate "$UDID" $B
  reset_now; n=$(lines)
  if flow ios-r915-kept "$2-d"; then say "ok $2 D: the app was not deleted; it cleaned itself and shows the sign-in page"; else no "$2 D: see the pictures"; fi
  # E
  if flow ios-r915-join "$2-e" && since "$n" | grep -q "PHONE ACCOUNT $((acc + 2)) NEW" && since "$n" | grep -q "JOINED as gym member"; then
    say "ok $2 E: the same number joined again as new account $((acc + 2)), with the app never deleted"
  else no "$2 E: the same number did not join again as a new member"; fi
  since "$n" | sort -k2 | cut -d' ' -f2- | uniq -c | sort -rn | head -20
}

# Only today's app: the released copy has no made-up Google answer, so its phone number page cannot be reached here.
story "$APP" today
grep -hE "34018|\[account\]|NO CONNECTION" "$OUT/simulator.log" "$LOG" 2>/dev/null | cut -c1-220 | sort | uniq -c | sort -rn | head -20
find "$GITHUB_WORKSPACE" "$HOME/.maestro" "$OUT"/maestro-ios-r915-* -name 'ios-r915-*.png' -not -path "$OUT/shots/*" -exec cp {} "$OUT/shots/" \; 2> /dev/null
echo "---- the result"; cat "$OUT/reset-proof.txt"
exit $bad
